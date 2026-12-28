import { afterEach, describe, expect, it } from 'vitest';
import { reciboComoTexto, reciboParaMostrar } from '@tumbite/compartido';
import { usarTransporteCorreo } from '../correo';
import { mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';
import { abrirCaracas, conductorListoVe, pedirMotoVe } from '../pruebas/motoVe';

/**
 * C-RECIBO-VIAJE (25 dic 2026, pedido de los clientes) — todos los países. El «Recibo de viaje» que
 * se entrega al pasajero: una sola pieza (C-RECIBO-UNA-SOLA-PIEZA) y nada sale sin que lo pida, salvo
 * donde la ley lo exige (C-RECIBO-SOLO-SI-LO-PIDE).
 */
type Enviado = { subject: string; html: string; text: string; to: { address: string }[] };

function capturarCorreos() {
  const enviados: Enviado[] = [];
  usarTransporteCorreo(async (_e, init) => {
    enviados.push(JSON.parse(String(init.body)) as Enviado);
    return new Response(JSON.stringify({ success: true, message_id: 'm1' }), { status: 200 });
  });
  return enviados;
}
const deRecibo = (enviados: Enviado[]) =>
  enviados.filter((x) => /Recibo de tu viaje|Your ride receipt/.test(x.subject));

const ENTORNO = { YAD_TOKEN: 'x'.repeat(40), SITIO_URL: 'https://divoox.com' };

/** Venezuela: un viaje de moto en Caracas de pruebas, terminado y pagado en efectivo. */
async function viajeVe() {
  const m0 = mundo(ENTORNO, { host: 'staging.tumbite.com' });
  const admin = await m0.cuenta('admin', 'Soporte Divoox');
  await m0.hacerDueno(admin.id);
  const cliente = await m0.cuenta('cliente', 'Paula Pasajera');
  // El pasajero de Venezuela usa la app en español (el recibo y su enlace salen en su idioma).
  await m0.DB.prepare("UPDATE usuarios SET idioma = 'es' WHERE id = ?").bind(cliente.id).run();
  const e = { m: m0, admin, cliente };
  expect((await abrirCaracas(e)).estado).toBeLessThan(300);
  const c = await conductorListoVe(e, 2000);
  return { e, c };
}
type Ve = Awaited<ReturnType<typeof viajeVe>>;

async function terminarVe({ e, c }: Ve) {
  const v = await pedirMotoVe(e, 'efectivo');
  expect((await c.paso(v.id, 'aceptar')).estado).toBe(200);
  expect((await c.paso(v.id, 'llegue')).estado).toBe(200);
  const pin = (await e.m.llamar('GET', `/datos/viajes/${v.id}`, undefined, e.cliente.token)).datos
    .viaje.pin;
  expect((await c.paso(v.id, 'iniciar', { pin })).estado).toBe(200);
  const t = await c.paso(v.id, 'terminar');
  expect(t.estado, JSON.stringify(t.datos)).toBe(200);
  return v;
}

/** Estados Unidos: un viaje de carro en Miami de pruebas, terminado. */
async function viajeUs() {
  const m = mundo(ENTORNO, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Paula Pasajera');
  for (const r of [
    '/datos/admin/servicios/carro',
    '/datos/admin/servicios/carro/zonas/US-FL-MIAMI',
  ])
    await m.llamar('PUT', r, { estado: 'disponible' }, admin.token);
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    {
      servicio: 'carro',
      zona: 'US-FL-MIAMI',
      tarifa: { base: 300, porKm: 120, porMinuto: 25, minimo: 800 },
      motivo: 'Tarifa de prueba',
    },
    admin.token,
  );
  const origen = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
  const cond = await conductorDeMoto(m, origen, 'US-FL-MIAMI', 'carro');
  const cot = (
    await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'carro', origen, destino: { lat: 25.79, lng: -80.13, direccion: 'Destino' } },
      cliente.token,
    )
  ).datos.cotizacion as { id: string; total: number };
  const id = (
    await m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.id, metodoPago: 'efectivo' },
      cliente.token,
    )
  ).datos.viaje.id as string;
  await m.llamar('GET', '/datos/viajes/actual', undefined, cliente.token);
  expect(await cond.paso(id, 'aceptar')).toBe(200);
  expect(await cond.paso(id, 'llegue')).toBe(200);
  const pin = (await m.llamar('GET', '/datos/viajes/actual', undefined, cliente.token)).datos.viaje
    .pin;
  expect(await cond.paso(id, 'iniciar', { pin })).toBe(200);
  return { m, cliente, cond, id, total: cot.total };
}

describe('C-RECIBO-SOLO-SI-LO-PIDE', () => {
  afterEach(() => usarTransporteCorreo(null));

  it('Venezuela: al terminar no sale ningún correo y la app pregunta', async () => {
    const enviados = capturarCorreos();
    const ve = await viajeVe();
    const v = await terminarVe(ve);
    expect(deRecibo(enviados)).toHaveLength(0);
    const entrega = await ve.e.m.llamar(
      'GET',
      `/datos/viajes/${v.id}/recibo/entrega`,
      undefined,
      ve.e.cliente.token,
    );
    expect(entrega.datos).toMatchObject({
      terminado: true,
      canal: null,
      siempre: false,
      enviado: false,
      preguntar: true,
      tieneCorreo: true,
    });
    // El correo va enmascarado: nunca entero en la pantalla.
    expect(entrega.datos.correo).toMatch(/^.•••@ejemplo\.com$/);
  });

  it('«Por correo» manda un solo correo con el total del historial y el enlace del recibo', async () => {
    const enviados = capturarCorreos();
    const ve = await viajeVe();
    const v = await terminarVe(ve);
    const pedir = () =>
      ve.e.m.llamar('POST', `/datos/viajes/${v.id}/recibo/enviar`, {}, ve.e.cliente.token);
    expect((await pedir()).datos).toMatchObject({ enviado: true, yaEnviado: false });
    // Dos toques: un solo correo, y el segundo no promete un envío que no hizo.
    expect((await pedir()).datos).toMatchObject({ enviado: false, yaEnviado: true });
    const correos = deRecibo(enviados);
    expect(correos).toHaveLength(1);
    const rec = (
      await ve.e.m.llamar('GET', `/datos/viajes/${v.id}/recibo`, undefined, ve.e.cliente.token)
    ).datos.recibo;
    const total = reciboParaMostrar(rec, 'es').lineas.find((l) => l.tipo === 'total')?.valor ?? '';
    expect(total).not.toBe('');
    expect(correos[0]!.text).toContain(`Total: ${total}`);
    expect(correos[0]!.text).toMatch(/https:\/\/divoox\.com\/es\/receipt\/[A-Za-z0-9_-]{40,60}/);
    expect(correos[0]!.text).toContain('Este recibo no es una factura fiscal.');
    // Sin «recordar», el próximo viaje vuelve a preguntar.
    const pref = await ve.e.m.llamar(
      'GET',
      '/datos/recibos/preferencia',
      undefined,
      ve.e.cliente.token,
    );
    expect(pref.datos.canal).toBeNull();
  });

  it('con «Recordar mi elección», el siguiente viaje manda el recibo solo y ya no pregunta', async () => {
    const enviados = capturarCorreos();
    const ve = await viajeVe();
    const v1 = await terminarVe(ve);
    expect(
      (
        await ve.e.m.llamar(
          'POST',
          `/datos/viajes/${v1.id}/recibo/enviar`,
          { recordar: true },
          ve.e.cliente.token,
        )
      ).estado,
    ).toBe(200);
    const v2 = await terminarVe(ve);
    expect(deRecibo(enviados)).toHaveLength(2);
    const entrega = await ve.e.m.llamar(
      'GET',
      `/datos/viajes/${v2.id}/recibo/entrega`,
      undefined,
      ve.e.cliente.token,
    );
    expect(entrega.datos).toMatchObject({ canal: 'correo', enviado: true, preguntar: false });
  });

  it('«No, gracias» recordado: no sale nada y no se vuelve a preguntar; se puede cambiar', async () => {
    const enviados = capturarCorreos();
    const ve = await viajeVe();
    const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
      ve.e.m.llamar(metodo, ruta, cuerpo, ve.e.cliente.token);
    expect((await yo('PUT', '/datos/recibos/preferencia', { canal: 'ninguno' })).estado).toBe(200);
    const v = await terminarVe(ve);
    expect(deRecibo(enviados)).toHaveLength(0);
    expect((await yo('GET', `/datos/viajes/${v.id}/recibo/entrega`)).datos).toMatchObject({
      canal: 'ninguno',
      preguntar: false,
      enviado: false,
    });
    // Borrar la elección: vuelve a preguntar.
    expect((await yo('PUT', '/datos/recibos/preferencia', { canal: null })).estado).toBe(200);
    expect((await yo('GET', `/datos/viajes/${v.id}/recibo/entrega`)).datos.preguntar).toBe(true);
    expect((await yo('PUT', '/datos/recibos/preferencia', { canal: 'fax' })).estado).toBe(400);
  });

  it('una cuenta sin correo real no recibe nada y la app se lo dice', async () => {
    const enviados = capturarCorreos();
    const ve = await viajeVe();
    await ve.e.m.DB.prepare('UPDATE usuarios SET correo = ? WHERE id = ?')
      .bind('584140000000@celular.divoox.invalid', ve.e.cliente.id)
      .run();
    const v = await terminarVe(ve);
    const r = await ve.e.m.llamar(
      'POST',
      `/datos/viajes/${v.id}/recibo/enviar`,
      {},
      ve.e.cliente.token,
    );
    expect(r.estado).toBe(409);
    expect(deRecibo(enviados)).toHaveLength(0);
    const entrega = await ve.e.m.llamar(
      'GET',
      `/datos/viajes/${v.id}/recibo/entrega`,
      undefined,
      ve.e.cliente.token,
    );
    expect(entrega.datos).toMatchObject({ tieneCorreo: false, correo: '' });
  });

  it('Estados Unidos: el recibo sale por correo al terminar, sin pedirlo y sin pregunta', async () => {
    const enviados = capturarCorreos();
    const us = await viajeUs();
    expect(deRecibo(enviados)).toHaveLength(0);
    expect(await us.cond.paso(us.id, 'terminar')).toBe(200);
    const correos = deRecibo(enviados);
    expect(correos).toHaveLength(1);
    // MCL 257.2135: origen y destino, tiempo, distancia y desglose del total.
    for (const dato of ['Punto de recogida', 'Destino', ' mi', 'min', 'Total'])
      expect(correos[0]!.text).toContain(dato);
    const entrega = await us.m.llamar(
      'GET',
      `/datos/viajes/${us.id}/recibo/entrega`,
      undefined,
      us.cliente.token,
    );
    expect(entrega.datos).toMatchObject({ siempre: true, enviado: true, preguntar: false });
    // En Cuenta no se ofrece «No recibirlo»: aquí el recibo es obligatorio.
    const pref = await us.m.llamar(
      'GET',
      '/datos/recibos/preferencia',
      undefined,
      us.cliente.token,
    );
    expect(pref.datos.siempre).toBe(true);
  });

  it('el correo recordado sale con las cuentas ya cerradas: lo cobrado en bolívares va en el recibo', async () => {
    const enviados = capturarCorreos();
    const ve = await viajeVe();
    // La tasa del día: con ella el viaje en efectivo guarda lo cobrado en bolívares al cerrar.
    expect(
      (
        await ve.e.m.llamar(
          'PUT',
          '/datos/admin/tasas-referencia/VE',
          { tasa: 236.4567 },
          ve.e.admin.token,
        )
      ).estado,
    ).toBe(200);
    expect(
      (
        await ve.e.m.llamar(
          'PUT',
          '/datos/recibos/preferencia',
          { canal: 'correo' },
          ve.e.cliente.token,
        )
      ).estado,
    ).toBe(200);
    const v = await terminarVe(ve);
    const correos = deRecibo(enviados);
    expect(correos).toHaveLength(1);
    // Lo cobrado en mano en bolívares se fija al cerrar el viaje: el correo sale después.
    const rec = (
      await ve.e.m.llamar('GET', `/datos/viajes/${v.id}/recibo`, undefined, ve.e.cliente.token)
    ).datos.recibo;
    const enMano = reciboParaMostrar(rec, 'es').enMano;
    expect(
      enMano,
      'el viaje en efectivo de Venezuela guarda lo cobrado en bolívares',
    ).not.toBeNull();
    expect(correos[0]!.text).toContain(`Pagado en mano, en bolívares: ${enMano!.valor}`);
  });

  it('un viaje que no terminó no tiene recibo para enviar ni enlace', async () => {
    const us = await viajeUs();
    for (const ruta of ['enviar', 'enlace'])
      expect(
        (await us.m.llamar('POST', `/datos/viajes/${us.id}/recibo/${ruta}`, {}, us.cliente.token))
          .estado,
      ).toBe(409);
  });
});

describe('C-RECIBO-UNA-SOLA-PIEZA', () => {
  afterEach(() => usarTransporteCorreo(null));

  it('el enlace del conductor (QR) abre el mismo recibo sin cuenta, con el mismo total, y da el PDF', async () => {
    const ve = await viajeVe();
    const v = await terminarVe(ve);
    const enlace = await ve.c.yo('POST', `/datos/conductor/viajes/${v.id}/recibo/enlace`, {});
    expect(enlace.estado).toBe(200);
    const url = String(enlace.datos.url);
    expect(url).toMatch(/^https:\/\/divoox\.com\/es\/receipt\/[A-Za-z0-9_-]{40,60}$/);
    // El conductor no recibe ningún dato de contacto del pasajero.
    expect(JSON.stringify(enlace.datos)).not.toMatch(/correo|telefono|@/);
    // Tocar otra vez da el mismo enlace (una escritura por viaje), y el del pasajero es el mismo.
    const otra = await ve.c.yo('POST', `/datos/conductor/viajes/${v.id}/recibo/enlace`, {});
    expect(otra.datos.url).toBe(url);
    const suyo = await ve.e.m.llamar(
      'POST',
      `/datos/viajes/${v.id}/recibo/enlace`,
      {},
      ve.e.cliente.token,
    );
    expect(suyo.datos.url).toBe(url);

    const codigo = url.split('/').pop() ?? '';
    const publico = await ve.e.m.llamar('GET', `/datos/recibos/${codigo}`);
    expect(publico.estado).toBe(200);
    const historial = (
      await ve.e.m.llamar('GET', `/datos/viajes/${v.id}/recibo`, undefined, ve.e.cliente.token)
    ).datos.recibo;
    expect(publico.datos.recibo.total).toBe(historial.total);
    expect(reciboParaMostrar(publico.datos.recibo, 'es')).toEqual(
      reciboParaMostrar(historial, 'es'),
    );
    expect(publico.datos.recibo.id).toBe(String(historial.id).slice(0, 8));
    expect(JSON.stringify(publico.datos)).not.toMatch(/telefono|correo/);
    // C-REFERENCIA-PRIVADA: quien abra el enlace no ve cómo entrar a la casa.
    await ve.e.m.DB.prepare(
      "UPDATE viajes SET origen_direccion = 'Calle 5 · Ref.: portón negro' WHERE operacion_id = ?",
    )
      .bind(v.id)
      .run();
    const conReferencia = await ve.e.m.llamar('GET', `/datos/recibos/${codigo}`);
    expect(conReferencia.datos.recibo.origen).toBe('Calle 5');
    // El texto para la impresora dice el mismo total y la leyenda.
    const total = reciboParaMostrar(historial, 'es').lineas.find((l) => l.tipo === 'total')!.valor;
    const texto = reciboComoTexto(publico.datos.recibo, 'es');
    expect(texto).toContain(total);
    expect(texto.replace(/\s+/g, ' ')).toContain('Este recibo no es una factura fiscal.');
    expect(Math.max(...texto.split('\n').map((l) => l.length))).toBeLessThanOrEqual(32);

    const pdf = await ve.e.m.crudo(`/datos/recibos/${codigo}/pdf?idioma=es`, { method: 'GET' });
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get('content-type')).toBe('application/pdf');
    expect(pdf.headers.get('x-robots-tag')).toContain('noindex');
    const bytes = new Uint8Array(await pdf.arrayBuffer());
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    expect(bytes.length).toBeGreaterThan(5000);
  });

  it('un código inventado o el viaje de otro conductor no abre nada', async () => {
    const ve = await viajeVe();
    const v = await terminarVe(ve);
    expect((await ve.e.m.llamar('GET', `/datos/recibos/${'a'.repeat(43)}`)).estado).toBe(404);
    expect((await ve.e.m.llamar('GET', '/datos/recibos/corto')).estado).toBe(404);
    const otro = await ve.e.m.cuenta('repartidor', 'Otro Conductor');
    expect(
      (await ve.e.m.llamar('POST', `/datos/conductor/viajes/${v.id}/recibo/enlace`, {}, otro.token))
        .estado,
    ).toBe(404);
  });

  it('el enlace vence a los 90 días de creado y al pedirlo otra vez se renueva (nunca un enlace muerto)', async () => {
    const ve = await viajeVe();
    const v = await terminarVe(ve);
    const pedir = () => ve.c.yo('POST', `/datos/conductor/viajes/${v.id}/recibo/enlace`, {});
    const codigo =
      String((await pedir()).datos.url)
        .split('/')
        .pop() ?? '';
    await ve.e.m.DB.prepare(
      "UPDATE recibos_enlaces SET creado_en = datetime('now', '-91 days') WHERE operacion_id = ?",
    )
      .bind(v.id)
      .run();
    expect((await ve.e.m.llamar('GET', `/datos/recibos/${codigo}`)).estado).toBe(404);
    // Un viaje viejo sigue teniendo recibo: el enlace nuevo abre y el viejo no.
    const nuevo =
      String((await pedir()).datos.url)
        .split('/')
        .pop() ?? '';
    expect(nuevo).not.toBe(codigo);
    expect((await ve.e.m.llamar('GET', `/datos/recibos/${nuevo}`)).estado).toBe(200);
    expect((await ve.e.m.llamar('GET', `/datos/recibos/${codigo}`)).estado).toBe(404);
  });

  it('el recibo dice lo cobrado de verdad: la espera y una cancelación anterior entran en el total', async () => {
    const ve = await viajeVe();
    const v = await terminarVe(ve);
    const yo = (ruta: string) => ve.e.m.llamar('GET', ruta, undefined, ve.e.cliente.token);
    const antes = (await yo(`/datos/viajes/${v.id}/recibo`)).datos.recibo;
    // Como lo deja el cierre de un viaje con 1,50 de espera y una cancelación anterior de 1,00.
    const otro = await pedirMotoVe(ve.e, 'efectivo');
    await ve.e.m.DB.batch([
      ve.e.m.DB.prepare(
        `INSERT INTO deudas_pasajero (id, cliente_id, operacion_id, motivo, monto, moneda, estado, cobrada_en)
         VALUES ('deuda-recibo', ?1, ?2, 'cancelacion', 100, ?3, 'cobrada', ?4)`,
      ).bind(ve.e.cliente.id, otro.id, antes.moneda, v.id),
      ve.e.m.DB.prepare('UPDATE viajes SET total_final_centavos = ?1 WHERE operacion_id = ?2').bind(
        antes.total + 250,
        v.id,
      ),
    ]);
    const rec = (await yo(`/datos/viajes/${v.id}/recibo`)).datos.recibo;
    expect(rec.total).toBe(antes.total + 250);
    expect(rec.desglose).toMatchObject({ espera: 150, cargoAnterior: 100 });
    const m = reciboParaMostrar(rec, 'es');
    expect(m.lineas.map((l) => l.etiqueta)).toEqual(
      expect.arrayContaining(['Tiempo de espera', 'Cancelación de un viaje anterior']),
    );
    // La lista de «Mis viajes» y el recibo público dicen el mismo total.
    const lista = (await yo('/datos/viajes/historial')).datos.viajes as {
      id: string;
      total: number;
    }[];
    expect(lista.find((x) => x.id === v.id)?.total).toBe(antes.total + 250);
    const enlace = await ve.c.yo('POST', `/datos/conductor/viajes/${v.id}/recibo/enlace`, {});
    const publico = (
      await ve.e.m.llamar('GET', `/datos/recibos/${String(enlace.datos.url).split('/').pop()}`)
    ).datos.recibo;
    expect(publico.total).toBe(antes.total + 250);
    // Lo público no lleva el id interno del viaje ni el código del regalo.
    expect(publico.id).toBe(v.id.slice(0, 8));
    expect(JSON.stringify(publico)).not.toContain(v.id);
  });
});

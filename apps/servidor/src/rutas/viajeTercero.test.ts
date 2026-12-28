import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';
import {
  ORIGEN_CCS,
  abrirCaracas,
  cargarPagoMovilVe,
  conductorListoVe,
  escenarioVe,
} from '../pruebas/motoVe';
import type { Env } from '../env';
import { avisarPagoMovilSinConfirmar, revisarParaOtro } from '../viajeTercero';

/**
 * C-VIAJE-TERCERO (6 dic 2026, orden de Richard por Gerencia) — todos los países. «Viaje para otra
 * persona»: quien tiene la app pide un Moto o un Carro para alguien que no la tiene (un abuelo, un niño),
 * lo paga y lo sigue en vivo. Paga siempre quien pide: saldo, tarjeta o pago móvil antes de que la
 * persona suba, o efectivo solo si quien pide está en el punto de recogida. El conductor ve para quién
 * es y si ya está pagado, pide el código de cuatro cifras y, en efectivo, confirma «Cobré en efectivo»
 * antes de arrancar. La persona recibe por SMS la placa y el seguimiento; quien pide recibe
 * «Rosa llegó a su destino».
 */
afterEach(() => vi.unstubAllGlobals());

const TWILIO = {
  TWILIO_ACCOUNT_SID: 'AC_prueba',
  TWILIO_AUTH_TOKEN: 'token_prueba',
  TWILIO_FROM: '+18665550100',
};
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Calle 5, casa 12' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Clínica, entrada principal' };
const ROSA = { nombre: 'Rosa Pérez', telefono: '3055550123' };
/** A unos 25 m de la recogida (quien pide está con Rosa) y a varios kilómetros (no está). */
const CERCA = { lat: 25.7619, lng: -80.1917 };
const LEJOS = { lat: 25.81, lng: -80.25 };

function serviciosSimulados() {
  const sms: { para: string; texto: string }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('exp.host')) {
      const n = (JSON.parse(String(init?.body)) as unknown[]).length;
      return Response.json({ data: Array.from({ length: n }, () => ({ status: 'ok' })) });
    }
    if (String(url).includes('twilio')) {
      const b = new URLSearchParams(String(init?.body ?? ''));
      sms.push({ para: b.get('To') ?? '', texto: b.get('Body') ?? '' });
      return Response.json({ sid: `SM${sms.length}` });
    }
    return new Response('{}', { status: 200 });
  });
  return sms;
}

async function escenario() {
  const sms = serviciosSimulados();
  const m = mundo(TWILIO, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Carmen Zurbarán');
  await m.llamar('PUT', '/datos/admin/servicios/carro', { estado: 'disponible' }, admin.token);
  await m.llamar(
    'PUT',
    '/datos/admin/servicios/carro/zonas/US-FL-MIAMI',
    { estado: 'disponible' },
    admin.token,
  );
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
  const cond = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'carro');
  let n = 0;
  const pedir = async (cuerpo: Record<string, unknown>) => {
    const cot = await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'carro', origen: ORIGEN, destino: DESTINO },
      cliente.token,
    );
    expect(cot.estado).toBe(201);
    return m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.datos.cotizacion.id, ...cuerpo },
      cliente.token,
      { 'idempotency-key': `tercero-${++n}-abcdef` },
    );
  };
  const oferta = async () =>
    (await m.llamar('GET', '/datos/conductor/operaciones/ofertas', undefined, cond.token)).datos
      .ofertas[0];
  const actual = async () =>
    (await m.llamar('GET', '/datos/conductor/operaciones/actual', undefined, cond.token)).datos
      .operacion;
  const vista = async () =>
    (await m.llamar('GET', '/datos/viajes/actual', undefined, cliente.token)).datos.viaje;
  const avisos = async (paso: string) =>
    (
      await m.DB.prepare(
        `SELECT titulo_es, cuerpo_es, titulo_en, cuerpo_en FROM avisos_enviados
          WHERE usuario_id = ? AND json_extract(datos_json, '$.tipo') = 'viaje'
            AND json_extract(datos_json, '$.paso') = ?`,
      )
        .bind(cliente.id, paso)
        .all<{ titulo_es: string; cuerpo_es: string; titulo_en: string; cuerpo_en: string }>()
    ).results;
  return { m, admin, cliente, cond, pedir, oferta, actual, vista, avisos, sms };
}

/** Un viaje en efectivo con quien pide al lado de Rosa: el caso base de casi todas las pruebas. */
const EN_EFECTIVO = {
  metodoPago: 'efectivo',
  paraOtro: { ...ROSA, conQuienPide: true, ubicacion: CERCA },
};

describe('C-VIAJE-TERCERO · pedir para otra persona', () => {
  it('el viaje guarda a Rosa, el conductor y quien pide la ven, y nace SIN código', async () => {
    const e = await escenario();
    const v = await e.pedir(EN_EFECTIVO);
    expect(v.estado).toBe(201);
    const id = v.datos.viaje.id as string;
    const fila = await e.m.DB.prepare(
      'SELECT pasajero_nombre, pasajero_telefono, pin_requerido FROM viajes WHERE operacion_id = ?',
    )
      .bind(id)
      .first();
    expect(fila).toEqual({
      pasajero_nombre: 'Rosa Pérez',
      pasajero_telefono: '+13055550123',
      pin_requerido: 0,
    });
    // C-REFERENCIA-PRIVADA: la oferta avisa que es para otra persona y cómo se paga, sin nombres.
    const oferta = await e.oferta();
    expect(oferta?.paraOtro).toEqual({
      nombre: expect.stringMatching(/^(nombre al aceptar|name after you accept)$/),
      pagado: false,
      cobrarEfectivo: true,
    });
    expect(JSON.stringify(oferta)).not.toMatch(/Rosa|Carmen/);
    expect(await e.cond.paso(id, 'aceptar')).toBe(200);
    expect((await e.actual()).paraOtro).toEqual({
      nombre: 'Rosa',
      pagado: false,
      cobrarEfectivo: true,
    });
    const mia = await e.vista();
    expect(mia.paraOtro).toEqual({ nombre: 'Rosa Pérez', conCelular: true });
    expect(mia.pin).toBeNull();
    expect(mia.pinRequerido).toBe(false);
    // Las Driver anteriores al 26 dic piden el código en todo viaje para otra persona: desde que
    // aceptan se les dice que no hace falta. Desde antes de «Llegué»: si lo marcan sin señal, la app se
    // queda con lo último que leyó y pediría un código que nadie tiene.
    expect((await e.actual()).abordaje_confirmado).toBe(true);
    await e.cond.paso(id, 'llegue');
    expect((await e.actual()).abordaje_confirmado).toBe(true);
    expect(await e.cond.paso(id, 'iniciar', { efectivoCobrado: true })).toBe(200);
  });

  it('un viaje que ya llevaba código cuando se publicó el cambio termina normal, con su código', async () => {
    const e = await escenario();
    const id = (await e.pedir(EN_EFECTIVO)).datos.viaje.id as string;
    await e.m.DB.prepare('UPDATE viajes SET pin_requerido = 1 WHERE operacion_id = ?')
      .bind(id)
      .run();
    expect(await e.cond.paso(id, 'aceptar')).toBe(200);
    const { pin } = await e.vista();
    expect(pin).toMatch(/^\d{4}$/);
    // La persona recibe su código, en el mensaje y en el enlace.
    const texto = e.sms.find((s) => s.para === '+13055550123')?.texto ?? '';
    expect(texto).toContain(String(pin));
    const codigo = /\/ride\/([A-Za-z0-9_-]+)/.exec(texto)?.[1] ?? '';
    const enlace = await e.m.llamar('GET', `/datos/publico/viaje/${codigo}`);
    expect(enlace.datos.viaje.paraTi.pin).toBe(pin);
    await e.cond.paso(id, 'llegue');
    expect((await e.actual()).abordaje_confirmado).toBe(false);
    expect(await e.cond.paso(id, 'iniciar', { efectivoCobrado: true })).toBe(400);
    expect(await e.cond.paso(id, 'iniciar', { pin, efectivoCobrado: true })).toBe(200);
    expect(await e.cond.paso(id, 'terminar')).toBe(200);
  });

  it('«Mi pasajero no está en el vehículo»: quien pidió lo avisa; quedan el reporte y la alerta', async () => {
    const e = await escenario();
    const id = (await e.pedir(EN_EFECTIVO)).datos.viaje.id as string;
    await e.cond.paso(id, 'aceptar');
    await e.cond.paso(id, 'llegue');
    await e.cond.paso(id, 'iniciar', { efectivoCobrado: true });
    expect((await e.vista()).noAbordo).toEqual({ puede: true, reportado: false });
    const r = await e.m.llamar(
      'POST',
      `/datos/viajes/${id}/no-estoy-en-el-vehiculo`,
      {},
      e.cliente.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect((await e.vista()).noAbordo).toEqual({ puede: true, reportado: true });
    const al = await e.m.DB.prepare(
      "SELECT detalle FROM alertas_regalo WHERE operacion_id = ? AND tipo = 'pasajero_no_abordo'",
    )
      .bind(id)
      .all<{ detalle: string }>();
    expect(al.results).toHaveLength(1);
    expect(al.results[0]?.detalle).toContain('Mi pasajero no está en el vehículo');
  });

  it('el nombre es de persona, el celular es un celular y no vale para un envío', async () => {
    const e = await escenario();
    const conNumeros = await e.pedir({
      ...EN_EFECTIVO,
      paraOtro: { ...EN_EFECTIVO.paraOtro, nombre: 'Rosa 123' },
    });
    expect(conNumeros.estado).toBe(422);
    const sinNombre = await e.pedir({
      ...EN_EFECTIVO,
      paraOtro: { ...EN_EFECTIVO.paraOtro, nombre: ' ' },
    });
    expect(sinNombre.estado).toBe(422);
    const malCelular = await e.pedir({
      ...EN_EFECTIVO,
      paraOtro: { ...EN_EFECTIVO.paraOtro, telefono: '12' },
    });
    expect(malCelular.estado).toBe(422);
    expect(malCelular.datos.error).toMatch(/celular|phone/);
  });

  it('efectivo solo si quien pide está con la persona: casilla obligatoria y su celular cerca de la recogida', async () => {
    const e = await escenario();
    const sinCasilla = await e.pedir({ metodoPago: 'efectivo', paraOtro: ROSA });
    expect(sinCasilla.estado).toBe(422);
    expect(sinCasilla.datos.error).toMatch(/con Rosa|with Rosa/);
    const lejos = await e.pedir({
      metodoPago: 'efectivo',
      paraOtro: { ...ROSA, conQuienPide: true, ubicacion: LEJOS },
    });
    expect(lejos.estado).toBe(422);
    expect(lejos.datos.error).toMatch(/punto de recogida|pickup point/);
    const sinUbicacion = await e.pedir({
      metodoPago: 'efectivo',
      paraOtro: { ...ROSA, conQuienPide: true },
    });
    expect(sinUbicacion.estado).toBe(422);
    expect((await e.pedir(EN_EFECTIVO)).estado).toBe(201);
  });

  it('en efectivo el conductor confirma «Cobré en efectivo» antes de arrancar', async () => {
    const e = await escenario();
    const id = (await e.pedir(EN_EFECTIVO)).datos.viaje.id as string;
    expect(await e.cond.paso(id, 'aceptar')).toBe(200);
    await e.cond.paso(id, 'llegue');
    expect(await e.cond.paso(id, 'iniciar', {})).toBe(409);
    expect(await e.cond.paso(id, 'iniciar', { efectivoCobrado: true })).toBe(200);
    const fila = await e.m.DB.prepare(
      'SELECT efectivo_cobrado_en IS NOT NULL AS cobrado FROM viajes WHERE operacion_id = ?',
    )
      .bind(id)
      .first<{ cobrado: number }>();
    expect(fila?.cobrado).toBe(1);
  });

  it('la persona recibe UN mensaje con la placa y el seguimiento, sin ningún código', async () => {
    const e = await escenario();
    const id = (await e.pedir(EN_EFECTIVO)).datos.viaje.id as string;
    expect(await e.cond.paso(id, 'aceptar')).toBe(200);
    expect(await e.cond.paso(id, 'aceptar')).toBe(200);
    const placa = (
      await e.m.DB.prepare('SELECT placa FROM vehiculos WHERE id = ?')
        .bind(e.cond.vehiculo)
        .first<{ placa: string }>()
    )?.placa;
    const aRosa = e.sms.filter((s) => s.para === '+13055550123');
    expect(aRosa).toHaveLength(1);
    expect(aRosa[0]?.texto).toContain(String(placa));
    expect(aRosa[0]?.texto).not.toMatch(/code|código/i);
    expect(aRosa[0]?.texto).toMatch(/\/ride\/[A-Za-z0-9_-]{16,}/);
    expect(aRosa[0]?.texto).toMatch(/Carmen/);
    const fila = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM sms_enviados WHERE tipo = 'viaje_tercero' AND usuario_id = ?",
    )
      .bind(e.cliente.id)
      .first<{ n: number }>();
    expect(fila?.n).toBe(1);
  });

  it('sin celular de la persona no sale ningún mensaje', async () => {
    const e = await escenario();
    const v = await e.pedir({
      metodoPago: 'efectivo',
      paraOtro: { nombre: 'Rosa Pérez', conQuienPide: true, ubicacion: CERCA },
    });
    expect(await e.cond.paso(v.datos.viaje.id as string, 'aceptar')).toBe(200);
    expect(e.sms).toHaveLength(0);
    expect((await e.vista()).paraOtro).toEqual({ nombre: 'Rosa Pérez', conCelular: false });
  });

  it('quien pide recibe los pasos con el nombre de la persona y, al llegar, «Rosa llegó a su destino»', async () => {
    const e = await escenario();
    const id = (await e.pedir(EN_EFECTIVO)).datos.viaje.id as string;
    await e.cond.paso(id, 'aceptar');
    expect((await e.avisos('aceptado'))[0]?.titulo_es).toMatch(/va por Rosa/);
    await e.cond.paso(id, 'llegue');
    await e.cond.paso(id, 'iniciar', { efectivoCobrado: true });
    expect(await e.cond.paso(id, 'terminar')).toBe(200);
    const fin = await e.avisos('terminado');
    expect(fin).toHaveLength(1);
    expect(`${fin[0]?.titulo_es} ${fin[0]?.cuerpo_es}`).toBe(
      'Rosa llegó a su destino. ¡Viaje exitoso! Califica a tu conductor.',
    );
    expect(`${fin[0]?.titulo_en} ${fin[0]?.cuerpo_en}`).toBe(
      'Rosa arrived at the destination. Successful ride! Rate your driver.',
    );
  });

  it('al borrar la cuenta de quien pidió, el nombre y el celular de la persona se borran', async () => {
    const e = await escenario();
    const id = (await e.pedir(EN_EFECTIVO)).datos.viaje.id as string;
    const cancelar = await e.m.llamar('POST', `/datos/viajes/${id}/cancelar`, {}, e.cliente.token, {
      'idempotency-key': 'cancelar-tercero-1',
    });
    expect(cancelar.estado).toBe(200);
    const r = await e.m.llamar('DELETE', '/datos/cuentas/yo', undefined, e.cliente.token);
    expect([200, 204]).toContain(r.estado);
    const fila = await e.m.DB.prepare(
      'SELECT pasajero_nombre, pasajero_telefono FROM viajes WHERE operacion_id = ?',
    )
      .bind(id)
      .first();
    expect(fila).toEqual({ pasajero_nombre: null, pasajero_telefono: null });
  });
});

describe('C-VIAJE-TERCERO · el enlace de la persona, sin app', () => {
  it('muestra quién lo pidió y si está pagado; el botón de seguridad llega al equipo; caduca al terminar', async () => {
    const e = await escenario();
    const id = (await e.pedir(EN_EFECTIVO)).datos.viaje.id as string;
    expect(await e.cond.paso(id, 'aceptar')).toBe(200);
    const codigo = /\/ride\/([A-Za-z0-9_-]+)/.exec(e.sms[0]?.texto ?? '')?.[1] ?? '';
    const ver = () => e.m.llamar('GET', `/datos/publico/viaje/${codigo}`);
    expect((await ver()).datos.viaje.paraTi).toEqual({
      nombre: 'Rosa',
      pidio: 'Carmen',
      pin: null,
      pagado: false,
      conductorFoto: false,
    });
    // C-EMERGENCIA-UBICACION-CON-HORA: un cuerpo vacío o roto no impide el aviso.
    for (const body of [undefined, '{"lat": 25.76,'])
      expect(
        (await e.m.crudo(`/datos/publico/viaje/${codigo}/emergencia`, { method: 'POST', body }))
          .status,
      ).toBe(200);
    const panico = await e.m.llamar('POST', `/datos/publico/viaje/${codigo}/emergencia`, {
      lat: 25.7618,
      lng: -80.1918,
    });
    expect(panico.estado).toBe(200);
    const fila = await e.m.DB.prepare(
      'SELECT actor_id, rol FROM emergencias_viaje WHERE operacion_id = ?',
    )
      .bind(id)
      .first();
    expect(fila).toEqual({ actor_id: e.cliente.id, rol: 'pasajero' });
    await e.cond.paso(id, 'llegue');
    await e.cond.paso(id, 'iniciar', { efectivoCobrado: true });
    // Ya a bordo, el código no se muestra más.
    expect((await ver()).datos.viaje.paraTi.pin).toBeNull();
    await e.cond.paso(id, 'terminar');
    expect((await ver()).datos.viaje.terminado).toBe(true);
    // C-EMERGENCIA-SIN-FRENO: hasta media hora después todavía puede pedir ayuda; luego, ya no.
    const pedir = () => e.m.llamar('POST', `/datos/publico/viaje/${codigo}/emergencia`, {});
    expect((await pedir()).estado).toBe(200);
    await e.m.DB.prepare(
      "UPDATE viajes SET terminado_en = datetime('now', '-31 minutes') WHERE operacion_id = ?",
    )
      .bind(id)
      .run();
    const tarde = await pedir();
    expect(tarde.estado).toBe(404);
  });

  it('la página sabe el país, manda la ubicación nueva al MISMO caso y nada la rechaza', async () => {
    const e = await escenario();
    const id = (await e.pedir(EN_EFECTIVO)).datos.viaje.id as string;
    expect(await e.cond.paso(id, 'aceptar')).toBe(200);
    const codigo = /\/ride\/([A-Za-z0-9_-]+)/.exec(e.sms[0]?.texto ?? '')?.[1] ?? '';
    const RUTA = `/datos/publico/viaje/${codigo}`;
    expect((await e.m.llamar('GET', RUTA)).datos.viaje.pais).toBe('US');
    // Sin cuerpo: la emergencia queda igual.
    const p = await e.m.llamar('POST', `${RUTA}/emergencia`, { llamadaAbierta: true });
    expect(p.estado).toBe(200);
    const caso = String(p.datos.panicoId);
    const ubicar = (codigoRuta: string, panico: string, cuerpo?: unknown) =>
      e.m.llamar(
        'POST',
        `/datos/publico/viaje/${codigoRuta}/emergencia/${panico}/ubicacion`,
        cuerpo,
      );
    const u = await ubicar(codigo, caso, { lat: 25.7618, lng: -80.1918, edadS: 2 });
    expect(u.datos).toMatchObject({ ok: true, actualizada: true });
    const f = await e.m.DB.prepare(
      'SELECT id, toques, lat, abrio_llamada, en_curso FROM emergencias_viaje',
    ).all();
    expect(f.results).toEqual([
      { id: caso, toques: 1, lat: 25.7618, abrio_llamada: 1, en_curso: 1 },
    ]);
    // Vacía o rota: ni error ni otro caso.
    expect((await ubicar(codigo, caso)).datos).toMatchObject({ actualizada: false });
    expect((await ubicar(codigo, caso, { lat: 'x' })).estado).toBe(200);
    // Solo ese caso y ese viaje.
    expect((await ubicar(codigo, 'otro-caso', { lat: 1, lng: 1 })).estado).toBe(404);
    expect((await ubicar('A'.repeat(43), caso, { lat: 1, lng: 1 })).estado).toBe(404);
    // Una respuesta que no se entiende cuenta como «sin respuesta»: sube a rojo, no se rechaza.
    expect((await e.m.llamar('POST', `${RUTA}/emergencia/${caso}/respuesta`, {})).estado).toBe(200);
  });

  it('un enlace de «Compartir viaje» no sirve para el botón de seguridad de la persona', async () => {
    const e = await escenario();
    const id = (await e.pedir(EN_EFECTIVO)).datos.viaje.id as string;
    await e.cond.paso(id, 'aceptar');
    const compartido = await e.m.llamar(
      'POST',
      `/datos/viajes/${id}/compartir`,
      {},
      e.cliente.token,
    );
    const codigo = String(compartido.datos.url).split('/ride/')[1];
    expect(
      (await e.m.llamar('GET', `/datos/publico/viaje/${codigo}`)).datos.viaje.paraTi,
    ).toBeNull();
    expect((await e.m.llamar('POST', `/datos/publico/viaje/${codigo}/emergencia`, {})).estado).toBe(
      404,
    );
  });
});

describe('C-VIAJE-TERCERO · formas de pago', () => {
  const base = {
    pais: 'US',
    origen: { lat: ORIGEN.lat, lng: ORIGEN.lng },
    pagoMovilParte: null,
    esEnvio: false,
  };
  it('con tarjeta, saldo o pago móvil no hace falta estar con la persona', () => {
    for (const metodoPago of ['tarjeta', 'saldo', 'pago_movil'])
      expect(revisarParaOtro({ nombre: 'Rosa Pérez' }, { ...base, metodoPago })).toEqual({
        nombre: 'Rosa Pérez',
        telefono: null,
      });
  });
  it('el pago dividido lleva efectivo: también exige estar en el punto', () => {
    expect(() =>
      revisarParaOtro(
        { nombre: 'Rosa Pérez' },
        { ...base, metodoPago: 'pago_movil', pagoMovilParte: 100 },
      ),
    ).toThrow(/con Rosa/);
  });
  it('un envío no se pide para otra persona', () => {
    expect(() =>
      revisarParaOtro({ nombre: 'Rosa Pérez' }, { ...base, metodoPago: 'tarjeta', esEnvio: true }),
    ).toThrow(/envío/);
  });
});

describe('C-VIAJE-TERCERO · pago móvil en Venezuela', () => {
  it('el conductor confirma que le llegó el pago móvil ANTES de que la persona suba', async () => {
    const e = await escenarioVe();
    await abrirCaracas(e);
    const c = await conductorListoVe(e, 2000);
    await cargarPagoMovilVe(c);
    const cot = await e.m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      {
        servicio: 'moto',
        origen: ORIGEN_CCS,
        destino: { lat: 10.4806, lng: -66.8406, direccion: 'Destino' },
      },
      e.cliente.token,
    );
    const v = await e.m.llamar(
      'POST',
      '/datos/viajes',
      {
        cotizacionId: cot.datos.cotizacion.id,
        metodoPago: 'pago_movil',
        paraOtro: { nombre: 'Rosa Pérez' },
      },
      e.cliente.token,
    );
    expect(v.estado).toBe(201);
    const id = v.datos.viaje.id as string;
    const oferta = (await c.yo('GET', '/datos/conductor/operaciones/ofertas')).datos.ofertas[0];
    expect(oferta.paraOtro).toEqual({
      nombre: expect.stringMatching(/^(nombre al aceptar|name after you accept)$/),
      pagado: true,
      cobrarEfectivo: false,
    });
    expect((await c.paso(id, 'aceptar')).estado).toBe(200);
    await c.paso(id, 'llegue');
    const sinPago = await c.paso(id, 'iniciar', {});
    expect(sinPago.estado).toBe(409);
    expect(sinPago.datos.error).toMatch(/pago móvil|Pago Móvil|mobile payment/);
    expect((await c.paso(id, 'pago-movil', { recibido: true, referencia: '000123' })).estado).toBe(
      200,
    );
    expect((await c.paso(id, 'iniciar', {})).estado).toBe(200);
  });

  it('si a los cinco minutos el pago móvil sigue sin confirmar, quien pidió recibe UN aviso', async () => {
    const e = await escenarioVe();
    await abrirCaracas(e);
    const c = await conductorListoVe(e, 2000);
    await cargarPagoMovilVe(c);
    const cot = await e.m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      {
        servicio: 'moto',
        origen: ORIGEN_CCS,
        destino: { lat: 10.4806, lng: -66.8406, direccion: 'Destino' },
      },
      e.cliente.token,
    );
    const v = await e.m.llamar(
      'POST',
      '/datos/viajes',
      {
        cotizacionId: cot.datos.cotizacion.id,
        metodoPago: 'pago_movil',
        paraOtro: { nombre: 'Rosa Pérez' },
      },
      e.cliente.token,
    );
    const id = v.datos.viaje.id as string;
    expect((await c.paso(id, 'aceptar')).estado).toBe(200);
    const env = {} as Env;
    expect(await avisarPagoMovilSinConfirmar(env, e.m.DB)).toBe(0);
    await e.m.DB.prepare(
      "UPDATE viajes SET asignado_en = datetime('now', '-6 minutes') WHERE operacion_id = ?",
    )
      .bind(id)
      .run();
    expect(await avisarPagoMovilSinConfirmar(env, e.m.DB)).toBe(1);
    expect(await avisarPagoMovilSinConfirmar(env, e.m.DB)).toBe(0);
    const avisos = await e.m.DB.prepare(
      `SELECT titulo_es FROM avisos_enviados WHERE usuario_id = ?
          AND json_extract(datos_json, '$.paso') = 'pago_movil_pendiente'`,
    )
      .bind(e.cliente.id)
      .all<{ titulo_es: string }>();
    expect(avisos.results).toHaveLength(1);
    expect(avisos.results[0]?.titulo_es).toMatch(/Rosa/);
  });
});

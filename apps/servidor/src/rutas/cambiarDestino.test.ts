import { CAMBIOS_PARADAS_MAXIMOS } from './paradasViaje';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';
import { olvidarPaisesDePuntos } from '../destinoEnElPais';
import { CAMBIOS_DESTINO_MAXIMOS } from './destinoViaje';

/**
 * C-CAMBIAR-DESTINO (2 dic 2026, orden de Richard por Gerencia) — todos los países, Moto y Carro.
 * El pasajero cambia el destino con el viaje pedido o en marcha, como «Change destination» de Uber y
 * «Editar ruta» de DiDi: ve el precio nuevo (misma tarifa y mismo multiplicador de su cotización),
 * confirma, y el conductor recibe el aviso y la ruta nueva. Ficha:
 * docs/investigaciones-rea/2026-12-02-cambiar-destino.md.
 */
const ZONA = 'US-FL-MIAMI';
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const PARADA = { lat: 25.775, lng: -80.16, direccion: 'Parada en la farmacia' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' };
const LEJOS = { lat: 25.82, lng: -80.12, direccion: 'Destino nuevo más lejos' };
const CERCA = { lat: 25.772, lng: -80.175, direccion: 'Destino nuevo más cerca' };
const OTRO_PAIS = { lat: 4.65, lng: -74.05, direccion: 'Otro país' };
const TARIFA = { base: 300, porKm: 120, porMinuto: 25, minimo: 800, porMinutoEspera: 50 };
const SECRETO = `whsec_${crypto.randomUUID()}`;

let stripe: { url: string; cuerpo: string }[] = [];

beforeEach(() => {
  olvidarPaisesDePuntos();
  stripe = [];
  vi.stubGlobal('fetch', async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url instanceof Request ? url.url : url);
    // Google (búsqueda cercana): solo se consulta fuera de las ciudades nuestras.
    if (u.includes('places:searchNearby'))
      return Response.json({
        places: [{ addressComponents: [{ shortText: 'CO', types: ['country'] }] }],
      });
    stripe.push({ url: u, cuerpo: decodeURIComponent(String(init?.body ?? '')) });
    if (/\/payment_intents$/.test(u))
      return Response.json({ id: 'pi_destino', client_secret: 'pi_destino_secret' });
    if (u.endsWith('/payment_intents/pi_destino/capture')) {
      const monto = Number(/amount_to_capture=(\d+)/.exec(String(init?.body ?? ''))?.[1] ?? 0);
      return Response.json({ id: 'pi_destino', status: 'succeeded', amount_received: monto });
    }
    return Response.json({ id: 'x', client_secret: 'cs' });
  });
});
afterEach(() => vi.unstubAllGlobals());

async function firmar(cuerpo: string) {
  const t = Math.floor(Date.now() / 1000);
  const llave = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(SECRETO),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const f = await crypto.subtle.sign('HMAC', llave, new TextEncoder().encode(`${t}.${cuerpo}`));
  return `t=${t},v1=${[...new Uint8Array(f)].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}

async function ciudad(servicio: 'carro' | 'envios' = 'carro') {
  const m = mundo(
    {
      STRIPE_SECRET_KEY: 'sk_test_x',
      STRIPE_WEBHOOK_SECRET: SECRETO,
      GOOGLE_PLACES_KEY: 'llave-de-prueba-de-google-places-0001',
    },
    { host: 'staging.tumbite.com' },
  );
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Paula Pasajera');
  await m.llamar(
    'PUT',
    `/datos/admin/servicios/${servicio}`,
    { estado: 'disponible' },
    admin.token,
  );
  await m.llamar(
    'PUT',
    `/datos/admin/servicios/${servicio}/zonas/${ZONA}`,
    { estado: 'disponible' },
    admin.token,
  );
  const t = await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    { servicio, zona: ZONA, tarifa: TARIFA, motivo: 'Tarifa de prueba' },
    admin.token,
  );
  expect(t.estado).toBeLessThan(300);
  const cotizar = async (mas: object = {}) =>
    (
      await m.llamar(
        'POST',
        '/datos/viajes/cotizar',
        { servicio, origen: ORIGEN, destino: DESTINO, ...mas },
        cliente.token,
      )
    ).datos.cotizacion as { id: string; total: number };
  const pedir = async (cotizacionId: string, metodoPago = 'efectivo') => {
    const r = await m.llamar('POST', '/datos/viajes', { cotizacionId, metodoPago }, cliente.token);
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    return r.datos.viaje.id as string;
  };
  const destino = (id: string, cuerpo: object, token = cliente.token) =>
    m.llamar('POST', `/datos/viajes/${id}/destino`, cuerpo, token);
  /** Mira el precio y lo confirma con el total que mostró el servidor. */
  const cambiar = async (id: string, a: object) => {
    const vista = await destino(id, { destino: a });
    expect(vista.estado, JSON.stringify(vista.datos)).toBe(200);
    return destino(id, { destino: a, confirmar: true, totalVisto: vista.datos.cambio.totalNuevo });
  };
  const autorizar = async (id: string, monto: number) => {
    const cuerpo = JSON.stringify({
      id: `evt_${crypto.randomUUID()}`,
      type: 'payment_intent.amount_capturable_updated',
      data: { object: { id: 'pi_destino', amount_capturable: monto, metadata: { viaje_id: id } } },
    });
    return m.crudo('/datos/stripe/aviso', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'stripe-signature': await firmar(cuerpo) },
      body: cuerpo,
    });
  };
  return { m, admin, cliente, cotizar, pedir, destino, cambiar, autorizar };
}

type Mundo = ReturnType<typeof mundo>;

async function enCurso(
  e: Awaited<ReturnType<typeof ciudad>>,
  id: string,
  c: Awaited<ReturnType<typeof conductorDeMoto>>,
) {
  expect(await c.paso(id, 'aceptar')).toBe(200);
  const pin = (await e.m.llamar('GET', '/datos/viajes/actual', undefined, e.cliente.token)).datos
    .viaje.pin;
  expect(await c.paso(id, 'llegue')).toBe(200);
  expect(await c.paso(id, 'iniciar', { pin })).toBe(200);
}

async function terminar(m: Mundo, conductor: { id: string; token: string }, id: string) {
  // C-VIAJE-DESTINO: se termina en el destino que el viaje tiene en ese momento (pudo cambiar).
  const v = await m.DB.prepare('SELECT destino_lat, destino_lng FROM viajes WHERE operacion_id = ?')
    .bind(id)
    .first<{ destino_lat: number; destino_lng: number }>();
  if (v)
    await m.DB.prepare(
      "UPDATE repartidores SET lat = ?, lng = ?, ubicacion_en = datetime('now') WHERE usuario_id = ?",
    )
      .bind(v.destino_lat, v.destino_lng, conductor.id)
      .run();
  const r = await m.crudo(`/datos/conductor/operaciones/${id}/terminar`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${conductor.token}`,
      'content-type': 'application/json',
      'idempotency-key': `terminar-${id}`,
    },
    body: '{}',
  });
  return { estado: r.status, datos: (await r.json()) as { totalFinal?: number; error?: string } };
}

const fila = (m: Mundo, id: string) =>
  m.DB.prepare(
    `SELECT v.destino_lat, v.destino_lng, v.destino_direccion, q.total, q.destino_direccion AS cot_destino
       FROM viajes v JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id WHERE v.operacion_id = ?`,
  )
    .bind(id)
    .first<{
      destino_lat: number;
      destino_lng: number;
      destino_direccion: string;
      total: number;
      cot_destino: string;
    }>();

// Cada prueba arma una o dos ciudades enteras: con la máquina cargada pasan de los 5 s de siempre.
describe(
  'Cambiar el destino con el viaje en curso (C-CAMBIAR-DESTINO)',
  { timeout: 30_000 },
  () => {
    it('mirar el precio no cambia nada; confirmar aplica destino y precio, y el conductor lo ve', async () => {
      const e = await ciudad();
      const c = await conductorDeMoto(e.m, ORIGEN, ZONA, 'carro');
      const cot = await e.cotizar();
      const id = await e.pedir(cot.id);
      await enCurso(e, id, c);

      // 1) Solo mirar: el precio nuevo viene calculado y nada se guarda.
      const vista = await e.destino(id, { destino: LEJOS });
      expect(vista.estado, JSON.stringify(vista.datos)).toBe(200);
      expect(vista.datos.cambio).toMatchObject({
        totalActual: cot.total,
        aplicado: false,
        permitido: true,
      });
      expect(vista.datos.cambio.totalNuevo).toBeGreaterThan(cot.total);
      expect(await fila(e.m, id)).toMatchObject({
        destino_direccion: DESTINO.direccion,
        total: cot.total,
      });
      expect(
        await e.m.DB.prepare('SELECT COUNT(*) AS n FROM cambios_viaje').first<{ n: number }>(),
      ).toEqual({ n: 0 });

      // 2) Confirmar con el total que vio: queda el destino nuevo y el precio nuevo.
      const hecho = await e.destino(id, {
        destino: LEJOS,
        confirmar: true,
        totalVisto: vista.datos.cambio.totalNuevo,
      });
      expect(hecho.estado, JSON.stringify(hecho.datos)).toBe(200);
      expect(hecho.datos.cambio.aplicado).toBe(true);
      const nuevo = vista.datos.cambio.totalNuevo as number;
      expect(await fila(e.m, id)).toMatchObject({
        destino_lat: LEJOS.lat,
        destino_lng: LEJOS.lng,
        destino_direccion: LEJOS.direccion,
        cot_destino: LEJOS.direccion,
        total: nuevo,
      });

      // La bitácora del viaje: quién, de dónde a dónde, precio antes y después.
      const cambio = await e.m.DB.prepare(
        "SELECT actor, actor_id, total_antes, total_despues, destino_json FROM cambios_viaje WHERE operacion_id = ? AND tipo = 'destino'",
      )
        .bind(id)
        .first<{
          actor: string;
          actor_id: string;
          total_antes: number;
          total_despues: number;
          destino_json: string;
        }>();
      expect(cambio).toMatchObject({
        actor: 'cliente',
        actor_id: e.cliente.id,
        total_antes: cot.total,
        total_despues: nuevo,
      });
      expect(JSON.parse(String(cambio?.destino_json))).toMatchObject({
        antes: { direccion: DESTINO.direccion },
        despues: { direccion: LEJOS.direccion },
      });

      // El pasajero ve el destino nuevo y el precio nuevo.
      const delPasajero = (
        await e.m.llamar('GET', '/datos/viajes/actual', undefined, e.cliente.token)
      ).datos.viaje;
      expect(delPasajero.destino).toMatchObject({ direccion: LEJOS.direccion, lat: LEJOS.lat });
      expect(delPasajero.total).toBe(nuevo);

      // El conductor ve el destino nuevo (su mapa y su navegación lo leen de aquí) y la franja del cambio.
      const delConductor = (
        await e.m.llamar('GET', '/datos/conductor/operaciones/actual', undefined, c.token)
      ).datos.operacion;
      expect(delConductor).toMatchObject({
        destino_direccion: LEJOS.direccion,
        destino_lat: LEJOS.lat,
        destino_lng: LEJOS.lng,
        total: nuevo,
      });
      expect(delConductor.destino_cambiado).toMatchObject({
        antes: DESTINO.direccion,
        despues: LEJOS.direccion,
        totalAntes: cot.total,
        totalDespues: nuevo,
      });
      // Y el aviso al celular (queda en su campana).
      const aviso = await e.m.DB.prepare(
        'SELECT titulo_es, titulo_en, datos_json FROM avisos_enviados WHERE usuario_id = ? ORDER BY rowid DESC',
      )
        .bind(c.id)
        .first<{ titulo_es: string; titulo_en: string; datos_json: string }>();
      expect(aviso).toMatchObject({
        titulo_es: 'El pasajero cambió el destino',
        titulo_en: 'The rider changed the destination',
      });
      expect(JSON.parse(String(aviso?.datos_json))).toMatchObject({ tipo: 'viaje', viajeId: id });

      // El cobro final en efectivo es el total nuevo.
      const fin = await terminar(e.m, c, id);
      expect(fin.estado, JSON.stringify(fin.datos)).toBe(200);
      expect(fin.datos.totalFinal).toBe(nuevo);

      // Y la ficha del equipo lo cuenta en la línea de tiempo.
      const ficha = await e.m.llamar('GET', `/datos/admin/viajes/${id}`, undefined, e.admin.token);
      expect(ficha.estado).toBe(200);
      const paso = (ficha.datos.viaje?.linea ?? ficha.datos.linea ?? []).find(
        (p: { evento: string }) => p.evento === 'destino_cambiado',
      );
      expect(paso?.detalle, JSON.stringify(ficha.datos.viaje?.linea)).toContain(LEJOS.direccion);
    });

    it('el precio que manda la app se ignora: solo vale el que calcula el servidor', async () => {
      const e = await ciudad();
      const cot = await e.cotizar();
      const id = await e.pedir(cot.id);
      const vista = (await e.destino(id, { destino: LEJOS })).datos.cambio;
      // Un total que no es el del servidor: no pasa y nada cambia.
      const malo = await e.destino(id, {
        destino: LEJOS,
        confirmar: true,
        totalVisto: vista.totalNuevo - 1,
      });
      expect(malo.estado).toBe(409);
      // Sin haber visto el precio tampoco se confirma.
      expect((await e.destino(id, { destino: LEJOS, confirmar: true })).estado).toBe(422);
      expect((await fila(e.m, id))?.total).toBe(cot.total);
      // Campos de precio inventados en el cuerpo no cuentan.
      const hecho = await e.destino(id, {
        destino: LEJOS,
        confirmar: true,
        totalVisto: vista.totalNuevo,
        total: 1,
        totalNuevo: 1,
        precio: 1,
      });
      expect(hecho.estado).toBe(200);
      expect((await fila(e.m, id))?.total).toBe(vista.totalNuevo);
    });

    it('confirmar dos veces el mismo cambio no lo repite (idempotente)', async () => {
      const e = await ciudad();
      const cot = await e.cotizar();
      const id = await e.pedir(cot.id);
      const vista = (await e.destino(id, { destino: LEJOS })).datos.cambio;
      const cuerpo = { destino: LEJOS, confirmar: true, totalVisto: vista.totalNuevo };
      const uno = await e.destino(id, cuerpo);
      const dos = await e.destino(id, cuerpo);
      expect(uno.estado).toBe(200);
      expect(dos.estado, JSON.stringify(dos.datos)).toBe(200);
      expect(dos.datos.cambio).toMatchObject({ aplicado: true, totalNuevo: vista.totalNuevo });
      expect(
        await e.m.DB.prepare('SELECT COUNT(*) AS n FROM cambios_viaje WHERE operacion_id = ?')
          .bind(id)
          .first<{ n: number }>(),
      ).toEqual({ n: 1 });
      expect((await fila(e.m, id))?.total).toBe(vista.totalNuevo);
    });

    it('un viaje terminado o cancelado ya no cambia de destino (409)', async () => {
      const e = await ciudad();
      const c = await conductorDeMoto(e.m, ORIGEN, ZONA, 'carro');
      const id = await e.pedir((await e.cotizar()).id);
      await enCurso(e, id, c);
      expect((await terminar(e.m, c, id)).estado).toBe(200);
      expect((await e.destino(id, { destino: LEJOS })).estado).toBe(409);

      const otro = await e.pedir((await e.cotizar()).id);
      const cancelar = await e.m.crudo(`/datos/viajes/${otro}/cancelar`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${e.cliente.token}`,
          'content-type': 'application/json',
          'idempotency-key': `cancelar-${otro}`,
        },
        body: '{}',
      });
      expect(cancelar.status).toBe(200);
      expect((await e.destino(otro, { destino: LEJOS })).estado).toBe(409);
      // El viaje de otro pasajero no existe para ti.
      const intruso = await e.m.cuenta('cliente', 'Otra Persona');
      const id3 = await e.pedir((await e.cotizar()).id);
      expect((await e.destino(id3, { destino: LEJOS }, intruso.token)).estado).toBe(404);
    });

    it('un destino fuera del país del viaje da un error claro', async () => {
      const e = await ciudad();
      const id = await e.pedir((await e.cotizar()).id);
      const r = await e.destino(id, { destino: OTRO_PAIS });
      expect(r.estado).toBe(422);
      expect(r.datos.error).toMatch(
        /El destino tiene que estar en el mismo país del viaje|The destination has to be in the same country/,
      );
      expect((await fila(e.m, id))?.destino_direccion).toBe(DESTINO.direccion);
    });

    it('con tarjeta: bajar de precio se captura el total nuevo; subir de lo autorizado no se deja', async () => {
      const e = await ciudad();
      const c = await conductorDeMoto(e.m, ORIGEN, ZONA, 'carro');
      const cot = await e.cotizar();
      const id = await e.pedir(cot.id, 'tarjeta');
      expect((await e.autorizar(id, cot.total)).status).toBe(200);
      await enCurso(e, id, c);
      // Más lejos sube por encima de lo autorizado: se ve el motivo y no se aplica.
      const sube = (await e.destino(id, { destino: LEJOS })).datos.cambio;
      expect(sube).toMatchObject({ permitido: false, aplicado: false });
      expect(sube.motivo).toMatch(/tarjeta|With a card/);
      expect(
        (await e.destino(id, { destino: LEJOS, confirmar: true, totalVisto: sube.totalNuevo }))
          .estado,
      ).toBe(409);
      // Más cerca baja: se aplica y al terminar se captura el total nuevo.
      const baja = await e.cambiar(id, CERCA);
      expect(baja.estado, JSON.stringify(baja.datos)).toBe(200);
      const nuevo = baja.datos.cambio.totalNuevo as number;
      expect(nuevo).toBeLessThan(cot.total);
      const fin = await terminar(e.m, c, id);
      expect(fin.estado, JSON.stringify(fin.datos)).toBe(200);
      expect(fin.datos.totalFinal).toBe(nuevo);
      const capturas = stripe.filter((x) => x.url.endsWith('/payment_intents/pi_destino/capture'));
      expect(capturas).toHaveLength(1);
      expect(capturas[0]?.cuerpo).toContain(`amount_to_capture=${nuevo}`);
    });

    it('las paradas que faltan se conservan y entran en el precio nuevo', async () => {
      const e = await ciudad();
      const cot = await e.cotizar({ paradas: [PARADA] });
      const id = await e.pedir(cot.id);
      const sinParada = await ciudad();
      const id2 = await sinParada.pedir((await sinParada.cotizar()).id);
      const conParada = (await e.destino(id, { destino: LEJOS })).datos.cambio.totalNuevo as number;
      const solo = (await sinParada.destino(id2, { destino: LEJOS })).datos.cambio
        .totalNuevo as number;
      expect(conParada).toBeGreaterThan(solo);
      expect((await e.cambiar(id, LEJOS)).estado).toBe(200);
      const paradas = await e.m.DB.prepare(
        "SELECT direccion, estado FROM paradas_viaje WHERE operacion_id = ? AND estado != 'quitada'",
      )
        .bind(id)
        .all();
      expect(paradas.results).toEqual([{ direccion: PARADA.direccion, estado: 'pendiente' }]);
    });

    it('el pasajero no puede cambiar el destino sin fin; envíos y precio de la zona no admiten el cambio', async () => {
      const e = await ciudad();
      const id = await e.pedir((await e.cotizar()).id);
      for (let i = 0; i < CAMBIOS_DESTINO_MAXIMOS; i++)
        expect((await e.cambiar(id, i % 2 ? LEJOS : CERCA)).estado, `cambio ${i + 1}`).toBe(200);
      const tope = await e.cambiar(id, i2(CAMBIOS_DESTINO_MAXIMOS) ? LEJOS : CERCA);
      expect(tope.estado).toBe(409);

      // Precio de la zona: el trayecto es ese (C-PRECIO-ZONA). Otro viaje, de otro pasajero.
      const e2 = await ciudad();
      const id2 = await e2.pedir((await e2.cotizar()).id);
      await e2.m.DB.prepare(
        `UPDATE cotizaciones_viaje SET desglose_json = json_set(desglose_json, '$.precioZona', total)
        WHERE id = (SELECT cotizacion_id FROM viajes WHERE operacion_id = ?)`,
      )
        .bind(id2)
        .run();
      const zona = await e2.destino(id2, { destino: LEJOS });
      expect(zona.estado).toBe(409);
      expect(zona.datos.error).toMatch(/precio de la zona|local fixed price/);

      // Envíos: el destinatario y su código de entrega van con esa dirección.
      const env = await ciudad('envios');
      const r = await env.m.llamar(
        'POST',
        '/datos/viajes',
        {
          cotizacionId: (await env.cotizar()).id,
          metodoPago: 'efectivo',
          paquete: {
            descripcion: 'Una caja con documentos',
            valorDeclarado: 5_000,
            destinatario: { nombre: 'Lucía Destino', telefono: '3055550177' },
            sinProhibidos: true,
          },
        },
        env.cliente.token,
      );
      expect(r.estado, JSON.stringify(r.datos)).toBe(201);
      expect((await env.destino(r.datos.viaje.id as string, { destino: LEJOS })).estado).toBe(422);
    });
  },
);

describe(
  'los topes de destino y de paradas se cuentan por separado (C-CAMBIAR-DESTINO)',
  { timeout: 60_000 },
  () => {
    it('cambiar el destino no gasta los cambios de paradas', async () => {
      const e = await ciudad();
      const id = await e.pedir((await e.cotizar()).id);
      for (let i = 0; i < CAMBIOS_DESTINO_MAXIMOS; i++)
        expect((await e.cambiar(id, i % 2 ? LEJOS : CERCA)).estado, `destino ${i + 1}`).toBe(200);
      for (let i = 0; i < CAMBIOS_PARADAS_MAXIMOS; i++) {
        const r = await e.m.llamar(
          'POST',
          `/datos/viajes/${id}/paradas`,
          { paradas: i % 2 ? [] : [PARADA], confirmar: true },
          e.cliente.token,
        );
        expect(r.estado, `paradas ${i + 1}: ${JSON.stringify(r.datos)}`).toBe(200);
      }
    });
  },
);

/** Alterna el destino de cada intento para que cada uno sea un cambio de verdad. */
const i2 = (n: number) => n % 2 === 1;

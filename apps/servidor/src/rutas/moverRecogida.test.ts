import { afterEach, describe, expect, it, vi } from 'vitest';
import { CAMBIOS_RECOGIDA_MAXIMOS, RADIO_MOVER_RECOGIDA_M } from '@tumbite/compartido';
import { MENSAJES_EN } from '../mensajesEn';
import { mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';
import { RECOGIDA_FIJA, RECOGIDA_FUERA_DEL_CIRCULO, RECOGIDA_YA_MOVIDA } from './recogidaViaje';

/**
 * C-MOVER-RECOGIDA (9 dic 2026, orden de Gerencia tras el viaje 061ba10d de la UNEG, Ciudad Guayana)
 * — todos los países, Moto y Carro. El pasajero pidió con el pin a unos 450 m de donde estaba y solo
 * pudo corregirlo por el chat; el conductor siguió el pin viejo. Como «Edit pickup» de Uber: una vez,
 * dentro del círculo, antes de «Llegué», sin cambio de precio, y el conductor lo ve y navega al nuevo.
 */
const ZONA = 'US-FL-MIAMI';
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Main gate' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' };
/** A unos 450 m al norte (el caso de la UNEG). */
const OTRO_LADO = { lat: 25.76575, lng: -80.1918, direccion: 'Puerta del otro lado' };
/** A unos 700 m: fuera del círculo. */
const LEJOS = { lat: 25.768, lng: -80.1918, direccion: 'Demasiado lejos' };
/** El servidor responde en el idioma de la persona (en las pruebas, inglés). */
const dicho = (es: string) => [es, MENSAJES_EN.get(es)];
const TARIFA = { base: 300, porKm: 120, porMinuto: 25, minimo: 800, porMinutoEspera: 50 };

async function ciudad(
  conConductor = false,
  servicio: 'carro' | 'envios' = 'carro',
  env: Record<string, string> = {},
) {
  const m = mundo(env, { host: 'staging.tumbite.com' });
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
  // El conductor conectado ANTES de pedir, para que le llegue la oferta.
  const c = conConductor ? await conductorDeMoto(m, ORIGEN, ZONA, servicio) : null;
  const cot = (
    await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio, origen: ORIGEN, destino: DESTINO },
      cliente.token,
    )
  ).datos.cotizacion as { id: string; total: number };
  const r = await m.llamar(
    'POST',
    '/datos/viajes',
    { cotizacionId: cot.id, metodoPago: 'efectivo' },
    cliente.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  const id = r.datos.viaje.id as string;
  const mover = (recogida: object) =>
    m.llamar('POST', `/datos/viajes/${id}/recogida`, { recogida }, cliente.token);
  const fila = () =>
    m.DB.prepare(
      `SELECT v.origen_lat, v.origen_lng, v.origen_direccion, q.origen_lat AS cot_lat, q.total
         FROM viajes v JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id WHERE v.operacion_id = ?`,
    )
      .bind(id)
      .first<{
        origen_lat: number;
        origen_lng: number;
        origen_direccion: string;
        cot_lat: number;
        total: number;
      }>();
  return { m, cliente, cot, id, mover, fila, c };
}

afterEach(() => vi.unstubAllGlobals());

describe('Mover el punto de recogida (C-MOVER-RECOGIDA)', { timeout: 30_000 }, () => {
  it('es como Uber: una vez, dentro de un círculo de unos 500 m', () => {
    expect(RADIO_MOVER_RECOGIDA_M).toBe(500);
    expect(CAMBIOS_RECOGIDA_MAXIMOS).toBe(1);
  });

  it('el caso de la UNEG: el pasajero mueve el pin 450 m, el conductor lo ve y «Llegué» se mide contra el punto nuevo', async () => {
    const e = await ciudad(true);
    const c = e.c!;
    expect(await c.paso(e.id, 'aceptar')).toBe(200);

    // El pasajero todavía puede moverlo (la app muestra el botón con su círculo).
    const antes = await e.m.llamar('GET', '/datos/viajes/actual', undefined, e.cliente.token);
    expect(antes.datos.viaje.recogida).toMatchObject({
      movible: true,
      radioM: 500,
      centro: { lat: ORIGEN.lat, lng: ORIGEN.lng },
    });

    const r = await e.mover(OTRO_LADO);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.movida).toBe(true);
    // Cambia el punto del viaje; la cotización guarda el original; el precio no cambia.
    expect(await e.fila()).toMatchObject({
      origen_lat: OTRO_LADO.lat,
      origen_lng: OTRO_LADO.lng,
      origen_direccion: OTRO_LADO.direccion,
      cot_lat: ORIGEN.lat,
      total: e.cot.total,
    });
    const cambio = await e.m.DB.prepare(
      "SELECT actor, total_antes, total_despues, destino_json FROM cambios_viaje WHERE operacion_id = ? AND tipo = 'recogida'",
    )
      .bind(e.id)
      .first<{ actor: string; total_antes: number; total_despues: number; destino_json: string }>();
    expect(cambio).toMatchObject({
      actor: 'cliente',
      total_antes: e.cot.total,
      total_despues: e.cot.total,
    });
    expect(JSON.parse(cambio!.destino_json)).toMatchObject({
      antes: { direccion: ORIGEN.direccion },
      despues: { direccion: OTRO_LADO.direccion },
    });

    // El conductor: la franja del aviso y el punto nuevo para su mapa y su navegación.
    const suyo = await e.m.llamar('GET', '/datos/conductor/operaciones/actual', undefined, c.token);
    expect(suyo.estado).toBe(200);
    const op = JSON.stringify(suyo.datos);
    expect(op).toContain(OTRO_LADO.direccion);
    expect(op).toContain('"recogida_cambiada"');

    // Ya no se puede mover otra vez (una sola vez, como Uber).
    const otra = await e.mover({ ...OTRO_LADO, lat: OTRO_LADO.lat - 0.001 });
    expect(otra.estado).toBe(409);
    expect(otra.datos.error).toBeOneOf(dicho(RECOGIDA_YA_MOVIDA));
    const despues = await e.m.llamar('GET', '/datos/viajes/actual', undefined, e.cliente.token);
    expect(despues.datos.viaje.recogida.movible).toBe(false);

    // «Llegué» desde el pin VIEJO se acepta (C-LLEGUE-LEJOS), pero la distancia se mide hasta el
    // punto NUEVO: queda marcado como lejos.
    await e.m.DB.prepare(
      "UPDATE repartidores SET lat = ?, lng = ?, ubicacion_en = datetime('now') WHERE usuario_id = ?",
    )
      .bind(ORIGEN.lat, ORIGEN.lng, c.id)
      .run();
    const viejo = await e.m.crudo(`/datos/conductor/operaciones/${e.id}/llegue`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${c.token}`,
        'content-type': 'application/json',
        'idempotency-key': `llegue-viejo-${e.id}`,
      },
      body: '{}',
    });
    expect(viejo.status).toBe(200);
    const llegada = await e.m.DB.prepare(
      'SELECT lejos, distancia_m FROM llegadas_viaje WHERE operacion_id = ?',
    )
      .bind(e.id)
      .first<{ lejos: number; distancia_m: number }>();
    expect(llegada?.lejos).toBe(1);
    expect(llegada?.distancia_m).toBeGreaterThan(400);

    // Con «Llegué», el pin queda fijo.
    const fija = await e.mover(ORIGEN);
    expect(fija.estado).toBe(409);
    expect(fija.datos.error).toBeOneOf(dicho(RECOGIDA_FIJA));
  });

  it('fuera del círculo no se mueve y dice qué hacer', async () => {
    const e = await ciudad();
    const r = await e.mover(LEJOS);
    expect(r.estado).toBe(409);
    expect(r.datos.error).toBeOneOf(dicho(RECOGIDA_FUERA_DEL_CIRCULO));
    expect(await e.fila()).toMatchObject({ origen_lat: ORIGEN.lat, origen_lng: ORIGEN.lng });
    expect(
      await e.m.DB.prepare(
        "SELECT COUNT(*) AS n FROM cambios_viaje WHERE tipo = 'recogida'",
      ).first(),
    ).toEqual({ n: 0 });
  });

  it('buscando conductor también se puede, y el mismo punto otra vez no gasta el cambio', async () => {
    const e = await ciudad();
    const igual = await e.mover(ORIGEN);
    expect(igual.estado).toBe(200);
    expect(igual.datos.movida).toBe(false);
    const r = await e.mover(OTRO_LADO);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.movida).toBe(true);
  });

  it('nadie más mueve la recogida de un viaje ajeno', async () => {
    const e = await ciudad();
    const otro = await e.m.cuenta('cliente', 'Otra Persona');
    const r = await e.m.llamar(
      'POST',
      `/datos/viajes/${e.id}/recogida`,
      { recogida: OTRO_LADO },
      otro.token,
    );
    expect(r.estado).toBe(404);
    expect(await e.fila()).toMatchObject({ origen_lat: ORIGEN.lat });
  });

  it('«Llamar» del viaje: número oculto donde está encendido, y cada llamada queda en el viaje', async () => {
    const llamadas: string[] = [];
    vi.stubGlobal('fetch', async (url: string | URL | Request) => {
      llamadas.push(String(url instanceof Request ? url.url : url));
      return Response.json({ sid: 'CA_prueba' });
    });
    const e = await ciudad(true, 'carro', {
      TWILIO_ACCOUNT_SID: 'AC_prueba',
      TWILIO_AUTH_TOKEN: 'token_prueba_largo',
      TWILIO_FROM: '+18665550100',
    });
    const c = e.c!;
    expect(await c.paso(e.id, 'aceptar')).toBe(200);
    await e.m.DB.prepare("UPDATE usuarios SET telefono = '3055550101' WHERE id = ?")
      .bind(e.cliente.id)
      .run();
    await e.m.DB.prepare("UPDATE usuarios SET telefono = '3055550102' WHERE id = ?")
      .bind(c.id)
      .run();
    const v = await e.m.llamar('GET', '/datos/viajes/actual', undefined, e.cliente.token);
    expect(v.datos.viaje.llamadaOculta).toBe(true);
    const r = await e.m.llamar('POST', `/datos/viajes/${e.id}/llamar`, {}, e.cliente.token);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(llamadas.some((u) => u.includes('/Calls'))).toBe(true);
    const otro = await e.m.cuenta('cliente', 'Otra Persona');
    expect((await e.m.llamar('POST', `/datos/viajes/${e.id}/llamar`, {}, otro.token)).estado).toBe(
      404,
    );
    const filas = await e.m.DB.prepare(
      'SELECT de_rol, estado, estado_viaje FROM llamadas_viaje WHERE operacion_id = ?',
    )
      .bind(e.id)
      .all();
    expect(filas.results).toEqual([
      { de_rol: 'cliente', estado: 'llamando', estado_viaje: 'asignado' },
    ]);
  });

  it('sin la voz encendida (otro país o sin proveedor) no hay «Llamar»: se usa el chat', async () => {
    const e = await ciudad(true);
    expect(await e.c!.paso(e.id, 'aceptar')).toBe(200);
    const v = await e.m.llamar('GET', '/datos/viajes/actual', undefined, e.cliente.token);
    expect(v.datos.viaje.llamadaOculta).toBe(false);
    const r = await e.m.llamar('POST', `/datos/viajes/${e.id}/llamar`, {}, e.cliente.token);
    expect(r.estado).toBe(409);
  });
});

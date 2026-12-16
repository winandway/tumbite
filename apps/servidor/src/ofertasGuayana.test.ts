import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import {
  SEGUNDOS_OFERTA_OPERACION,
  avisoOfertaOperacion,
  candidatosParaOperacion,
  repartirOperaciones,
} from './operaciones';
import { segundosOfertaOperacion } from './tiempoOferta';
import { revisarRecibosAvisos } from './recibosAvisos';

/**
 * C-OFERTAS-GUAYANA (15 dic 2026, emergencia en Ciudad Guayana) — todos los países, solo servidor.
 * Diez conductores en una sala se pidieron viajes de Carro y no les llegaban
 * (docs/investigaciones-rea/2026-12-15-desconexiones-conductor.md, sección Guayana):
 * 1. C-CANDIDATOS-JUNTOS: con el tiempo real viendo a alguien, el despacho dejaba fuera a los
 *    conectados con la app en el fondo (ubicación fresca en la base). Ahora se juntan las dos listas
 *    por cercanía y la oferta guarda de dónde salió el candidato (`fuente`).
 * 2. C-OFERTA-30-SEGUNDOS: la oferta de Moto y Carro dura 30 segundos (los 15 del 15 dic se
 *    revirtieron el 16 dic por orden de Richard); el tiempo vive en una sola pieza por servicio y
 *    país (tiempoOferta.ts).
 * 3. C-OFERTA-ENTREGA: cada oferta guarda si su aviso salió al celular (`aviso_estado`), su recibo
 *    de entrega de Expo (avisos_recibos) y cuándo la app la mostró (`vista_en`).
 */
afterEach(() => vi.unstubAllGlobals());

const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' };
const TR = {
  TIEMPO_REAL_URL: 'https://tiempo-real.ejemplo.com',
  AVISOS_LLAVE_ID: 'llave-prueba',
  AVISOS_SECRETO: 'secreto-de-prueba-con-largo-suficiente-123',
};

/** Expo y el tiempo real simulados: el tiempo real ve solo a quien diga `veTiempoReal`. */
function red(veTiempoReal: { c: string; km: number }[], expo: unknown[] = []) {
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('exp.host')) {
      expo.push(JSON.parse(String(init?.body)));
      const n = (JSON.parse(String(init?.body)) as unknown[]).length;
      return Response.json({
        data: Array.from({ length: n }, (_, i) => ({
          status: 'ok',
          id: `ticket-${i}-${u.length}`,
        })),
      });
    }
    if (u.includes('/candidatos')) return Response.json({ ok: true, candidatos: veTiempoReal });
    return new Response('{}', { status: 200 });
  });
}

async function escenario(servicio: 'carro' | 'moto' = 'carro') {
  const vistos: { c: string; km: number }[] = [];
  const expo: unknown[] = [];
  red(vistos, expo);
  const m = mundo(TR, { host: 'staging.tumbite.com' });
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
    `/datos/admin/servicios/${servicio}/zonas/US-FL-MIAMI`,
    { estado: 'disponible' },
    admin.token,
  );
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    {
      servicio,
      zona: 'US-FL-MIAMI',
      tarifa: { base: 300, porKm: 120, porMinuto: 25, minimo: 800 },
      motivo: 'Tarifa de prueba',
    },
    admin.token,
  );
  // A: con la app abierta, a 2 km (lo ve el tiempo real). B: app en el fondo, conectado y con
  // ubicación fresca en la base, en el mismo punto de recogida (el más cercano de verdad).
  const lejosAbierto = await conductorDeMoto(
    m,
    { lat: ORIGEN.lat + 0.018, lng: ORIGEN.lng },
    'US-FL-MIAMI',
    servicio,
  );
  const cercaFondo = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', servicio);
  vistos.push({ c: lejosAbierto.id, km: 2 });
  await m.DB.prepare(
    "INSERT INTO dispositivos (token, usuario_id, plataforma, activo, app) VALUES ('ExponentPushToken[fondo]', ?, 'android', 1, 'repartidor')",
  )
    .bind(cercaFondo.id)
    .run();
  const cot = (
    await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio, origen: ORIGEN, destino: DESTINO },
      cliente.token,
    )
  ).datos.cotizacion;
  const id = (
    await m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.id, metodoPago: 'efectivo' },
      cliente.token,
    )
  ).datos.viaje.id as string;
  const env = { DB: m.DB, ...m.extra, ...TR } as unknown as Env;
  /** Vuelve a repartir desde cero (sin ofertas), con el tiempo real encendido. */
  const repartirDeCero = async () => {
    await m.DB.prepare('DELETE FROM ofertas_operacion WHERE operacion_id = ?').bind(id).run();
    await m.DB.prepare('DELETE FROM avisos_recibos').run();
    await repartirOperaciones(env, m.DB);
  };
  const oferta = () =>
    m.DB.prepare(
      `SELECT conductor_id, fuente, aviso_estado, vista_en,
              CAST(ROUND((julianday(expira_en) - julianday(creada_en)) * 86400) AS INTEGER) AS dura
         FROM ofertas_operacion WHERE operacion_id = ? AND estado = 'ofrecida'`,
    )
      .bind(id)
      .first<{
        conductor_id: string;
        fuente: string | null;
        aviso_estado: string | null;
        vista_en: string | null;
        dura: number;
      }>();
  return { m, env, id, lejosAbierto, cercaFondo, repartirDeCero, oferta, expo };
}

describe('C-CANDIDATOS-JUNTOS · el despacho no deja fuera a quien tiene la app en el fondo', () => {
  it('junta los del tiempo real con los conectados de la base, por cercanía, y dice de dónde sale cada uno', async () => {
    const { m, env, id, lejosAbierto, cercaFondo } = await escenario();
    // Sin ofertas abiertas (al crearse, el viaje ya se le ofreció a uno): los dos están libres.
    await m.DB.prepare('DELETE FROM ofertas_operacion WHERE operacion_id = ?').bind(id).run();
    const r = await candidatosParaOperacion(env, m.DB, {
      id,
      servicioId: 'carro',
      zonaId: 'US-FL-MIAMI',
      lat: ORIGEN.lat,
      lng: ORIGEN.lng,
    });
    expect(r.candidatos.map((c) => [c.conductorId, c.fuente])).toEqual([
      [cercaFondo.id, 'base'],
      [lejosAbierto.id, 'tiempo_real'],
    ]);
  });

  it('la oferta va al más cercano aunque tenga la app en el fondo, y guarda su fuente', async () => {
    const { repartirDeCero, oferta, cercaFondo } = await escenario();
    await repartirDeCero();
    const o = await oferta();
    expect(o?.conductor_id).toBe(cercaFondo.id);
    expect(o?.fuente).toBe('base');
  });
});

describe('C-OFERTA-30-SEGUNDOS · Moto y Carro duran 30 s (16 dic 2026, orden de Richard)', () => {
  // En producción, de 190 ofertas aceptadas en 14 días con 30 s, solo el 68 % se aceptó dentro de
  // los 15 s (promedio 13,2 s; 31 tardaron más de 20 s): con 15 s se perdía una de cada tres.
  it('moto y carro duran 30 s; el tiempo sale de una sola pieza por servicio (y país)', () => {
    expect(segundosOfertaOperacion('moto', 'VE')).toBe(30);
    expect(segundosOfertaOperacion('carro', 'US')).toBe(30);
    expect(segundosOfertaOperacion('carro', null)).toBe(30);
    expect(segundosOfertaOperacion('moto', 'VE')).toBe(SEGUNDOS_OFERTA_OPERACION);
    expect(segundosOfertaOperacion('envios', 'VE')).toBe(SEGUNDOS_OFERTA_OPERACION);
    expect(segundosOfertaOperacion('carga', 'US')).toBe(SEGUNDOS_OFERTA_OPERACION);
    expect(segundosOfertaOperacion('desconocido', 'US')).toBe(SEGUNDOS_OFERTA_OPERACION);
  });

  it('la oferta de Carro dura 30 s y su aviso lo dice y caduca a los 30 s', async () => {
    const { repartirDeCero, oferta } = await escenario();
    await repartirDeCero();
    expect((await oferta())?.dura).toBe(30);
    const aviso = avisoOfertaOperacion('es', 'carro', 1000, 'USD', 1.2, 'op-1', 30);
    expect(aviso.cuerpo).toContain('Tienes 30 segundos');
    expect(aviso.vigenciaSegundos).toBe(30);
    expect(avisoOfertaOperacion('en', 'carro', 1000, 'USD', 1.2, 'op-1', 30).cuerpo).toContain(
      'You have 30 seconds',
    );
  });

  it('la de Moto también dura 30 s', async () => {
    const { repartirDeCero, oferta } = await escenario('moto');
    await repartirDeCero();
    expect((await oferta())?.dura).toBe(30);
  });
});

describe('C-OFERTA-ENTREGA · enviada, entregada y vista', () => {
  it('guarda que salió al celular, su recibo de Expo y lo marca entregado cuando Expo lo confirma', async () => {
    const { m, env, id, repartirDeCero, oferta, cercaFondo } = await escenario();
    await repartirDeCero();
    expect((await oferta())?.aviso_estado).toBe('enviado');
    const recibo = await m.DB.prepare(
      'SELECT aviso_id, estado FROM avisos_recibos WHERE usuario_id = ?',
    )
      .bind(cercaFondo.id)
      .first<{ aviso_id: string; estado: string }>();
    expect(recibo).toEqual({ aviso_id: `oferta:${id}:${cercaFondo.id}:1`, estado: 'enviado' });
    // Pasados 15 minutos, el reloj pide el recibo (la pieza de siempre de los avisos masivos).
    await m.DB.prepare(
      "UPDATE avisos_recibos SET creado_en = datetime('now', '-20 minutes')",
    ).run();
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const ids = (JSON.parse(String(init?.body)) as { ids: string[] }).ids;
      return String(url).includes('getReceipts')
        ? Response.json({ data: Object.fromEntries(ids.map((t) => [t, { status: 'ok' }])) })
        : new Response('{}');
    });
    await revisarRecibosAvisos(env, m.DB);
    expect(
      (
        await m.DB.prepare('SELECT estado FROM avisos_recibos WHERE usuario_id = ?')
          .bind(cercaFondo.id)
          .first<{ estado: string }>()
      )?.estado,
    ).toBe('entregado');
  });

  it('sin teléfono registrado queda «sin_telefono» (no se puede avisar)', async () => {
    const { m, repartirDeCero, oferta, cercaFondo } = await escenario();
    await m.DB.prepare('DELETE FROM dispositivos WHERE usuario_id = ?').bind(cercaFondo.id).run();
    await repartirDeCero();
    expect((await oferta())?.aviso_estado).toBe('sin_telefono');
  });

  it('cuando la app la trae para mostrarla, queda «vista» una sola vez', async () => {
    const { m, repartirDeCero, oferta, cercaFondo } = await escenario();
    await repartirDeCero();
    expect((await oferta())?.vista_en).toBeNull();
    const r = await m.llamar(
      'GET',
      '/datos/conductor/operaciones/ofertas',
      undefined,
      cercaFondo.token,
    );
    expect(r.estado).toBe(200);
    const primera = (await oferta())?.vista_en;
    expect(primera).toBeTruthy();
    await m.DB.prepare(
      "UPDATE ofertas_operacion SET vista_en = '2026-01-01 00:00:00' WHERE conductor_id = ?",
    )
      .bind(cercaFondo.id)
      .run();
    await m.llamar('GET', '/datos/conductor/operaciones/ofertas', undefined, cercaFondo.token);
    expect((await oferta())?.vista_en).toBe('2026-01-01 00:00:00');
  });
});

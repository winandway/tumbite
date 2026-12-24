import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { despertarTelefonos, EXPO_POR_PEDIDO, usarTransporteAvisos } from './notificaciones';
import { despertarSinSenal, minutosDeDespertar } from './despertarSinSenal';
import { MINUTOS_CONECTADO_SIN_UBICACION, MINUTOS_GRACIA_SIN_SENAL } from './conectadosReales';
import { TAREAS_RELOJ } from './rutas/operacion';

/**
 * C-DESPERTAR-SIN-SENAL (15 dic 2026, orden de Richard por Gerencia) — todos los países · servidor y
 * Driver Android. A los 5 minutos sin ubicación de un conductor en línea, un aviso SILENCIOSO de datos
 * (sin título ni texto, prioridad alta) despierta a Driver para que vuelva a levantar el rastreo; se
 * repite cada 15 minutos hasta las dos horas. No escribe nada en la base.
 * Rojo comprobado: sin la tarea del reloj (o con título en el aviso) fallan.
 */
type Lote = { to: string; title?: string; body?: string; data: Record<string, string> }[];

function expoFalso() {
  const lotes: Lote[] = [];
  usarTransporteAvisos(async (_url, init) => {
    const lote = JSON.parse(String(init.body)) as Lote;
    lotes.push(lote);
    return new Response(
      JSON.stringify({ data: lote.map((_m, i) => ({ status: 'ok', id: `t-${i}` })) }),
      { status: 200 },
    );
  });
  return lotes;
}

type M = ReturnType<typeof mundo>;

async function conductor(
  m: M,
  o: { minutos: number; conectado?: boolean; plataforma?: string; app?: string | null },
) {
  const c = await m.cuenta('repartidor');
  const segundos = Math.round(o.minutos * 60);
  await m.DB.batch([
    m.DB.prepare(
      `INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en)
       VALUES (?, ?, 10.2, -68.0, datetime('now', '-${segundos} seconds'))
       ON CONFLICT(usuario_id) DO UPDATE SET conectado = excluded.conectado, ubicacion_en = excluded.ubicacion_en`,
    ).bind(c.id, o.conectado === false ? 0 : 1),
    m.DB.prepare(
      'INSERT INTO dispositivos (token, usuario_id, plataforma, app) VALUES (?, ?, ?, ?)',
    ).bind(
      `ExponentPushToken[${c.id.slice(0, 8)}]`,
      c.id,
      o.plataforma ?? 'android',
      o.app === undefined ? 'repartidor' : o.app,
    ),
  ]);
  return `ExponentPushToken[${c.id.slice(0, 8)}]`;
}

const env = (m: M) => ({ DB: m.DB }) as never;

describe('C-DESPERTAR-SIN-SENAL: el servidor despierta a Driver sin escribir nada', () => {
  afterEach(() => usarTransporteAvisos(null));

  it('a los 5 minutos sin ubicación de un conductor en línea, aviso silencioso de datos', async () => {
    const m = mundo();
    const lotes = expoFalso();
    const t = await conductor(m, { minutos: 5.5 });
    const r = await despertarSinSenal(env(m), m.DB, true);
    expect(r).toEqual({ telefonos: 1, enviados: 1 });
    const msj = lotes.flat().find((x) => x.to === t) as Record<string, unknown>;
    expect(msj).toMatchObject({
      data: { tipo: 'rearmar_ubicacion' },
      priority: 'high',
      _contentAvailable: true,
    });
    // Silencioso: sin título ni texto (si no, Android lo mostraría como un aviso normal).
    expect(msj.title).toBeUndefined();
    expect(msj.body).toBeUndefined();
    expect(msj.sound).toBeUndefined();
  });

  it('se repite en las ventanas de 15 minutos y nunca fuera de ellas', async () => {
    const m = mundo();
    const lotes = expoFalso();
    const si = [await conductor(m, { minutos: 20.5 }), await conductor(m, { minutos: 110.5 })];
    const no = [
      await conductor(m, { minutos: 2 }),
      await conductor(m, { minutos: 7 }),
      await conductor(m, { minutos: 30 }),
      await conductor(m, { minutos: 130 }),
    ];
    await despertarSinSenal(env(m), m.DB, true);
    const a = lotes.flat().map((x) => x.to);
    for (const t of si) expect(a).toContain(t);
    for (const t of no) expect(a).not.toContain(t);
    expect(minutosDeDespertar()[0]).toBe(MINUTOS_CONECTADO_SIN_UBICACION);
    expect(Math.max(...minutosDeDespertar())).toBeLessThan(MINUTOS_GRACIA_SIN_SENAL);
  });

  it('ni a desconectados, ni a iPhone, ni a los teléfonos de otra app', async () => {
    const m = mundo();
    const lotes = expoFalso();
    await conductor(m, { minutos: 5.5, conectado: false });
    await conductor(m, { minutos: 5.5, plataforma: 'ios' });
    await conductor(m, { minutos: 5.5, app: 'cliente' });
    expect(await despertarSinSenal(env(m), m.DB, true)).toEqual({ telefonos: 0, enviados: 0 });
    expect(lotes).toHaveLength(0);
  });

  it('no escribe en la base (presupuesto de escrituras)', async () => {
    const m = mundo();
    expoFalso();
    await conductor(m, { minutos: 5.5 });
    const antes = await m.DB.prepare('SELECT total_changes() AS n').first<{ n: number }>();
    await despertarSinSenal(env(m), m.DB, true);
    const despues = await m.DB.prepare('SELECT total_changes() AS n').first<{ n: number }>();
    expect(despues?.n).toBe(antes?.n);
  });

  it('Expo recibe tandas de 100 como mucho (su tope por pedido)', async () => {
    const lotes = expoFalso();
    const tokens = Array.from({ length: 250 }, (_v, i) => `ExponentPushToken[t${i}]`);
    const enviados = await despertarTelefonos(
      {} as never,
      tokens,
      { tipo: 'rearmar_ubicacion' },
      300,
    );
    expect(EXPO_POR_PEDIDO).toBe(100);
    expect(lotes.map((l) => l.length)).toEqual([100, 100, 50]);
    expect(enviados).toBe(250);
  });

  it('corre en el reloj de cada minuto, sin escrituras esperadas', () => {
    const t = TAREAS_RELOJ.find((x) => x.nombre === 'despertar_sin_senal');
    expect(t).toBeDefined();
    expect(t?.escriturasEsperadas).toBe(0);
  });

  it('Driver despierta con ese aviso y la app abierta no lo muestra ni lo hace sonar', () => {
    const raiz = join(__dirname, '../../..');
    const fondo = readFileSync(join(raiz, 'apps/repartidor/src/ubicacionFondo.ts'), 'utf8');
    expect(fondo).toMatch(/TaskManager\.defineTask\(TAREA_DESPERTAR/);
    expect(fondo).toMatch(/Notifications\.registerTaskAsync\(TAREA_DESPERTAR\)/);
    expect(fondo).toMatch(/if \(esAvisoDespertar\(data\)\) await rearmarDesdeFondo\(\)/);
  });
});

describe('C-RASTREO-NO-SE-APAGA: el teléfono guarda su marca y modelo', () => {
  it('el registro de avisos guarda fabricante y modelo, y no reescribe si no cambian', async () => {
    const m = mundo();
    const rep = await m.cuenta('repartidor');
    const token = 'ExponentPushToken[marca-1]';
    const r = await m.llamar(
      'POST',
      '/datos/cuentas/dispositivo',
      { token, plataforma: 'android', fabricante: 'Xiaomi', modelo: 'Redmi Note 12' },
      rep.token,
    );
    expect(r.estado).toBe(200);
    const fila = await m.DB.prepare('SELECT fabricante, modelo FROM dispositivos WHERE token = ?')
      .bind(token)
      .first<{ fabricante: string; modelo: string }>();
    expect(fila).toEqual({ fabricante: 'Xiaomi', modelo: 'Redmi Note 12' });
    // Una app vieja que no manda la marca no la borra.
    await m.llamar(
      'POST',
      '/datos/cuentas/dispositivo',
      { token, plataforma: 'android' },
      rep.token,
    );
    expect(
      await m.DB.prepare('SELECT fabricante FROM dispositivos WHERE token = ?').bind(token).first(),
    ).toEqual({ fabricante: 'Xiaomi' });
  });

  it('la app manda la marca y el modelo al registrar el teléfono', () => {
    const avisos = readFileSync(join(__dirname, '../../../packages/movil/src/avisos.ts'), 'utf8');
    expect(avisos).toMatch(/fabricante: Device\.manufacturer/);
    expect(avisos).toMatch(/modelo: Device\.modelName/);
  });
});

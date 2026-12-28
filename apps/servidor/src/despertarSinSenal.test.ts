import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TOPE_DESPERTAR_POR_MINUTO } from './despertarConTope';
import { mundo } from './pruebas/ayuda';
import { despertarTelefonos, EXPO_POR_PEDIDO, usarTransporteAvisos } from './notificaciones';
import {
  type AjusteDespertar,
  CLAVE_DESPERTAR_RASTREO,
  despertarDeValor,
  despertarSinSenal,
  minutosDeDespertar,
  valorDespertar,
} from './despertarSinSenal';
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
  o: {
    minutos: number;
    conectado?: boolean;
    plataforma?: string;
    app?: string | null;
    version?: string | null;
    zona?: string;
  },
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
      'UPDATE repartidores SET zona_id = COALESCE(?, zona_id) WHERE usuario_id = ?',
    ).bind(o.zona ?? null, c.id),
    m.DB.prepare(
      'INSERT INTO dispositivos (token, usuario_id, plataforma, app, version) VALUES (?, ?, ?, ?, ?)',
    ).bind(
      `ExponentPushToken[${c.id.slice(0, 8)}]`,
      c.id,
      o.plataforma ?? 'android',
      o.app === undefined ? 'repartidor' : o.app,
      o.version === undefined ? '0.1.200' : o.version,
    ),
  ]);
  return `ExponentPushToken[${c.id.slice(0, 8)}]`;
}

const encender = (m: M, ajuste: AjusteDespertar = { modo: 'todos' }) =>
  m.DB.prepare('INSERT OR REPLACE INTO config (clave, valor) VALUES (?, ?)')
    .bind(CLAVE_DESPERTAR_RASTREO, valorDespertar(ajuste))
    .run();

const env = (m: M) => ({ DB: m.DB }) as never;

describe('C-DESPERTAR-SIN-SENAL: el servidor despierta a Driver sin escribir nada', () => {
  afterEach(() => usarTransporteAvisos(null));

  it('a los 5 minutos sin ubicación de un conductor en línea, aviso silencioso de datos', async () => {
    const m = mundo();
    await encender(m);
    const lotes = expoFalso();
    const t = await conductor(m, { minutos: 5.5 });
    const r = await despertarSinSenal(env(m), m.DB);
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
    await encender(m);
    const lotes = expoFalso();
    const si = [await conductor(m, { minutos: 20.5 }), await conductor(m, { minutos: 110.5 })];
    const no = [
      await conductor(m, { minutos: 2 }),
      await conductor(m, { minutos: 7 }),
      await conductor(m, { minutos: 30 }),
      await conductor(m, { minutos: 130 }),
    ];
    await despertarSinSenal(env(m), m.DB);
    const a = lotes.flat().map((x) => x.to);
    for (const t of si) expect(a).toContain(t);
    for (const t of no) expect(a).not.toContain(t);
    expect(minutosDeDespertar()[0]).toBe(MINUTOS_CONECTADO_SIN_UBICACION);
    expect(Math.max(...minutosDeDespertar())).toBeLessThan(MINUTOS_GRACIA_SIN_SENAL);
  });

  it('ni a desconectados, ni a iPhone, ni a los teléfonos de otra app', async () => {
    const m = mundo();
    await encender(m);
    const lotes = expoFalso();
    await conductor(m, { minutos: 5.5, conectado: false });
    await conductor(m, { minutos: 5.5, plataforma: 'ios' });
    await conductor(m, { minutos: 5.5, app: 'cliente' });
    expect(await despertarSinSenal(env(m), m.DB)).toEqual({ telefonos: 0, enviados: 0 });
    expect(lotes).toHaveLength(0);
  });

  it('no escribe en la base (presupuesto de escrituras)', async () => {
    const m = mundo();
    await encender(m);
    expoFalso();
    await conductor(m, { minutos: 5.5 });
    const antes = await m.DB.prepare('SELECT total_changes() AS n').first<{ n: number }>();
    await despertarSinSenal(env(m), m.DB);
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

describe('C-DESPERTAR-NO-APAGA: solo a versiones que no detienen el servicio, con interruptor', () => {
  afterEach(() => usarTransporteAvisos(null));
  const NADIE = { telefonos: 0, enviados: 0 };

  it('una versión vieja no lo recibe; las versiones se comparan por números, no como texto', async () => {
    const m = mundo();
    await encender(m);
    const lotes = expoFalso();
    const si: string[] = [];
    for (const version of ['0.1.200', '0.1.201', '0.1.1000', '0.2.0', '1.0.0'])
      si.push(await conductor(m, { minutos: 5.5, version }));
    // Como texto, «0.1.99» y «0.1.21» son mayores que «0.1.200»: no pueden recibirlo.
    for (const version of ['0.1.199', '0.1.192', '0.1.99', '0.1.21', '0.0.999'])
      await conductor(m, { minutos: 5.5, version });
    expect(await despertarSinSenal(env(m), m.DB)).toEqual({ telefonos: 5, enviados: 5 });
    expect(new Set(lotes.flat().map((x) => x.to))).toEqual(new Set(si));
  });

  it('sin versión, con una que no se entiende o sin app, no se manda', async () => {
    const m = mundo();
    await encender(m);
    const lotes = expoFalso();
    await conductor(m, { minutos: 5.5, version: null });
    await conductor(m, { minutos: 5.5, version: '' });
    await conductor(m, { minutos: 5.5, version: 'desconocida' });
    await conductor(m, { minutos: 5.5, app: null });
    await conductor(m, { minutos: 5.5, app: '' });
    expect(await despertarSinSenal(env(m), m.DB)).toEqual(NADIE);
    expect(lotes).toHaveLength(0);
  });

  it('nace apagado; se enciende por ciudades, para todos y se apaga desde el equipo, con auditoría', async () => {
    const m = mundo();
    const lotes = expoFalso();
    const ruta = '/datos/admin/despertar-rastreo';
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const ajeno = await m.cuenta('repartidor');
    const [una, otra] = ['zona-una', 'zona-otra'] as const;
    for (const id of [una, otra])
      await m.DB.prepare(
        "INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES (?, ?, 'VE', 'USD', 'America/Caracas', 9, -70, 20, 1)",
      )
        .bind(id, id)
        .run();
    const deUna = await conductor(m, { minutos: 5.5, zona: una });
    await conductor(m, { minutos: 5.5, zona: otra });
    const poner = (cuerpo: unknown, token = admin.token) => m.llamar('PUT', ruta, cuerpo, token);

    expect((await m.llamar('GET', ruta, undefined, admin.token)).datos).toEqual({
      modo: 'apagado',
      version: '0.1.200',
    });
    expect(await despertarSinSenal(env(m), m.DB)).toEqual(NADIE);
    expect((await poner({ modo: 'todos' }, ajeno.token)).estado).toBe(403);
    for (const malo of [
      { modo: 'si' },
      { encendido: true },
      { modo: 'zonas' },
      { modo: 'zonas', zonas: [] },
      { modo: 'zonas', zonas: [una, 'zona-que-no-existe'] },
    ])
      expect((await poner(malo)).estado, JSON.stringify(malo)).toBe(400);
    expect(await despertarSinSenal(env(m), m.DB)).toEqual(NADIE);

    expect((await poner({ modo: 'zonas', zonas: [una] })).estado).toBe(200);
    expect(await despertarSinSenal(env(m), m.DB)).toEqual({ telefonos: 1, enviados: 1 });
    expect(lotes.flat().map((x) => x.to)).toEqual([deUna]);
    expect((await poner({ modo: 'todos' })).estado).toBe(200);
    expect(await despertarSinSenal(env(m), m.DB)).toEqual({ telefonos: 2, enviados: 2 });
    expect((await poner({ modo: 'apagado' })).estado).toBe(200);
    expect(await despertarSinSenal(env(m), m.DB)).toEqual(NADIE);
    expect(lotes).toHaveLength(2);
    const { results } = await m.DB.prepare(
      "SELECT despues_json FROM auditoria_admin WHERE accion = 'despertar_rastreo.cambiar' ORDER BY id",
    ).all<{ despues_json: string }>();
    expect(results.map((r) => JSON.parse(r.despues_json))).toEqual([
      { modo: 'zonas', zonas: [una] },
      { modo: 'todos' },
      { modo: 'apagado' },
    ]);
  });

  it('un valor que no se entiende cuenta como apagado', () => {
    const queja = vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const v of [
      null,
      '',
      'si',
      'todos',
      '{',
      '{}',
      '{"modo":"zonas"}',
      '{"modo":"zonas","zonas":[]}',
      '{"modo":"TODOS"}',
      '1',
    ])
      expect(despertarDeValor(v), String(v)).toEqual({ modo: 'apagado' });
    expect(despertarDeValor(valorDespertar({ modo: 'todos' }))).toEqual({ modo: 'todos' });
    queja.mockRestore();
  });

  it('quien se desconectó a mano no lo recibe, aunque su última ubicación caiga en la ventana', async () => {
    const m = mundo();
    await encender(m);
    const lotes = expoFalso();
    for (const minutos of [5.5, 20.5, 35.5]) await conductor(m, { minutos, conectado: false });
    expect(await despertarSinSenal(env(m), m.DB)).toEqual(NADIE);
    expect(lotes).toHaveLength(0);
  });

  it('minuto a minuto: el primero a los 5, después cada 15, ni antes ni repetido', async () => {
    const m = mundo();
    await encender(m);
    expoFalso();
    await conductor(m, { minutos: 1 });
    const tocaron: number[] = [];
    for (let min = 0; min < 130; min++) {
      await m.DB.prepare(
        `UPDATE repartidores SET ubicacion_en = datetime('now', '-${min * 60 + 30} seconds') WHERE conectado = 1`,
      ).run();
      if ((await despertarSinSenal(env(m), m.DB)).telefonos) tocaron.push(min);
    }
    expect(tocaron).toEqual([5, 20, 35, 50, 65, 80, 95, 110]);
  });

  it('si el interruptor no se puede leer, apagado', async () => {
    const queja = vi.spyOn(console, 'error').mockImplementation(() => {});
    const db = {
      prepare: () => {
        throw new Error('base caída');
      },
    } as unknown as D1Database;
    expect(await despertarSinSenal({} as never, db)).toEqual(NADIE);
    expect(queja).toHaveBeenCalledOnce();
    queja.mockRestore();
  });

  it('C-BASE-CARGA: nunca más de 30 teléfonos por vuelta, primero los recién callados', async () => {
    const m = mundo();
    await encender(m);
    const lotes = expoFalso();
    const queja = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const viejo = await conductor(m, { minutos: 110.5 });
    // Las versiones viejas no gastan el tope.
    for (let i = 0; i < 3; i++) await conductor(m, { minutos: 5.2, version: '0.1.192' });
    for (let i = 0; i < 30; i++) await conductor(m, { minutos: 5.5 });
    expect(TOPE_DESPERTAR_POR_MINUTO).toBe(30);
    expect(await despertarSinSenal(env(m), m.DB)).toEqual({ telefonos: 30, enviados: 30 });
    expect(lotes.flat().map((x) => x.to)).not.toContain(viejo);
    queja.mockRestore();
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

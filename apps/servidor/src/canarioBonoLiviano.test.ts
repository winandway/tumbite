import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-RELOJ-LIVIANO (15 dic 2026, base saturada) — todos los países. El canario del bono armaba la
 * barra (unas 2.800 filas en producción) de los 60 candidatos cada hora: unas 166.000 filas y 37
 * segundos por vuelta. Ahora mira como mucho 10 barras por hora, en turnos que cubren a todos, y
 * quien ya tiene su alerta del día no gasta su barra.
 */
/** Los conductores cuyo «listo» se miró (antes, una barra entera por cada uno). */
const barras: string[] = [];
/** Barras enteras armadas: el canario ya no arma ninguna (C-CANARIO-BONO-SIN-BARRA). */
const barrasEnteras: string[] = [];
/** Lecturas de «listo»: una sola por hora, para todos los del turno. */
let lecturas = 0;
let listos = new Set<string>();
vi.mock('./activacion', () => ({
  barraActivacion: vi.fn(async (_db: unknown, id: string) => {
    barrasEnteras.push(id);
    barras.push(id);
    return { listo: listos.has(id), listoSinSaldo: false };
  }),
  listosParaTrabajar: vi.fn(async (_db: unknown, ids: string[]) => {
    lecturas++;
    barras.push(...ids);
    return new Map(ids.map((id) => [id, { listo: listos.has(id), listoSinSaldo: false }]));
  }),
}));
vi.mock('./saldoConductores', async (original) => ({
  ...(await original<typeof import('./saldoConductores')>()),
  bonosDeVarios: vi.fn(
    async (_db: unknown, ids: string[]) =>
      new Map(ids.map((id) => [id, { estado: 'pendiente', motivo: 'falta_listo' }])),
  ),
}));
const alertas: string[] = [];
vi.mock('./regalosDivoox', async (original) => ({
  ...(await original<typeof import('./regalosDivoox')>()),
  alerta: vi.fn(async (_db: unknown, a: { conductorId?: string }) => {
    alertas.push(a.conductorId ?? '');
  }),
}));

const { canarioBonoPendiente, MAX_BARRAS_CANARIO_BONO } = await import('./canarioRegalos');

/** Una base de mentira: los candidatos y las alertas del día. */
function base(candidatos: string[], avisadosHoy: string[] = []) {
  const prep = (sql: string) => {
    const s = {
      bind: () => s,
      all: async () => ({
        results: sql.includes('FROM kyc')
          ? // Como la base de verdad: en orden por id y solo hasta el LIMIT de la consulta.
            [...candidatos]
              .sort()
              .slice(0, Number(/LIMIT (\d+)/.exec(sql)?.[1] ?? candidatos.length))
              .map((id) => ({ id, nombre: id }))
          : sql.includes('FROM alertas_regalo')
            ? avisadosHoy.map((conductor_id) => ({ conductor_id }))
            : [],
      }),
      first: async () => null,
      run: async () => ({ meta: {} }),
    };
    return s;
  };
  return { prepare: prep } as unknown as D1Database;
}

const ids = (n: number) => Array.from({ length: n }, (_, i) => `c-${String(i).padStart(3, '0')}`);
const hora = (h: number) => new Date(Date.UTC(2026, 11, 15, h, 40));

beforeEach(() => {
  barras.length = 0;
  barrasEnteras.length = 0;
  lecturas = 0;
  alertas.length = 0;
  listos = new Set();
});

describe('C-RELOJ-LIVIANO · el canario del bono no arma 60 barras por hora', () => {
  it('con 60 candidatos mira como mucho 10 barras por hora y en 6 horas los cubre a todos', async () => {
    const todos = ids(60);
    const vistos = new Set<string>();
    for (let h = 0; h < 6; h++) {
      barras.length = 0;
      await canarioBonoPendiente(base(todos), undefined, hora(h));
      expect(barras.length).toBeLessThanOrEqual(MAX_BARRAS_CANARIO_BONO);
      for (const b of barras) vistos.add(b);
    }
    expect(vistos.size).toBe(60);
  });

  it('C-REGALO-LO-ENTREGA-EL-ROBOT: con más de 60 candidatos nadie queda fuera (bloques de 60 que rotan)', async () => {
    const todos = ids(130);
    const vistos = new Set<string>();
    for (let h = 0; h < 18; h++) {
      barras.length = 0;
      await canarioBonoPendiente(base(todos), undefined, hora(h));
      expect(barras.length).toBeLessThanOrEqual(MAX_BARRAS_CANARIO_BONO);
      for (const b of barras) vistos.add(b);
    }
    expect(vistos.size).toBe(130);
  });

  it('con pocos candidatos los mira a todos cada hora (y avisa del que está listo)', async () => {
    listos = new Set(['c-003']);
    expect(await canarioBonoPendiente(base(ids(7)), undefined, hora(5))).toEqual(['c-003']);
    expect(barras).toHaveLength(7);
    expect(alertas).toEqual(['c-003']);
  });

  it('quien ya tiene su alerta del día no gasta su barra', async () => {
    await canarioBonoPendiente(base(ids(5), ['c-001', 'c-002']), undefined, hora(1));
    expect(barras.sort()).toEqual(['c-000', 'c-003', 'c-004']);
  });
});

describe('C-CANARIO-BONO-SIN-BARRA · el canario no arma la barra entera de nadie', () => {
  it('mira «listo» de los 10 del turno en una sola lectura, sin armar ninguna barra (20.160 filas a las 21:40)', async () => {
    listos = new Set(['c-004']);
    expect(await canarioBonoPendiente(base(ids(10)), undefined, hora(2))).toEqual(['c-004']);
    expect(barrasEnteras).toEqual([]);
    expect(lecturas).toBe(1);
    expect(barras).toHaveLength(10);
    expect(alertas).toEqual(['c-004']);
  });
});

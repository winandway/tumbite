import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { sembrarVolumen } from './pruebas/lecturas';

/**
 * C-RELOJ-LIVIANO (15 dic 2026, base saturada) — todos los países. Las cuentas trabadas pedían la
 * regla única de «puede trabajar» (unas 300 filas por conductor en producción) para TODOS los
 * aprobados cada hora: unas 137.000 filas por vuelta. Ahora la piden solo para los que tienen algún
 * motivo (datos baratos, por índice), con el mismo resultado.
 */
const consultados: string[] = [];
vi.mock('./puedeTrabajar', async (original) => {
  const real = await original<typeof import('./puedeTrabajar')>();
  const todos = (ids: readonly string[]) =>
    new Map(ids.map((id) => [id, { servicios: ['moto'] } as never]));
  return {
    ...real,
    veredictosTrabajo: vi.fn(async (_db: D1Database, ids: readonly string[]) => {
      consultados.push(...ids);
      return todos(ids);
    }),
    quienesPuedenTrabajar: vi.fn(async (db: D1Database) => {
      const { results } = await db
        .prepare(
          "SELECT k.usuario_id AS id FROM kyc k JOIN usuarios u ON u.id = k.usuario_id WHERE k.estado = 'aprobado' AND u.rol = 'repartidor'",
        )
        .all<{ id: string }>();
      consultados.push(...results.map((r) => r.id));
      return JSON.stringify(results.map((r) => r.id));
    }),
  };
});
const { detectarTrabadas } = await import('./cuentasTrabadas');

afterEach(() => vi.unstubAllGlobals());

describe('C-RELOJ-LIVIANO · las cuentas trabadas piden la regla cara solo a quien tiene motivo', () => {
  it('con 1.000 conductores aprobados y 100 sin avisos, la regla se pide para esos 100', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
    const m = mundo({ RELOJ_SECRETO: 'x' }, { host: 'staging.tumbite.com' });
    await sembrarVolumen(m.DB);
    await m.llamar('GET', '/datos/version');
    await m.DB.prepare(
      "INSERT INTO kyc (usuario_id, estado, enviado_en) SELECT usuario_id, 'aprobado', datetime('now', '-3 days') FROM repartidores",
    ).run();
    // Todos se conectaron hace poco; nueve de cada diez tienen el celular registrado para avisos.
    await m.DB.prepare(
      `INSERT INTO dispositivos (token, usuario_id, app, activo)
         SELECT 'tk-' || usuario_id, usuario_id, 'repartidor', 1 FROM repartidores
          WHERE CAST(substr(usuario_id, 7) AS INTEGER) % 10 <> 0`,
    ).run();
    consultados.length = 0;
    const lista = await detectarTrabadas(m.DB);
    const sinAvisos = lista.filter((t) => t.motivo === 'sin_avisos');
    expect(sinAvisos).toHaveLength(100);
    expect(consultados.length).toBeLessThanOrEqual(100);
  });
});

describe('C-TRABADAS-POR-TANDAS · la regla cara se repasa por tandas para los ya listados', () => {
  it('con 100 ya listados, cada hora se repasa una sexta parte; uno nuevo se revisa siempre', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
    const m = mundo({ RELOJ_SECRETO: 'x' }, { host: 'staging.tumbite.com' });
    await sembrarVolumen(m.DB);
    await m.llamar('GET', '/datos/version');
    await m.DB.prepare(
      "INSERT INTO kyc (usuario_id, estado, enviado_en) SELECT usuario_id, 'aprobado', datetime('now', '-3 days') FROM repartidores",
    ).run();
    await m.DB.prepare(
      `INSERT INTO dispositivos (token, usuario_id, app, activo)
         SELECT 'tk-' || usuario_id, usuario_id, 'repartidor', 1 FROM repartidores
          WHERE CAST(substr(usuario_id, 7) AS INTEGER) % 10 <> 0`,
    ).run();
    // Los 100 sin avisos ya están en la lista abierta, menos uno (el nuevo).
    const primera = await detectarTrabadas(m.DB);
    const sinAvisos = primera.filter((t) => t.motivo === 'sin_avisos').map((t) => t.conductorId);
    expect(sinAvisos).toHaveLength(100);
    const nuevo = sinAvisos[0] as string;
    for (const id of sinAvisos.slice(1))
      await m.DB.prepare(
        "INSERT INTO cuentas_trabadas (id, conductor_id, motivo, desde) VALUES (?, ?, 'sin_avisos', datetime('now'))",
      )
        .bind(`ct-${id}`, id)
        .run();
    consultados.length = 0;
    const lista = await detectarTrabadas(m.DB, undefined, new Date('2026-12-16T16:20:00Z'));
    // Mismo resultado: los 100 siguen en la lista (los no repasados se quedan como estaban).
    expect(lista.filter((t) => t.motivo === 'sin_avisos')).toHaveLength(100);
    expect(consultados).toContain(nuevo);
    expect(consultados.length).toBeLessThanOrEqual(35);
    // En seis horas seguidas, cada ya listado se repasa al menos una vez.
    const repasados = new Set<string>();
    for (let h = 0; h < 6; h++) {
      consultados.length = 0;
      await detectarTrabadas(m.DB, undefined, new Date(Date.UTC(2026, 11, 16, h)));
      for (const id of consultados) repasados.add(id);
    }
    for (const id of sinAvisos) expect(repasados.has(id), id).toBe(true);
  });
});

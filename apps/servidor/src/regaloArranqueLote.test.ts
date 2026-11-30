import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrirCaracas } from './pruebas/motoVe';
import { mundo } from './pruebas/ayuda';

/**
 * C-REGALO-ARRANQUE-LOTE (30 nov 2026, roadmap 0.45): en Verificaciones, marcar varios conductores y
 * «Dar regalo de arranque». Una vez en la vida, dentro del presupuesto, también a cuentas de antes del
 * encendido, y queda en la auditoría.
 */
async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Pasajero de ejemplo');
  expect((await abrirCaracas({ m, admin, cliente })).estado).toBe(201);
  const conductor = async (nombre: string) => {
    const r = await m.cuenta('repartidor', nombre);
    expect(
      (await m.llamar('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id }, r.token)).estado,
    ).toBe(200);
    return r;
  };
  const lote = (ids: string[]) =>
    m.llamar('POST', '/datos/admin/regalo-arranque/lote', { ids }, admin.token);
  const saldo = async (id: string) =>
    (
      await m.DB.prepare(
        "SELECT COALESCE(SUM(monto), 0) AS s FROM cargas_saldo_conductor WHERE conductor_id = ? AND tipo = 'regalo_nuevo'",
      )
        .bind(id)
        .first<{ s: number }>()
    )?.s ?? 0;
  return { m, admin, cliente, conductor, lote, saldo };
}

describe('C-REGALO-ARRANQUE-LOTE', () => {
  it('da el regalo a los marcados (también a cuentas de antes del encendido), una sola vez', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor Uno');
    const b = await e.conductor('Conductor Dos');
    // Encendido DESPUÉS de crear sus cuentas: el regalo automático no les tocaría.
    await e.m.DB.prepare(
      `INSERT INTO regalo_conductor_nuevo (zona_id, monto, presupuesto, activo, tope_diario, encendido_en)
       VALUES (?, 500, 30000, 1, 500, datetime('now', '+1 hour'))`,
    )
      .bind(CCS.id)
      .run();
    const r = await e.lote([a.id, b.id, e.cliente.id, a.id]);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const porId = new Map(
      (r.datos.resultados as { id: string; motivo: string; monto: number }[]).map((x) => [x.id, x]),
    );
    // El tope del día (500) no frena el lote: lo decide una persona.
    expect(porId.get(a.id)).toMatchObject({ motivo: 'dado', monto: 500 });
    expect(porId.get(b.id)).toMatchObject({ motivo: 'dado', monto: 500 });
    expect(porId.get(e.cliente.id)?.motivo).toBe('no_es_conductor');
    expect(r.datos.dados).toBe(2);
    expect(await e.saldo(a.id)).toBe(500);
    // Otra vez: nadie lo recibe dos veces.
    const r2 = await e.lote([a.id]);
    expect(r2.datos.resultados[0].motivo).toBe('ya_lo_tenia');
    expect(await e.saldo(a.id)).toBe(500);
    const aud = await e.m.DB.prepare(
      "SELECT actor_id FROM auditoria_admin WHERE accion = 'regalo_arranque_lote'",
    ).first<{ actor_id: string }>();
    expect(aud?.actor_id).toBe(e.admin.id);
  });

  it('sin regalo encendido en su ciudad no se da nada', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor Tres');
    const r = await e.lote([a.id]);
    expect(r.datos.resultados[0].motivo).toBe('sin_regalo_en_su_ciudad');
    expect(await e.saldo(a.id)).toBe(0);
  });

  it('solo el equipo', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor Cuatro');
    const r = await e.m.llamar(
      'POST',
      '/datos/admin/regalo-arranque/lote',
      { ids: [a.id] },
      a.token,
    );
    expect(r.estado).toBe(403);
  });
});

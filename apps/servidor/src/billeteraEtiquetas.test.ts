import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';

/**
 * C-ETIQUETAS-BILLETERA (9 dic 2026, Richard) — todos los países. La billetera dice de dónde salió
 * cada movimiento para que Driver lo nombre bien: el cobro en efectivo con el Gerente no es «Retiro a
 * tu banco», su devolución tampoco, y pasar las ganancias al saldo para trabajar no es «Ajuste».
 */
describe('C-ETIQUETAS-BILLETERA: el origen de cada movimiento', () => {
  it('cobro en efectivo, su devolución y el paso a saldo llevan su origen; el retiro de banco no', async () => {
    const m = mundo();
    const c = await m.cuenta('repartidor');
    await m.DB.prepare(
      `INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia) VALUES
         ('ce', ?1, -500, 'retiro', 'cobro-efectivo:cob-1'),
         ('cd', ?1, 500, 'retiro', 'cobro-efectivo-devuelto:cob-1'),
         ('rs', ?1, -300, 'ajuste', 'regalo-a-saldo:car-1'),
         ('rb', ?1, -200, 'retiro', 'retiro:stripe-1')`,
    )
      .bind(c.id)
      .run();
    const r = await m.llamar('GET', '/datos/billetera', undefined, c.token);
    expect(r.estado).toBe(200);
    const origen = new Map(
      (r.datos.movimientos as { id: string; origen: string | null }[]).map((x) => [x.id, x.origen]),
    );
    expect(origen.get('ce')).toBe('cobro_efectivo');
    // La devolución lleva el mismo origen que el cobro: el monto positivo la nombra (C-AJUSTE-CON-NOMBRE).
    expect(origen.get('cd')).toBe('cobro_efectivo');
    expect(origen.get('rs')).toBe('regalo_a_saldo');
    expect(origen.get('rb')).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { dineroDeConductor, dineroDeConductores } from './dineroConductor';

/**
 * C-PROMO-PASADA-A-SALDO (12 dic 2026, Gerencia). El caso real, con nombres de ejemplo: tres carreras
 * pagadas con la promoción del pasajero (1,44 + 3,14 + 1,53) y dos pasos a su saldo para comisiones
 * (4,58 y 1,53). Se le debe en efectivo CERO; lo pagado con promoción y lo pasado al saldo son 6,11.
 */
async function caso() {
  const m = mundo();
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const c = await m.cuenta('repartidor', 'Conductor Ejemplo');
  const mov = (monto: number, concepto: string, referencia: string) =>
    m.DB.prepare(
      'INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia) VALUES (?, ?, ?, ?, ?)',
    )
      .bind(crypto.randomUUID(), c.id, monto, concepto, referencia)
      .run();
  await mov(144, 'regalo', 'saldo-divoox:op-1');
  await mov(314, 'regalo', 'saldo-divoox:op-2');
  await mov(-458, 'ajuste', 'regalo-a-saldo:c-1');
  await mov(153, 'regalo', 'saldo-divoox:op-3');
  return { m, admin, c, mov };
}

describe('C-PROMO-PASADA-A-SALDO · cuánto se le debe en efectivo a un conductor', () => {
  it('lo pasado a su saldo no se le debe en efectivo; lo que sigue en ganancias, sí', async () => {
    const e = await caso();
    // Con la tercera carrera sin pasar: se le deben 1,53 en efectivo.
    expect(await dineroDeConductor(e.m.DB, e.c.id)).toEqual({
      moneda: 'USD',
      debemosEfectivo: 153,
      conPromocion: 611,
      pasadoASaldo: 458,
    });
    await e.mov(-153, 'ajuste', 'regalo-a-saldo:c-2');
    expect(await dineroDeConductor(e.m.DB, e.c.id)).toEqual({
      moneda: 'USD',
      debemosEfectivo: 0,
      conPromocion: 611,
      pasadoASaldo: 611,
    });
  });

  it('la ficha del superadmin lo recibe, y un conductor sin movimientos da todo en cero', async () => {
    const e = await caso();
    const r = await e.m.llamar(
      'GET',
      `/datos/admin/repartidores/${e.c.id}/dinero`,
      undefined,
      e.admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.dinero).toMatchObject({ debemosEfectivo: 153, pasadoASaldo: 458 });
    const otro = await e.m.cuenta('repartidor', 'Otro Ejemplo');
    const varios = await dineroDeConductores(e.m.DB, [e.c.id, otro.id]);
    expect(varios.get(otro.id)).toEqual({
      moneda: 'USD',
      debemosEfectivo: 0,
      conPromocion: 0,
      pasadoASaldo: 0,
    });
    // Sin sesión del equipo no se ve.
    expect((await e.m.llamar('GET', `/datos/admin/repartidores/${e.c.id}/dinero`)).estado).toBe(
      401,
    );
  });
});

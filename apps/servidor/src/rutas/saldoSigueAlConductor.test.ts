import { describe, expect, it } from 'vitest';
import { saldoLibro } from '../internacional/libro';
import { EL_VIGIA, abrirComida, escenarioVe } from '../pruebas/comidaVe';
import { bonoBienvenidaDe } from '../saldoConductores';
import { traerSaldoAlPaisActual } from '../saldoSigueAlConductor';

/**
 * C-SALDO-SIGUE-AL-CONDUCTOR (11 dic 2026, emergencia): Jhon Gonzáles (Valencia) tenía en la ficha
 * «Bono de bienvenida: 5 USD entregado» y «Saldo: $0.00». La fila de repartidor nace con Miami por
 * defecto del esquema; su regalo cayó en el bolsillo de Estados Unidos y la ficha leía el de Venezuela.
 */
async function mundo() {
  const e = await escenarioVe();
  expect((await abrirComida(e)).estado).toBe(201);
  const ficha = (id: string) =>
    e.m.llamar('GET', `/datos/admin/repartidores/${id}`, undefined, e.admin.token);
  const cargar = (id: string, cuerpo: Record<string, unknown>) =>
    e.m.llamar('POST', `/datos/admin/conductores-ciudad/${id}/saldo`, cuerpo, e.admin.token);
  return { e, ficha, cargar };
}

describe('C-SALDO-SIGUE-AL-CONDUCTOR', () => {
  it('recién registrado (fila con Miami por defecto, cuenta en El Vigía): el regalo va al saldo de Venezuela', async () => {
    const { e, ficha, cargar } = await mundo();
    const c = await e.m.cuenta('repartidor', 'Jhon Gonzales');
    await e.m.DB.prepare('UPDATE usuarios SET zona_id = ? WHERE id = ?')
      .bind(EL_VIGIA.id, c.id)
      .run();
    // La fila de repartidor tal como nace: sin ubicación, sin ciudad elegida, zona por defecto.
    await e.m.DB.prepare('INSERT INTO repartidores (usuario_id) VALUES (?)').bind(c.id).run();
    expect((await cargar(c.id, { monto: 500, motivo: 'Regalo de arranque' })).estado).toBe(200);
    expect(await saldoLibro(e.m.DB, c.id, 'prepago', 'VE', 'USD')).toBe(500);
    expect(await saldoLibro(e.m.DB, c.id, 'prepago', 'US', 'USD')).toBe(0);
    const f = await ficha(c.id);
    expect(f.datos.repartidor.saldoPrepago).toMatchObject({ monto: 500, pais: 'VE' });
    expect((await bonoBienvenidaDe(e.m.DB, c.id)).estado).toBe('entregado');
  });

  it('el saldo que quedó en otro país pasa al de su ciudad de hoy, una sola vez', async () => {
    const { e, ficha } = await mundo();
    const c = await e.m.cuenta('repartidor', 'Alix Mendez');
    await e.m.DB.prepare(
      "INSERT INTO repartidores (usuario_id, zona_id, lat, lng, ubicacion_en) VALUES (?, ?, ?, ?, datetime('now'))",
    )
      .bind(c.id, EL_VIGIA.id, EL_VIGIA.lat, EL_VIGIA.lng)
      .run();
    // Lo que ya pasó en producción: el regalo en el bolsillo de Estados Unidos.
    await e.m.DB.prepare(
      "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia) VALUES ('l1', ?, 'prepago', 'US', 'USD', 500, 'carga_regalo_nuevo', 'carga-saldo:x')",
    )
      .bind(c.id)
      .run();
    await e.m.DB.prepare(
      "INSERT INTO cargas_saldo_conductor (id, conductor_id, zona_id, pais, moneda, monto, tipo, motivo) VALUES ('x', ?, 'US-FL-MIAMI', 'US', 'USD', 500, 'regalo_nuevo', 'Regalo de arranque')",
    )
      .bind(c.id)
      .run();
    expect((await ficha(c.id)).datos.repartidor.saldoPrepago.monto).toBe(0);
    expect(await traerSaldoAlPaisActual(e.m.DB)).toEqual([
      { id: c.id, desde: 'US', hacia: 'VE', monto: 500 },
    ]);
    expect(await traerSaldoAlPaisActual(e.m.DB)).toEqual([]);
    expect(await saldoLibro(e.m.DB, c.id, 'prepago', 'VE', 'USD')).toBe(500);
    expect(await saldoLibro(e.m.DB, c.id, 'prepago', 'US', 'USD')).toBe(0);
    expect((await ficha(c.id)).datos.repartidor.saldoPrepago.monto).toBe(500);
    // Su carga pasó a su ciudad de hoy (presupuesto y vencimiento de Venezuela).
    expect(
      await e.m.DB.prepare('SELECT zona_id, pais FROM cargas_saldo_conductor WHERE id = ?')
        .bind('x')
        .first(),
    ).toEqual({ zona_id: EL_VIGIA.id, pais: 'VE' });
  });

  it('una deuda en otro país no se mueve', async () => {
    const { e } = await mundo();
    const c = await e.m.cuenta('repartidor', 'Con Deuda');
    await e.m.DB.prepare(
      "INSERT INTO repartidores (usuario_id, zona_id, ubicacion_en) VALUES (?, ?, datetime('now'))",
    )
      .bind(c.id, EL_VIGIA.id)
      .run();
    await e.m.DB.prepare(
      "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto) VALUES ('l2', ?, 'prepago', 'US', 'USD', -300, 'comision')",
    )
      .bind(c.id)
      .run();
    expect(await traerSaldoAlPaisActual(e.m.DB, c.id)).toEqual([]);
  });
});

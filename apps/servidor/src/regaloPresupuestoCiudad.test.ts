import { describe, expect, it } from 'vitest';
import { EL_VIGIA, abrirComida, escenarioVe } from './pruebas/comidaVe';
import { entregarRegaloTodas } from './regaloTodas';
import {
  cargarSaldoConductor,
  darRegaloConductorNuevo,
  regaloConductorPorDar,
} from './saldoConductores';

/**
 * C-PRESUPUESTO-CIUDAD-PROPIO (7 dic 2026, canario de regalos en rojo): el presupuesto del regalo de
 * arranque de una ciudad cuenta SOLO lo que sale por su propia regla. Los 5 $ «para todas las cuentas»
 * y los de campaña tienen su propia bolsa. Y una cuenta nunca cobra los 5 $ dos veces, tampoco quien
 * los recibió como cliente y después se hace conductor.
 */
async function mundo() {
  const e = await escenarioVe();
  expect((await abrirComida(e)).estado).toBe(201);
  const conductor = async (nombre: string) => {
    const c = await e.m.cuenta('repartidor', nombre);
    await e.m.DB.prepare(
      'INSERT INTO repartidores (usuario_id, conectado, lat, lng, zona_id) VALUES (?, 0, ?, ?, ?)',
    )
      .bind(c.id, EL_VIGIA.lat, EL_VIGIA.lng, EL_VIGIA.id)
      .run();
    await e.m.DB.prepare('UPDATE usuarios SET es_prueba = 0 WHERE id = ?').bind(c.id).run();
    return c;
  };
  const encender = () =>
    e.m.llamar(
      'PUT',
      `/datos/admin/regalo-conductor-nuevo/${EL_VIGIA.id}`,
      { monto: 500, presupuesto: 1_000, activo: true },
      e.admin.token,
    );
  const vista = async () =>
    (
      await e.m.llamar(
        'GET',
        `/datos/admin/conductores-ciudad?zona=${EL_VIGIA.id}`,
        undefined,
        e.admin.token,
      )
    ).datos.regalosNuevos[0];
  const deOtraRegla = async (id: string, motivo: string) =>
    e.m.DB.prepare(
      `INSERT INTO cargas_saldo_conductor (id, conductor_id, zona_id, pais, moneda, monto, tipo, motivo)
       VALUES (?, ?, ?, 'VE', 'USD', 500, 'regalo_nuevo', ?)`,
    )
      .bind(crypto.randomUUID(), id, EL_VIGIA.id, motivo)
      .run();
  const fueCliente = async (id: string) =>
    e.m.DB.prepare(
      `INSERT INTO saldo_cliente_lotes (id, cliente_id, moneda, tipo, origen, regla_id, zona_id, monto_inicial, restante, movimiento_ref)
       VALUES (?, ?, 'USD', 'regalo', 'bienvenida', 'regalo-todas', ?, 500, 500, ?)`,
    )
      .bind(crypto.randomUUID(), id, EL_VIGIA.id, `bienvenida:${id}`)
      .run();
  return { e, conductor, encender, vista, deOtraRegla, fueCliente };
}

describe('C-PRESUPUESTO-CIUDAD-PROPIO', () => {
  it('lo del regalo para todas y lo de campaña no gasta el presupuesto de la ciudad', async () => {
    const w = await mundo();
    expect((await w.encender()).estado).toBe(200);
    for (const [n, motivo] of [
      ['Uno', 'Regalo de bienvenida de Divoox (para todas las cuentas)'],
      ['Dos', 'Regalo de bienvenida de Divoox (para todas las cuentas)'],
      ['Tres', 'Regalo de campaña de Divoox'],
    ] as const)
      await w.deOtraRegla((await w.conductor(`${n} Prueba`)).id, motivo);
    const nuevo = await w.conductor('Nuevo Prueba');
    expect(await regaloConductorPorDar(w.e.m.DB, nuevo.id)).toBe(500);
    expect(await darRegaloConductorNuevo(w.e.m.DB, nuevo.id)).toBe(500);
    expect(await w.vista()).toMatchObject({ dado: 500, restante: 500, activo: true });
  });

  it('el «Regalo de arranque» dado a mano sí gasta el presupuesto de la ciudad', async () => {
    const w = await mundo();
    expect((await w.encender()).estado).toBe(200);
    const a = await w.conductor('Ana Prueba');
    await cargarSaldoConductor(w.e.m.DB, {
      conductorId: a.id,
      monto: 500,
      motivo: 'Regalo de arranque',
      comprobante: 'ejemplo',
      autorId: w.e.admin.id,
    });
    expect(await w.vista()).toMatchObject({ dado: 500, restante: 500 });
  });

  it('quien ya cobró los 5 $ como cliente no los cobra otra vez como conductor, por ningún camino', async () => {
    const w = await mundo();
    expect((await w.encender()).estado).toBe(200);
    const c = await w.conductor('Fue Cliente');
    await w.fueCliente(c.id);
    expect(await regaloConductorPorDar(w.e.m.DB, c.id)).toBe(0);
    expect(await darRegaloConductorNuevo(w.e.m.DB, c.id)).toBe(0);
    expect(await darRegaloConductorNuevo(w.e.m.DB, c.id, undefined, { manual: true })).toBe(0);
    expect(
      (
        await w.e.m.llamar(
          'PUT',
          '/datos/admin/regalo-todas',
          { activo: true, presupuesto: 100_000 },
          w.e.admin.token,
        )
      ).estado,
    ).toBe(200);
    expect(await entregarRegaloTodas(undefined, w.e.m.DB, c.id)).toBe(0);
    await expect(
      cargarSaldoConductor(w.e.m.DB, {
        conductorId: c.id,
        monto: 500,
        motivo: 'Regalo de arranque',
        comprobante: 'ejemplo',
        autorId: w.e.admin.id,
      }),
    ).rejects.toThrow(/ya recibió su bono/);
  });
});

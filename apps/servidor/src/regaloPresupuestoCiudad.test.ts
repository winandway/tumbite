import { describe, expect, it } from 'vitest';
import { EL_VIGIA, abrirComida, escenarioVe } from './pruebas/comidaVe';
import { sentenciaVencerRegaloConductor } from './regaloConductorVence';
import { entregarRegaloTodas } from './regaloTodas';
import {
  bonoBienvenidaDe,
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
      { motivo: 'Prueba firmada por el dueño', monto: 500, presupuesto: 1_000, activo: true },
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
  /** Recibió los 5 $ como cliente (lote y su movimiento en el libro); `usado` = lo que ya gastó. */
  const fueCliente = async (id: string, usado = 0) => {
    const lote = crypto.randomUUID();
    await e.m.DB.batch([
      e.m.DB.prepare(
        `INSERT INTO saldo_cliente_lotes (id, cliente_id, moneda, tipo, origen, regla_id, zona_id, monto_inicial, restante, movimiento_ref)
         VALUES (?, ?, 'USD', 'regalo', 'bienvenida', 'regalo-todas', ?, 500, 500, ?)`,
      ).bind(lote, id, EL_VIGIA.id, `bienvenida:${id}`),
      e.m.DB.prepare(
        `INSERT INTO saldo_cliente_movimientos (id, cliente_id, monto, moneda, concepto, referencia, motivo)
         VALUES (?, ?, 500, 'USD', 'regalo', ?, 'Regalo de bienvenida')`,
      ).bind(crypto.randomUUID(), id, `bienvenida:${id}`),
    ]);
    if (usado > 0)
      await e.m.DB.batch([
        e.m.DB.prepare(
          `INSERT INTO saldo_cliente_movimientos (id, cliente_id, monto, moneda, concepto, referencia, motivo)
           VALUES (?, ?, ?, 'USD', 'uso_viaje', ?, 'Viaje')`,
        ).bind(crypto.randomUUID(), id, -usado, `uso:${id}`),
        e.m.DB.prepare(
          `INSERT INTO saldo_cliente_consumos (id, lote_id, cliente_id, referencia, tipo, monto)
           VALUES (?, ?, ?, ?, 'uso', ?)`,
        ).bind(crypto.randomUUID(), lote, id, `uso:${id}`, usado),
      ]);
    return lote;
  };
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

  it('quien ya cobró y usó los 5 $ como cliente no los cobra otra vez como conductor, por ningún camino', async () => {
    const w = await mundo();
    expect((await w.encender()).estado).toBe(200);
    const c = await w.conductor('Fue Cliente');
    await w.fueCliente(c.id, 200);
    expect(await bonoBienvenidaDe(w.e.m.DB, c.id)).toEqual({
      estado: 'sin_derecho',
      motivo: 'cobrado_como_cliente',
    });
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

/**
 * C-BONO-PASA-A-CONDUCTOR (7 dic 2026, Richard: «ya intentamos cargarle esos $5 de bono y no se
 * puede»): un conductor de Guayana recibió sus 5 $ como cliente, se hizo conductor con la misma cuenta
 * y su bono quedaba «pendiente» para siempre: ni solo, ni a mano. Si el regalo de cliente sigue
 * intacto, pasa a su saldo de conductor: entra el bono y se cierra el de cliente, en el mismo lote.
 */
describe('C-BONO-PASA-A-CONDUCTOR', () => {
  const saldoCliente = async (w: Awaited<ReturnType<typeof mundo>>, id: string) =>
    Number(
      (
        await w.e.m.DB.prepare(
          'SELECT COALESCE(SUM(monto), 0) AS s FROM saldo_cliente_movimientos WHERE cliente_id = ?',
        )
          .bind(id)
          .first<{ s: number }>()
      )?.s,
    );
  const restante = async (w: Awaited<ReturnType<typeof mundo>>, lote: string) =>
    Number(
      (
        await w.e.m.DB.prepare('SELECT restante FROM saldo_cliente_lotes WHERE id = ?')
          .bind(lote)
          .first<{ restante: number }>()
      )?.restante,
    );

  it('conserva el valor del regalo cuando la zona ofrece menos y no lo duplica', async () => {
    const w = await mundo();
    await w.encender();
    const c = await w.conductor('Traslado Integro');
    const db = w.e.m.DB;
    const lote = await w.fueCliente(c.id);
    await db
      .prepare('UPDATE regalo_conductor_nuevo SET monto=100 WHERE zona_id=?')
      .bind(EL_VIGIA.id)
      .run();
    const dar = () => darRegaloConductorNuevo(db, c.id, undefined, { manual: true });
    expect(await dar()).toBe(500);
    expect(await dar()).toBe(0);
    expect(await restante(w, lote)).toBe(0);
    expect(await saldoCliente(w, c.id)).toBe(0);
    expect(
      await db
        .prepare("SELECT SUM(monto) total FROM libro WHERE cuenta_id=? AND bolsillo='prepago'")
        .bind(c.id)
        .first(),
    ).toEqual({ total: 500 });
    expect(await bonoBienvenidaDe(db, c.id)).toMatchObject({ monto: 500 });
    await db
      .prepare(
        "UPDATE cargas_saldo_conductor SET vence_en=datetime('now','-1 day') WHERE conductor_id=?",
      )
      .bind(c.id)
      .run();
    await sentenciaVencerRegaloConductor(db, c.id).run();
    await sentenciaVencerRegaloConductor(db, c.id).run();
    expect(
      await db
        .prepare("SELECT SUM(monto) total FROM libro WHERE cuenta_id=? AND bolsillo='prepago'")
        .bind(c.id)
        .first(),
    ).toEqual({ total: 0 });
  });

  it('el regalo de arranque de la ciudad (solo o por el equipo) pasa el regalo intacto de cliente', async () => {
    const w = await mundo();
    expect((await w.encender()).estado).toBe(200);
    const c = await w.conductor('Fue Cliente');
    const lote = await w.fueCliente(c.id);
    expect(await bonoBienvenidaDe(w.e.m.DB, c.id)).toMatchObject({ estado: 'pendiente' });
    expect(await regaloConductorPorDar(w.e.m.DB, c.id)).toBe(500);
    expect(await darRegaloConductorNuevo(w.e.m.DB, c.id, undefined, { manual: true })).toBe(500);
    expect(await restante(w, lote)).toBe(0);
    expect(await saldoCliente(w, c.id)).toBe(0);
    expect(await bonoBienvenidaDe(w.e.m.DB, c.id)).toMatchObject({
      estado: 'entregado',
      monto: 500,
    });
    // Una sola vez: ni otra vez solo, ni a mano.
    expect(await darRegaloConductorNuevo(w.e.m.DB, c.id, undefined, { manual: true })).toBe(0);
  });

  it('la carga a mano «Regalo de arranque» también lo pasa, y el segundo intento se frena', async () => {
    const w = await mundo();
    expect((await w.encender()).estado).toBe(200);
    const c = await w.conductor('Fue Cliente');
    const lote = await w.fueCliente(c.id);
    const carga = {
      conductorId: c.id,
      monto: 500,
      motivo: 'Regalo de arranque',
      comprobante: 'ejemplo',
      autorId: w.e.admin.id,
    };
    expect((await cargarSaldoConductor(w.e.m.DB, carga)).saldo).toBe(500);
    expect(await restante(w, lote)).toBe(0);
    expect(await saldoCliente(w, c.id)).toBe(0);
    await expect(cargarSaldoConductor(w.e.m.DB, carga)).rejects.toThrow(/ya recibió su bono/);
  });

  it('el regalo «para todas las cuentas» también lo pasa', async () => {
    const w = await mundo();
    const c = await w.conductor('Fue Cliente');
    const lote = await w.fueCliente(c.id);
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
    expect(await entregarRegaloTodas(undefined, w.e.m.DB, c.id)).toBe(500);
    expect(await restante(w, lote)).toBe(0);
    expect(await saldoCliente(w, c.id)).toBe(0);
  });

  it('C-REGALO-POR-DAR-RECORDADO: «Te falta» lee lo de la ciudad una vez por minuto; dar el regalo nunca pasa el presupuesto (14 dic 2026)', async () => {
    const w = await mundo();
    expect((await w.encender()).estado).toBe(200);
    // Presupuesto de 1.000 = dos regalos de 500.
    const a = await w.conductor('Ana Recordada');
    const b = await w.conductor('Beto Recordado');
    const c = await w.conductor('Cira Recordada');
    let ciudad = 0;
    const contada = new Proxy(w.e.m.DB, {
      get(t, prop) {
        if (prop === 'prepare')
          return (sql: string) => {
            if (sql.includes('FROM regalo_conductor_nuevo g')) ciudad++;
            return t.prepare(sql);
          };
        const v = Reflect.get(t, prop, t) as unknown;
        return typeof v === 'function' ? (v as (...x: unknown[]) => unknown).bind(t) : v;
      },
    });
    for (const x of [a, b, c, a, b]) expect(await regaloConductorPorDar(contada, x.id)).toBe(500);
    expect(ciudad).toBe(1);
    // Se dan dos: el presupuesto se agota. Lo recordado dice todavía 500 por dar (hasta un minuto)…
    expect(await darRegaloConductorNuevo(contada, a.id)).toBe(500);
    expect(await darRegaloConductorNuevo(contada, b.id)).toBe(500);
    expect(await regaloConductorPorDar(contada, c.id)).toBe(500);
    // …pero dar el regalo lee la base sin memoria: el tercero no lo recibe.
    expect(await darRegaloConductorNuevo(contada, c.id)).toBe(0);
    const { n } = (await w.e.m.DB.prepare(
      "SELECT COALESCE(SUM(monto), 0) AS n FROM cargas_saldo_conductor WHERE tipo = 'regalo_nuevo'",
    ).first<{ n: number }>())!;
    expect(n).toBe(1_000);
    // Quien ya lo recibió no se recuerda por ciudad: se lee lo suyo en cada carga.
    expect(await regaloConductorPorDar(contada, a.id)).toBe(0);
  });
});

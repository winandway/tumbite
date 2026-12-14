import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrirCaracas } from './pruebas/motoVe';
import { mundo } from './pruebas/ayuda';

/**
 * C-REGALO-TODAS (1 dic 2026, decisión de Richard): 5 USD para TODA cuenta real de cliente y de
 * conductor, una vez, sin importar si está verificada, activa o cuándo se registró. Fuera: prueba,
 * revisores, Soporte y borradas. Nace apagado. La tarjeta regalo dice qué le falta para usarlo.
 */
async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente0 = await m.cuenta('cliente', 'Pasajero de ejemplo');
  expect((await abrirCaracas({ m, admin, cliente: cliente0 })).estado).toBe(201);
  const conductor = async (nombre: string) => {
    const r = await m.cuenta('repartidor', nombre);
    await m.DB.prepare('UPDATE repartidores SET zona_id = ? WHERE usuario_id = ?')
      .bind(CCS.id, r.id)
      .run();
    await m.DB.prepare('UPDATE usuarios SET zona_id = ?, es_prueba = 0 WHERE id = ?')
      .bind(CCS.id, r.id)
      .run();
    return r;
  };
  const cliente = async (nombre: string, telefono: string | null) => {
    const r = await m.cuenta('cliente', nombre);
    await m.DB.prepare(
      'UPDATE usuarios SET es_prueba = 0, telefono = ?, telefono_canonico = ?, telefono_verificado_en = ? WHERE id = ?',
    )
      .bind(
        telefono,
        telefono?.replace('+', '') ?? null,
        telefono ? '2026-11-01 10:00:00' : null,
        r.id,
      )
      .run();
    return r;
  };
  const regalo = async (token: string) => {
    const r = await m.llamar('GET', '/datos/cuentas/yo/regalo', undefined, token);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    return r.datos.regalo;
  };
  const encender = (presupuesto = 100000) =>
    m.llamar('PUT', '/datos/admin/regalo-todas', { activo: true, presupuesto }, admin.token);
  const saldoConductor = async (id: string) =>
    (
      await m.DB.prepare(
        "SELECT COALESCE(SUM(monto), 0) AS s FROM cargas_saldo_conductor WHERE conductor_id = ? AND tipo = 'regalo_nuevo'",
      )
        .bind(id)
        .first<{ s: number }>()
    )?.s ?? 0;
  const loteCliente = async (id: string) =>
    (
      await m.DB.prepare(
        "SELECT COALESCE(SUM(monto_inicial), 0) AS s FROM saldo_cliente_lotes WHERE cliente_id = ? AND origen = 'bienvenida'",
      )
        .bind(id)
        .first<{ s: number }>()
    )?.s ?? 0;
  return { m, admin, conductor, cliente, regalo, encender, saldoConductor, loteCliente };
}

describe('C-REGALO-TODAS', () => {
  it('apagado (de fábrica): nadie recibe nada y no se muestra ninguna promesa', async () => {
    const e = await escenario();
    const c = await e.conductor('Conductor Viejo');
    expect(await e.regalo(c.token)).toBeNull();
    expect(await e.saldoConductor(c.id)).toBe(0);
  });

  it('encendido: el conductor (aunque no esté listo ni sea nuevo) recibe 5 USD una vez y la tarjeta dice qué le falta', async () => {
    const e = await escenario();
    const c = await e.conductor('Conductor Viejo');
    expect((await e.encender()).estado).toBe(200);
    const r = await e.regalo(c.token);
    expect(r).toMatchObject({ monto: 500, moneda: 'USD', estado: 'por_usar' });
    expect(r.falta.length).toBeGreaterThan(0);
    expect(await e.saldoConductor(c.id)).toBe(500);
    // Una sola vez en la vida.
    await e.regalo(c.token);
    expect(await e.saldoConductor(c.id)).toBe(500);
    const libro = await e.m.DB.prepare(
      "SELECT SUM(monto) AS s FROM libro WHERE cuenta_id = ? AND concepto = 'carga_regalo_nuevo'",
    )
      .bind(c.id)
      .first<{ s: number }>();
    expect(libro?.s).toBe(500);
  });

  it('C-REGALO-TARJETA-UNA-VEZ en Driver: la tarjeta grande sale una vez; después vista=true', async () => {
    const e = await escenario();
    const c = await e.conductor('Conductor Nuevo');
    expect((await e.encender()).estado).toBe(200);
    expect((await e.regalo(c.token)).vista).toBe(false);
    const v = await e.m.llamar('POST', '/datos/cuentas/yo/regalo/vista', {}, c.token);
    expect(v.estado).toBe(200);
    const r = await e.regalo(c.token);
    expect(r.vista).toBe(true);
    expect(r.monto).toBe(500);
    // Un regalo dado antes del corte (14 dic 2026) ya se vio: no vuelve a salir en grande.
    await e.m.DB.prepare('DELETE FROM regalo_tarjeta_vista WHERE usuario_id = ?').bind(c.id).run();
    await e.m.DB.prepare(
      "UPDATE cargas_saldo_conductor SET creado_en = '2026-12-09 10:00:00' WHERE conductor_id = ?",
    )
      .bind(c.id)
      .run();
    expect((await e.regalo(c.token)).vista).toBe(true);
  });

  it('el cliente con celular confirmado lo recibe en su Saldo Divoox; sin confirmar, la tarjeta dice que le falta', async () => {
    const e = await escenario();
    await e.encender();
    const a = await e.cliente('Cliente Confirmado', '+584145550101');
    expect(await e.regalo(a.token)).toMatchObject({ monto: 500, estado: 'listo' });
    expect(await e.loteCliente(a.id)).toBe(500);
    const b = await e.cliente('Cliente Sin Confirmar', null);
    expect(await e.regalo(b.token)).toMatchObject({
      estado: 'por_recibir',
      falta: ['confirmar_celular'],
    });
    expect(await e.loteCliente(b.id)).toBe(0);
    // Antifraude: el mismo celular en otra cuenta no lo recibe dos veces.
    const c = await e.cliente('Cliente Mismo Numero', '+584145550101');
    await e.regalo(c.token);
    expect(await e.loteCliente(c.id)).toBe(0);
  });

  it('C-TARJETA-VIRTUAL: la tarjeta suma todo el saldo de regalo y lleva el nombre', async () => {
    const e = await escenario();
    await e.encender();
    const a = await e.cliente('Cliente Acumula', '+584145550199');
    expect(await e.regalo(a.token)).toMatchObject({ monto: 500, nombre: 'Cliente Acumula' });
    // Un regalo nuevo (por ejemplo, una carga masiva) se suma en la MISMA tarjeta.
    await e.m.DB.prepare(
      `INSERT INTO saldo_cliente_lotes (id, cliente_id, moneda, tipo, origen, monto_inicial, restante, vence_en, movimiento_ref)
       VALUES ('lote-extra', ?, 'USD', 'regalo', 'masiva', 300, 300, datetime('now', '+10 days'), 'extra:1')`,
    )
      .bind(a.id)
      .run();
    expect(await e.regalo(a.token)).toMatchObject({ monto: 800, estado: 'listo' });
  });

  it('el reloj entrega solo a las que faltan al encender la regla (y nada si está apagada)', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor Reloj');
    const b = await e.cliente('Cliente Reloj', '+584145550177');
    const { regalosTodasAtrasados } = await import('./regaloTodas');
    expect(await regalosTodasAtrasados(undefined, e.m.DB)).toEqual({ cuentas: 0, total: 0 });
    await e.encender();
    const r = await regalosTodasAtrasados(undefined, e.m.DB);
    expect(r.total).toBe(r.cuentas * 500);
    expect(await e.saldoConductor(a.id)).toBe(500);
    expect(await e.loteCliente(b.id)).toBe(500);
    expect(await regalosTodasAtrasados(undefined, e.m.DB)).toEqual({ cuentas: 0, total: 0 });
  });

  it('las cuentas de prueba y las de Soporte quedan fuera', async () => {
    const e = await escenario();
    await e.encender();
    const p = await e.conductor('Conductor de Prueba');
    await e.m.DB.prepare('UPDATE usuarios SET es_prueba = 1 WHERE id = ?').bind(p.id).run();
    expect(await e.regalo(p.token)).toBeNull();
    const s = await e.conductor('Soporte Conductor');
    expect(await e.regalo(s.token)).toBeNull();
    expect(await e.saldoConductor(p.id)).toBe(0);
    expect(await e.saldoConductor(s.id)).toBe(0);
  });

  it('el presupuesto manda y la entrega de una vez exige escribir cuántas cuentas faltan', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor Uno');
    const b = await e.conductor('Conductor Dos');
    await e.encender(500); // alcanza para una sola
    const mal = await e.m.llamar(
      'POST',
      '/datos/admin/regalo-todas/entregar',
      { cuentas: 99 },
      e.admin.token,
    );
    expect(mal.estado).toBe(409);
    const faltan = (await e.m.llamar('GET', '/datos/admin/regalo-todas', undefined, e.admin.token))
      .datos.faltan as number;
    const r = await e.m.llamar(
      'POST',
      '/datos/admin/regalo-todas/entregar',
      { cuentas: faltan },
      e.admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.total).toBe(500);
    expect((await e.saldoConductor(a.id)) + (await e.saldoConductor(b.id))).toBe(500);
  });
});

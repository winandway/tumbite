import { describe, expect, it } from 'vitest';
import { ORIGEN_CCS, abrirCaracas, conductorListoVe, escenarioVe } from '../pruebas/motoVe';
import { cobrosEnRevision } from '../cobroEnRevision';
import { barrerSaldos, saldoDeCliente, saludSaldoClientes } from '../saldoCliente';

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR (26 dic 2026, segunda devolución del revisor) — países con Saldo Divoox.
 * Un viaje pagado con saldo tiene UNA sola decisión: el saldo, la comisión y las ganancias del conductor
 * se mueven juntos, y la pantalla de «Saldo de clientes» no lo puede resolver por su lado.
 */
const DESTINO = { lat: 10.4806, lng: -66.8406, direccion: 'Destino' };
const CARGA = 2000;

async function viajeConSaldo() {
  const e = await escenarioVe();
  await abrirCaracas(e);
  await e.m.llamar('PUT', '/datos/admin/tasas-referencia/VE', { tasa: 236.4567 }, e.admin.token);
  let n = 0;
  const pasajero = (metodo: string, ruta: string, cuerpo?: unknown) =>
    e.m.llamar(metodo, ruta, cuerpo, e.cliente.token, {
      'idempotency-key': `saldo-cobro-${++n}-abcdef`,
      'x-aparato': 'aparato-cobro-pasajero-1',
    });
  const carga = await e.m.llamar(
    'POST',
    `/datos/admin/saldo-clientes/${e.cliente.id}/cargas`,
    { monto: CARGA, motivo: 'carrera_regalo', idempotencia: 'carga-cobro-revision' },
    e.admin.token,
  );
  expect(carga.estado, JSON.stringify(carga.datos)).toBeLessThan(300);
  const c = await conductorListoVe(e, 2000);
  const q = await pasajero('POST', '/datos/viajes/cotizar', {
    servicio: 'moto',
    origen: ORIGEN_CCS,
    destino: DESTINO,
  });
  const v = await pasajero('POST', '/datos/viajes', {
    cotizacionId: q.datos.cotizacion.id,
    metodoPago: 'saldo',
    usarSaldo: true,
  });
  expect(v.estado, JSON.stringify(v.datos)).toBe(201);
  const id = v.datos.viaje.id as string;
  const total = q.datos.cotizacion.total as number;
  for (const p of ['aceptar', 'llegue']) expect((await c.paso(id, p)).estado).toBe(200);
  let k = 0;
  /** Toca «Iniciar» desde el destino, a varios kilómetros de la recogida. */
  const iniciarEnElDestino = async () => {
    await e.m.DB.prepare(
      "UPDATE repartidores SET lat = ?, lng = ?, ubicacion_en = datetime('now') WHERE usuario_id = ?",
    )
      .bind(DESTINO.lat, DESTINO.lng, c.rep.id)
      .run();
    const r = await e.m.crudo(`/datos/conductor/operaciones/${id}/iniciar`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${c.rep.token}`,
        'content-type': 'application/json',
        'idempotency-key': `saldo-iniciar-lejos-${++k}`,
      },
      body: JSON.stringify({ conPasajero: true }),
    });
    expect(r.status, await r.clone().text()).toBe(200);
  };
  const uno = async (sql: string, ...v: unknown[]) =>
    Number(
      (
        await e.m.DB.prepare(sql)
          .bind(...v)
          .first<{ n: number }>()
      )?.n ?? 0,
    );
  /** Lo que tiene cada quien: el pasajero, el conductor, su comisión y Divoox. */
  const dinero = async () => ({
    pasajero: await saldoDeCliente(e.m.DB, e.cliente.id),
    ganancias: await uno(
      'SELECT COALESCE(SUM(monto), 0) AS n FROM movimientos WHERE usuario_id = ?',
      c.rep.id,
    ),
    apartado: await uno(
      "SELECT COALESCE(SUM(monto), 0) AS n FROM libro WHERE cuenta_id = ? AND bolsillo = 'reservado'",
      c.rep.id,
    ),
    prepago: await uno(
      "SELECT COALESCE(SUM(monto), 0) AS n FROM libro WHERE cuenta_id = ? AND bolsillo = 'prepago'",
      c.rep.id,
    ),
    gastoDivoox: await uno(
      "SELECT COALESCE(SUM(monto), 0) AS n FROM libro WHERE concepto IN ('saldo_divoox_pagado', 'saldo_cliente_prepago_usado')",
    ),
  });
  const uso = () =>
    e.m.DB.prepare('SELECT estado, monto FROM usos_saldo_divoox WHERE operacion_id = ?')
      .bind(id)
      .first<{ estado: string; monto: number }>();
  const resolver = (aprobar: boolean) =>
    e.m.llamar(
      'POST',
      `/datos/admin/regalos-divoox/cobros-viaje/${id}`,
      { aprobar, nota: 'Hablamos con los dos' },
      e.admin.token,
    );
  const resolverEnSaldos = (aprobar: boolean) =>
    e.m.llamar(
      'POST',
      `/datos/admin/saldo-clientes/revisiones/${id}`,
      { aprobar, nota: 'Desde la otra pantalla' },
      e.admin.token,
    );
  const pantallaSaldos = async () =>
    (await e.m.llamar('GET', '/datos/admin/saldo-clientes', undefined, e.admin.token)).datos as {
      revisiones: { operacionId: string }[];
    };
  return {
    e,
    c,
    id,
    total,
    pasajero,
    iniciarEnElDestino,
    dinero,
    uso,
    resolver,
    resolverEnSaldos,
    pantallaSaldos,
  };
}

describe('Con Saldo Divoox, una sola decisión mueve todo', { timeout: 60_000 }, () => {
  it('aprobar: el conductor recibe el saldo y se cobra la comisión; nada queda en la otra pantalla', async () => {
    const p = await viajeConSaldo();
    await p.iniciarEnElDestino();
    expect((await p.c.paso(p.id, 'terminar')).datos.cobroEnRevision).toBe(true);
    const espera = await p.dinero();
    expect(espera).toMatchObject({ pasajero: CARGA - p.total, ganancias: 0 });
    expect(espera.apartado).toBeGreaterThan(0);
    // El panel dice con qué se pagó de verdad.
    expect((await cobrosEnRevision(p.e.m.DB))[0]).toMatchObject({
      partes: { tarjeta: 0, saldo: p.total, regalo: 0, enMano: 0 },
      yaCobrado: false,
      diasAutorizacion: null,
    });
    // La otra pantalla ni lo muestra ni lo deja resolver.
    expect((await p.pantallaSaldos()).revisiones).toEqual([]);
    for (const si of [true, false]) expect((await p.resolverEnSaldos(si)).estado).toBe(409);
    expect(await p.dinero()).toEqual(espera);

    expect((await p.resolver(true)).estado).toBe(200);
    const fin = {
      pasajero: CARGA - p.total,
      ganancias: p.total,
      apartado: 0,
      prepago: espera.prepago,
      gastoDivoox: -p.total,
    };
    expect(await p.dinero()).toEqual(fin);
    expect(await p.uso()).toEqual({ estado: 'cobrado', monto: p.total });
    // Dos veces no paga dos veces, por ningún lado.
    expect((await p.resolver(true)).estado).toBe(409);
    expect((await p.resolver(false)).estado).toBe(409);
    expect((await p.resolverEnSaldos(true)).estado).toBe(409);
    await barrerSaldos(p.e.m.DB);
    expect(await p.dinero()).toEqual(fin);
    expect(await saludSaldoClientes(p.e.m.DB)).toBe('ok');
  });

  it('una aprobación cortada después de pagar el saldo se puede terminar o rechazar, sin dinero partido', async () => {
    for (const aprobar of [true, false]) {
      const p = await viajeConSaldo();
      const antes = await p.dinero();
      await p.iniciarEnElDestino();
      await p.c.paso(p.id, 'terminar');
      await p.e.m.DB.prepare(
        "CREATE TRIGGER corte BEFORE INSERT ON libro WHEN NEW.concepto = 'comision_viaje' BEGIN SELECT RAISE(ABORT, 'corte de prueba'); END",
      ).run();
      expect((await p.resolver(true)).estado).toBeGreaterThanOrEqual(500);
      expect((await cobrosEnRevision(p.e.m.DB))[0]?.estado).toBe('pendiente');
      expect((await p.dinero()).ganancias).toBe(p.total);
      await p.e.m.DB.prepare('DROP TRIGGER corte').run();
      expect((await p.resolver(aprobar)).estado).toBe(200);
      expect(await p.dinero()).toEqual(
        aprobar
          ? {
              pasajero: CARGA - p.total,
              ganancias: p.total,
              apartado: 0,
              prepago: antes.prepago,
              gastoDivoox: -p.total,
            }
          : {
              pasajero: CARGA,
              ganancias: 0,
              apartado: 0,
              prepago: antes.prepago + antes.apartado,
              gastoDivoox: 0,
            },
      );
      expect(await saludSaldoClientes(p.e.m.DB)).toBe('ok');
    }
  });

  it('dos personas aprueban a la vez: se paga una sola vez', async () => {
    const p = await viajeConSaldo();
    await p.iniciarEnElDestino();
    await p.c.paso(p.id, 'terminar');
    const r = await Promise.all([p.resolver(true), p.resolver(true)]);
    expect(r.map((x) => x.estado).sort()).toEqual([200, 409]);
    expect((await p.dinero()).ganancias).toBe(p.total);
  });

  it('rechazar: el pasajero recupera su saldo, el conductor no recibe nada y su comisión vuelve', async () => {
    const p = await viajeConSaldo();
    const antes = await p.dinero();
    await p.iniciarEnElDestino();
    await p.c.paso(p.id, 'terminar');
    expect((await p.resolver(false)).estado).toBe(200);
    const fin = {
      pasajero: CARGA,
      ganancias: 0,
      apartado: 0,
      prepago: antes.prepago + antes.apartado,
      gastoDivoox: 0,
    };
    expect(await p.dinero()).toEqual(fin);
    // Y ya no se puede «aprobar el saldo» por el otro lado para pagarle igual.
    expect((await p.resolverEnSaldos(true)).estado).toBe(409);
    await barrerSaldos(p.e.m.DB);
    expect(await p.dinero()).toEqual(fin);
    expect(await saludSaldoClientes(p.e.m.DB)).toBe('ok');
  });

  it('avisó después de terminar, con el saldo ya cobrado: rechazar lo saca del conductor y vuelve al pasajero', async () => {
    const p = await viajeConSaldo();
    const antes = await p.dinero();
    expect((await p.c.paso(p.id, 'iniciar', { conPasajero: true })).estado).toBe(200);
    await p.e.m.DB.prepare(
      "UPDATE viajes SET distancia_m_real = 9000, iniciado_en = datetime('now', '-25 minutes') WHERE operacion_id = ?",
    )
      .bind(p.id)
      .run();
    expect((await p.c.paso(p.id, 'terminar')).datos.cobroEnRevision).toBe(false);
    expect((await p.dinero()).ganancias).toBe(p.total);
    expect(
      (await p.pasajero('POST', `/datos/viajes/${p.id}/no-estoy-en-el-vehiculo`, {})).estado,
    ).toBe(200);
    expect((await cobrosEnRevision(p.e.m.DB))[0]).toMatchObject({
      estado: 'pendiente',
      yaCobrado: true,
      partes: { saldo: p.total, enMano: 0 },
    });
    expect((await p.resolver(false)).estado).toBe(200);
    expect(await p.dinero()).toEqual({
      pasajero: CARGA,
      ganancias: 0,
      apartado: 0,
      prepago: antes.prepago + antes.apartado,
      gastoDivoox: 0,
    });
    expect(await p.uso()).toEqual({ estado: 'liberado', monto: 0 });
    expect(await saludSaldoClientes(p.e.m.DB)).toBe('ok');
    // En su billetera se llama por su nombre, no «ajuste».
    const { movimientos } = (await p.c.yo('GET', '/datos/billetera')).datos;
    expect(movimientos.find((x: { monto: number }) => x.monto < 0)).toMatchObject({
      origen: 'cobro_rechazado',
      monto: -p.total,
    });
  });
});

import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrirCaracas, conductorListoVe, escenarioVe, pedirMotoVe } from './pruebas/motoVe';
import { pagarMetas } from './metasBono';

/**
 * 0.5b-3 (30 nov 2026) — todos los países. El equipo arma un bono por meta; el conductor ve su avance
 * y, al cumplirla, el bono entra solo a su saldo: una vez, dentro del presupuesto y del cupo.
 * Comprobado en ROJO: sin la condición del presupuesto paga de más; sin la clave primaria paga dos
 * veces; sin el objetivo paga a quien no cumplió.
 */
const fecha = (horas: number) =>
  new Date(Date.now() + horas * 3_600_000).toISOString().slice(0, 19).replace('T', ' ');

async function escenario(meta: Record<string, unknown> = {}) {
  const e = await escenarioVe();
  expect((await abrirCaracas(e)).estado).toBe(201);
  const c = await conductorListoVe(e, 100);
  const r = await e.m.llamar(
    'POST',
    '/datos/admin/saldo-regalos/metas',
    {
      nombre: 'Dos viajes hoy',
      zonaId: CCS.id,
      servicios: ['moto'],
      objetivo: 2,
      bono: 300,
      presupuesto: 300,
      topeGanadores: null,
      inicio: fecha(-1),
      fin: fecha(24),
      ...meta,
    },
    e.admin.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  const metaId = r.datos.id as string;
  /** Un viaje de moto terminado (la operación y el viaje, como los deja «terminar»). */
  let n = 0;
  const viajeTerminado = async () => {
    // Un pasajero distinto cada vez (uno no puede tener dos viajes a la vez).
    const quien =
      n++ === 0
        ? e.cliente
        : await e.m.cuenta('cliente', ['Luisa Ejemplo', 'Rosa Ejemplo', 'Marta Ejemplo'][n % 3]);
    const v = await pedirMotoVe({ ...e, cliente: quien }, 'efectivo');
    expect((await c.paso(v.id, 'aceptar')).estado).toBe(200);
    expect((await c.paso(v.id, 'llegue')).estado).toBe(200);
    const pin = (await e.m.llamar('GET', '/datos/viajes/actual', undefined, quien.token)).datos
      .viaje.pin as string;
    expect((await c.paso(v.id, 'iniciar', { pin })).estado).toBe(200);
    await c.yo('POST', '/datos/repartidor/ubicacion', { lat: 10.4806, lng: -66.8406 });
    const t = await c.paso(v.id, 'terminar');
    expect(t.estado, JSON.stringify(t.datos)).toBe(200);
  };
  const saldoBono = async (id = c.rep.id) =>
    Number(
      (
        await e.m.DB.prepare(
          "SELECT COALESCE(SUM(monto), 0) AS s FROM libro WHERE cuenta_id = ? AND concepto = 'bono_meta'",
        )
          .bind(id)
          .first<{ s: number }>()
      )?.s,
    );
  return { e, c, metaId, viajeTerminado, saldoBono };
}

describe('0.5b-3 · bonos por meta', () => {
  it('el conductor ve su avance y, al cumplir, el bono entra solo a su saldo, una sola vez', async () => {
    const { e, c, viajeTerminado, saldoBono } = await escenario();
    await viajeTerminado();
    const antes = (await c.yo('GET', '/datos/repartidor/metas')).datos.metas;
    expect(antes[0]).toMatchObject({
      nombre: 'Dos viajes hoy',
      objetivo: 2,
      hechos: 1,
      cobrado: false,
    });
    expect(await pagarMetas(undefined, e.m.DB)).toBe(0);
    await viajeTerminado();
    expect(await pagarMetas(undefined, e.m.DB)).toBe(1);
    expect(await pagarMetas(undefined, e.m.DB)).toBe(0);
    expect(await saldoBono()).toBe(300);
    const despues = (await c.yo('GET', '/datos/repartidor/metas')).datos.metas;
    expect(despues[0]).toMatchObject({ hechos: 2, cobrado: true });
  });

  it('el presupuesto manda: sin lugar en el presupuesto no se paga y Driver dice que se agotó', async () => {
    const { e, c, metaId, viajeTerminado, saldoBono } = await escenario({ objetivo: 1 });
    // Otro conductor ya se llevó todo el presupuesto.
    const otro = await e.m.cuenta('repartidor', 'Otro Conductor');
    await e.m.DB.prepare(
      'INSERT INTO metas_bono_premios (meta_id, conductor_id, monto) VALUES (?, ?, 300)',
    )
      .bind(metaId, otro.id)
      .run();
    await viajeTerminado();
    expect(await pagarMetas(undefined, e.m.DB)).toBe(0);
    expect(await saldoBono()).toBe(0);
    expect((await c.yo('GET', '/datos/repartidor/metas')).datos.metas[0]).toMatchObject({
      agotada: true,
      cobrado: false,
    });
  });

  it('el panel valida la meta y solo alguien con alcance la arma; pausada no paga', async () => {
    const { e, metaId, viajeTerminado, saldoBono } = await escenario({ objetivo: 1 });
    const mal = await e.m.llamar(
      'POST',
      '/datos/admin/saldo-regalos/metas',
      {
        nombre: 'Mal',
        zonaId: CCS.id,
        servicios: ['moto'],
        objetivo: 1,
        bono: 900,
        presupuesto: 300,
        topeGanadores: null,
        inicio: fecha(1),
        fin: fecha(-1),
      },
      e.admin.token,
    );
    expect([400, 422]).toContain(mal.estado);
    const conductor = await e.m.cuenta('repartidor', 'No Es Del Equipo');
    expect(
      (await e.m.llamar('GET', '/datos/admin/saldo-regalos/metas', undefined, conductor.token))
        .estado,
    ).toBe(403);
    await e.m.llamar(
      'POST',
      `/datos/admin/saldo-regalos/metas/${metaId}/activa`,
      { activa: false },
      e.admin.token,
    );
    await viajeTerminado();
    expect(await pagarMetas(undefined, e.m.DB)).toBe(0);
    expect(await saldoBono()).toBe(0);
    const lista = await e.m.llamar(
      'GET',
      '/datos/admin/saldo-regalos/metas',
      undefined,
      e.admin.token,
    );
    expect(lista.datos.metas[0]).toMatchObject({ activa: false, dado: 0, ganadores: 0 });
  });
});

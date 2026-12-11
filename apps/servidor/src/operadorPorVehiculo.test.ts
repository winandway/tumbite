import { describe, expect, it } from 'vitest';
import { PIN_PRUEBA, mundo } from './pruebas/agentesMundo';

/**
 * C-GERENTE-POR-CIUDAD (11 dic 2026, orden de Richard) — todos los países. Cada Gerente de Operaciones
 * es de un tipo de vehículo (moto, carro o camión): vende saldo a los conductores de SU tipo de la
 * ciudad, sin código. El Gerente de Zona vende a todos.
 */
const TEL = '0414-9990022';

async function escenario() {
  const m = await mundo();
  expect((await m.ciudad()).estado).toBe(200);
  const a = await m.agente('José Martínez');
  const moto = await m.conductor('Luis Moto', 40_000);
  const carro = await m.conductor('Pedro Carro', 40_000);
  const ficha = (id: string, tipo: string, carroceria: string, n: number) =>
    m.DB.prepare(
      "INSERT INTO vehiculos (id, conductor_id, tipo, carroceria, placa, estado) VALUES (?, ?, ?, ?, ?, 'aprobado')",
    )
      .bind(`v${n}`, id, tipo, carroceria, `AA00${n}`)
      .run();
  await ficha(moto.id, 'moto', 'auto', 1);
  await ficha(carro.id, 'carro', 'auto', 2);
  const lista = await m.como(a.cookie, 'GET', 'operations');
  const alta = await m.como(a.cookie, 'POST', 'operations', {
    nombre: 'Rubén Operador',
    telefono: TEL,
    zonaId: lista.datos.ciudades[0].id,
    vehiculo: 'moto',
    pin: PIN_PRUEBA,
  });
  expect(alta.estado, JSON.stringify(alta.datos)).toBe(201);
  const r = await m.e.m.llamar('POST', '/datos/agent/login/phone', { telefono: TEL });
  const v = await m.e.m.llamar(
    'POST',
    '/datos/agent/verify',
    { codigo: r.datos.codigoPrueba },
    undefined,
    { cookie: m.galleta(r.res) },
  );
  return { m, a, moto, carro, op: m.galleta(v.res), opId: alta.datos.id as string };
}

describe('C-GERENTE-POR-CIUDAD · Gerente de Operaciones por tipo de vehículo', () => {
  it('el de motos encuentra a la moto y no al carro; el Gerente de Zona encuentra a los dos', async () => {
    const { m, a, moto, carro, op } = await escenario();
    const si = await m.como(op, 'POST', 'drivers/find', { telefono: moto.telefono });
    expect(si.estado, JSON.stringify(si.datos)).toBe(200);
    const no = await m.como(op, 'POST', 'drivers/find', { telefono: carro.telefono });
    expect(no.estado).toBe(404);
    expect(
      (await m.como(a.cookie, 'POST', 'drivers/find', { telefono: carro.telefono })).estado,
    ).toBe(200);
  });

  it('queda anotado su tipo y el Gerente lo puede cambiar', async () => {
    const { m, a, carro, opId } = await escenario();
    const antes = await m.como(a.cookie, 'GET', 'operations');
    expect(antes.datos.personas[0].vehiculo).toBe('moto');
    const r = await m.como(a.cookie, 'PATCH', `operations/${opId}`, {
      vehiculo: 'carro',
      pin: PIN_PRUEBA,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.personas[0].vehiculo).toBe('carro');
    expect(carro.id).toBeTruthy();
  });
});

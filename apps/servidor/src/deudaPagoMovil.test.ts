import { describe, expect, it } from 'vitest';
import {
  abrirCaracas,
  cargarPagoMovilVe,
  conductorListoVe,
  escenarioVe,
  pedirMotoVe,
} from './pruebas/motoVe';
import { cargarSaldoCliente, cobrarDeudasConSaldo } from './saldoCliente';

/**
 * C-DEUDA-SOLO-SI-LA-RECIBE (26 dic 2026, Gerencia; lo halló el tesorero) — todos los países con pago
 * a celular (Venezuela: Pago Móvil; Perú: Yape y Plin). Una cancelación anterior del pasajero se le
 * descontaba al conductor al terminar un viaje por pago móvil, aunque él hubiera confirmado un monto
 * sin la deuda (la deuda se sumaba después, al terminar) o hubiera reportado que el pago no le llegó.
 * Con pago a celular el conductor confirma el precio del viaje, no la deuda: la deuda no se marca
 * cobrada ni se le descuenta. C-DEUDA-NUNCA-AL-CONDUCTOR (31 dic 2026): en efectivo tampoco; se paga
 * del Saldo Divoox del pasajero.
 */
type E = Awaited<ReturnType<typeof escenarioVe>>;
type C = Awaited<ReturnType<typeof conductorListoVe>>;

async function listo() {
  const e = await escenarioVe();
  expect((await abrirCaracas(e)).estado).toBe(201);
  const c = await conductorListoVe(e, 2000);
  await cargarPagoMovilVe(c);
  return { e, c };
}

/** De aceptar a terminar; `enCurso` corre con el pasajero a bordo (ahí se confirma el pago móvil). */
async function completar(e: E, c: C, id: string, enCurso?: () => Promise<void>) {
  expect((await c.paso(id, 'aceptar')).estado).toBe(200);
  expect((await c.paso(id, 'llegue')).estado).toBe(200);
  const pin = (await e.m.llamar('GET', `/datos/viajes/${id}`, undefined, e.cliente.token)).datos
    .viaje.pin;
  expect((await c.paso(id, 'iniciar', { pin })).estado).toBe(200);
  await enCurso?.();
  expect((await c.paso(id, 'terminar')).estado).toBe(200);
}

/** El pasajero queda debiendo 1,50 de una cancelación de un viaje anterior. */
async function conDeudaAnterior(e: E, c: C) {
  const viejo = await pedirMotoVe(e, 'efectivo');
  await completar(e, c, viejo.id);
  await e.m.DB.prepare(
    `INSERT INTO deudas_pasajero (id, cliente_id, operacion_id, motivo, monto, moneda)
     SELECT 'deuda-vieja', ?, ?, 'cancelacion', 150, q.moneda
       FROM viajes v JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id WHERE v.operacion_id = ?`,
  )
    .bind(e.cliente.id, viejo.id, viejo.id)
    .run();
}

const deuda = (e: E) =>
  e.m.DB.prepare("SELECT estado, cobrada_en FROM deudas_pasajero WHERE id = 'deuda-vieja'").first();
const descuentos = async (e: E, c: C) =>
  (
    await e.m.DB.prepare(
      "SELECT monto FROM movimientos WHERE usuario_id = ? AND referencia LIKE 'deuda-viaje:%'",
    )
      .bind(c.rep.id)
      .all<{ monto: number }>()
  ).results;
const totalDe = async (e: E, id: string) =>
  (
    await e.m.DB.prepare('SELECT total_final_centavos AS t FROM viajes WHERE operacion_id = ?')
      .bind(id)
      .first<{ t: number }>()
  )?.t;

describe('C-DEUDA-SOLO-SI-LA-RECIBE: la deuda anterior no se descuenta en un viaje por pago móvil', () => {
  it('el conductor confirmó el pago móvil antes de terminar (un monto sin la deuda): no se le descuenta', async () => {
    const { e, c } = await listo();
    await conDeudaAnterior(e, c);
    const v = await pedirMotoVe(e, 'pago_movil');
    await completar(e, c, v.id, async () => {
      expect((await c.paso(v.id, 'pago-movil', { recibido: true })).estado).toBe(200);
    });
    // Lo que confirmó es el precio del viaje, sin la deuda.
    expect(
      await e.m.DB.prepare('SELECT estado, monto FROM viajes_pago_movil WHERE operacion_id = ?')
        .bind(v.id)
        .first(),
    ).toEqual({ estado: 'recibido', monto: v.total });
    expect(await totalDe(e, v.id)).toBe(v.total);
    expect(await deuda(e)).toEqual({ estado: 'pendiente', cobrada_en: null });
    expect(await descuentos(e, c)).toEqual([]);
  });

  it('el conductor reportó que el pago móvil no le llegó: la deuda no se le descuenta', async () => {
    const { e, c } = await listo();
    await conDeudaAnterior(e, c);
    const v = await pedirMotoVe(e, 'pago_movil');
    await completar(e, c, v.id, async () => {
      expect((await c.paso(v.id, 'pago-movil', { recibido: false })).estado).toBe(200);
    });
    expect(await totalDe(e, v.id)).toBe(v.total);
    expect(await deuda(e)).toEqual({ estado: 'pendiente', cobrada_en: null });
    expect(await descuentos(e, c)).toEqual([]);
  });

  it('sin ninguna confirmación del conductor tampoco se le descuenta', async () => {
    const { e, c } = await listo();
    await conDeudaAnterior(e, c);
    const v = await pedirMotoVe(e, 'pago_movil');
    await completar(e, c, v.id);
    expect(await deuda(e)).toEqual({ estado: 'pendiente', cobrada_en: null });
    expect(await descuentos(e, c)).toEqual([]);
  });

  // C-DEUDA-NUNCA-AL-CONDUCTOR (31 dic 2026, Richard): el conductor acepta y ve el precio del viaje; la
  // deuda aparecía al terminar y se le descontaba aunque hubiera cobrado solo lo que la app mostraba.
  it('en efectivo tampoco: el conductor cobra el precio que vio y la deuda no se le descuenta', async () => {
    const { e, c } = await listo();
    await conDeudaAnterior(e, c);
    const v = await pedirMotoVe(e, 'efectivo');
    await completar(e, c, v.id);
    expect(await totalDe(e, v.id)).toBe(v.total);
    expect(await deuda(e)).toEqual({ estado: 'pendiente', cobrada_en: null });
    expect(await descuentos(e, c)).toEqual([]);
    // Divoox tampoco anota como recuperado un dinero que nadie pagó.
    expect(
      await e.m.DB.prepare(
        "SELECT COUNT(*) AS n FROM libro WHERE concepto = 'cancelacion_recuperada'",
      ).first(),
    ).toEqual({ n: 0 });
  });

  it('la deuda que quedó pendiente se paga del Saldo Divoox del pasajero, una sola vez', async () => {
    const { e, c } = await listo();
    await conDeudaAnterior(e, c);
    const v = await pedirMotoVe(e, 'efectivo');
    await completar(e, c, v.id);
    await cargarSaldoCliente(undefined, e.m.DB, {
      clienteId: e.cliente.id,
      monto: 500,
      motivo: 'prepago',
      nota: '',
      comprobante: 'REF-1234',
      autorId: e.cliente.id,
      idempotencia: 'recarga-prueba',
      sinAviso: true,
    });
    await cobrarDeudasConSaldo(e.m.DB, e.cliente.id);
    expect(await deuda(e)).toEqual({ estado: 'cobrada', cobrada_en: 'saldo' });
    expect(await cobrarDeudasConSaldo(e.m.DB, e.cliente.id)).toBe(0);
    expect(await descuentos(e, c)).toEqual([]);
  });
});

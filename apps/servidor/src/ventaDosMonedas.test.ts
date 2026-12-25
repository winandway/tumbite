import { describe, expect, it } from 'vitest';
import { equivalenteLocal } from '@tumbite/compartido';
import { billeteraVentas, ventaCuadra } from './billeteraVentas';
import { mundo } from './pruebas/agentesMundo';

/**
 * C-VENTA-MINIMA-GERENTE, C-VENTA-DOS-MONEDAS y C-BILLETERA-GERENTE (13 dic 2026, Richard por
 * Gerencia) — Venezuela. La venta mínima del Gerente es de 2 dólares en todas las ciudades (se cambia en
 * el ajuste de la ciudad); en cada venta el Gerente dice si cobró en dólares o en bolívares (en
 * bolívares queda la tasa BCV y los bolívares exactos); y su billetera dice cuánto tiene en cada moneda,
 * cuadrando con el libro.
 */
const TASA = 400;

async function listo() {
  const m = await mundo();
  await m.DB.prepare(
    `INSERT INTO tasas_cambio (pais, fecha, fuente, tasa) VALUES ('VE', date('now', '-4 hours'), 'bcv', ${TASA})`,
  ).run();
  expect((await m.ciudad()).estado).toBe(200);
  const a = await m.agente('Gerente De Ejemplo');
  expect((await m.fondo(a.id, 20_000, 'ZELLE-0003')).estado).toBe(200);
  const c = await m.conductor('Conductor De Ejemplo');
  let n = 0;
  const vender = async (monto: number, extra: Record<string, unknown> = {}) => {
    expect((await m.como(a.cookie, 'POST', 'drivers/find', { telefono: c.telefono })).estado).toBe(
      200,
    );
    return m.como(a.cookie, 'POST', 'sales', {
      conductorId: c.id,
      monto,
      idem: `dos-monedas-${++n}-${Math.random().toString(36).slice(2, 8)}`,
      ...extra,
    });
  };
  return { m, a, c, vender };
}

describe('C-VENTA-MINIMA-GERENTE: 2 dólares en todas las ciudades', () => {
  it('2 dólares pasan y 1,99 se rechaza con el mensaje claro', async () => {
    const p = await listo();
    expect((await p.vender(200)).estado).toBe(201);
    const r = await p.vender(199);
    expect(r.estado).toBe(409);
    expect(r.datos.error).toBe('The minimum top-up in your city is 2 dollars.');
    expect((await p.m.como(p.a.cookie, 'GET', 'me')).datos.agente.ventaMinima).toBe(200);
  });

  it('el equipo la cambia en el ajuste de la ciudad, y vacío vuelve a la de fábrica', async () => {
    const p = await listo();
    expect((await p.m.ciudad({ ventaMinima: 500 })).estado).toBe(200);
    expect((await p.vender(400)).estado).toBe(409);
    expect((await p.vender(500)).estado).toBe(201);
    // Guardar la ciudad sin el campo no la toca.
    expect((await p.m.ciudad({})).estado).toBe(200);
    expect((await p.vender(400)).estado).toBe(409);
    expect((await p.m.ciudad({ ventaMinima: null })).estado).toBe(200);
    expect((await p.vender(200)).estado).toBe(201);
    // Nunca menos de 1 dólar.
    expect((await p.m.ciudad({ ventaMinima: 50 })).estado).toBe(400);
  });

  it('no toca el mínimo del cobro en efectivo del conductor', async () => {
    const p = await listo();
    expect((await p.m.ciudad({ ventaMinima: 300 })).estado).toBe(200);
    const f = await p.m.DB.prepare(
      'SELECT minimo, venta_minima FROM agentes_ciudad LIMIT 1',
    ).first<{ minimo: number; venta_minima: number }>();
    expect(f).toEqual({ minimo: 500, venta_minima: 300 });
  });
});

describe('C-VENTA-DOS-MONEDAS: cada venta en dólares o en bolívares', () => {
  it('en bolívares guarda la tasa BCV y los bolívares exactos; en dólares, nada de eso', async () => {
    const p = await listo();
    const bs = await p.vender(500, { cobradoEn: 'VES', medio: 'pago_movil' });
    expect(bs.estado).toBe(201);
    expect(bs.datos.recibo.pagaEn).toBe('VES');
    expect(bs.datos.recibo.refTasa).toBe(TASA);
    expect(bs.datos.recibo.refMonto).toBe(equivalenteLocal(500, TASA));
    const usd = await p.vender(300, { cobradoEn: 'USD' });
    expect(usd.datos.recibo.pagaEn).toBe('USD');
    expect(usd.datos.recibo.refMonto).toBeNull();
    const filas = await p.m.DB.prepare(
      'SELECT paga_en, medio, ref_monto FROM ventas_saldo_agente ORDER BY monto DESC',
    ).all<{ paga_en: string; medio: string; ref_monto: number | null }>();
    expect(filas.results).toEqual([
      { paga_en: 'VES', medio: 'pago_movil', ref_monto: 200_000 },
      { paga_en: 'USD', medio: 'efectivo', ref_monto: null },
    ]);
  });

  it('sin decir la moneda, la de su ciudad (como antes)', async () => {
    const p = await listo();
    expect((await p.vender(300)).datos.recibo.pagaEn).toBe('USD');
  });
});

describe('C-BILLETERA-GERENTE: la billetera en dos monedas cuadra con el libro', () => {
  it('cobrado, entregado y en su poder por moneda, venta por venta, en su panel y en el del equipo', async () => {
    const p = await listo();
    await p.vender(500, { cobradoEn: 'VES', medio: 'pago_movil' });
    await p.vender(300, { cobradoEn: 'USD' });
    const caja = await p.m.como(p.a.cookie, 'GET', 'cash');
    const b = caja.datos.billetera;
    expect(b.cobrado).toEqual({ usd: 300, bs: 200_000, usdDeBs: 500, ventas: 2 });
    expect(b.enSuPoder).toEqual({ usd: 300, bs: 200_000 });
    expect(b.debe).toBe(800);
    expect(b.cuadre).toMatchObject({ ventasUsd: 800, libroUsd: 800, cuadra: true });
    expect(b.movimientos).toHaveLength(2);
    expect(b.movimientos.find((x: { moneda: string }) => x.moneda === 'VES')).toMatchObject({
      bs: 200_000,
      tasa: TASA,
      medio: 'pago_movil',
    });
    const ficha = await p.m.admin('GET', `agentes/${p.a.id}`);
    expect(ficha.datos.billetera.cuadre.cuadra).toBe(true);
  });

  it('una venta cuyos bolívares no son sus dólares por su tasa NO cuadra (y dice cuál)', async () => {
    const p = await listo();
    const r = await p.vender(500, { cobradoEn: 'VES' });
    await p.m.DB.prepare('UPDATE ventas_saldo_agente SET ref_monto = ref_monto + 1 WHERE id = ?')
      .bind(r.datos.recibo.ventaId)
      .run();
    const b = await billeteraVentas(p.m.DB, p.a.id);
    expect(b.cuadre.cuadra).toBe(false);
    expect(b.cuadre.descuadradas).toEqual([r.datos.recibo.ventaId]);
  });

  it('C-RECARGA-MONTO-RECIBIDO: la venta de una recarga cuadra solo si lo recibido da exactamente ese saldo', () => {
    const v = { monto: 210, paga_en: 'VES', ref_tasa: 948.9664, ref_monto: 200_000 };
    expect(ventaCuadra({ ...v, recibido: 200_000 })).toBe(true);
    for (const monto of [209, 211, 300])
      expect(ventaCuadra({ ...v, monto, recibido: 200_000 })).toBe(false);
    expect(ventaCuadra({ ...v, recibido: 199_999 })).toBe(false);
    // Sin recarga rige la igualdad exacta de siempre.
    expect(ventaCuadra(v)).toBe(false);
  });

  it('una venta que el libro no anotó igual NO cuadra', async () => {
    const p = await listo();
    await p.vender(500, { cobradoEn: 'USD' });
    await p.m.DB.prepare(
      "UPDATE agente_libro SET monto = monto - 1 WHERE concepto = 'venta_saldo' AND agente_id = ?",
    )
      .bind(p.a.id)
      .run();
    expect((await billeteraVentas(p.m.DB, p.a.id)).cuadre.cuadra).toBe(false);
  });

  it('la regla del cuadre por venta', () => {
    expect(ventaCuadra({ monto: 500, paga_en: 'VES', ref_tasa: 400, ref_monto: 200_000 })).toBe(
      true,
    );
    expect(ventaCuadra({ monto: 500, paga_en: 'VES', ref_tasa: 400, ref_monto: 199_999 })).toBe(
      false,
    );
    expect(ventaCuadra({ monto: 500, paga_en: 'VES', ref_tasa: null, ref_monto: 200_000 })).toBe(
      false,
    );
    expect(ventaCuadra({ monto: 500, paga_en: 'USD', ref_tasa: null, ref_monto: null })).toBe(true);
  });
});

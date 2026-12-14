import { describe, expect, it } from 'vitest';
import { FOTO_PRUEBA } from './pruebas/ayuda';
import { mundo } from './pruebas/agentesMundo';

/**
 * C-GERENTE-DOS-CAJAS (8 dic 2026, orden de Richard) — Venezuela. El Gerente de Zona tiene dos cajas,
 * cada una en su moneda:
 * 1. «Fondo para pagar (Bs.)»: se carga en bolívares tal cual; cada pago a un conductor resta los
 *    bolívares de su ganancia en dólares a la tasa BCV del día del pago. Ejemplo de Richard: tenía
 *    47.500, paga 7.000 y le quedan 40.500.
 * 2. «Saldo para vender (USD)»: se carga en dólares y se ve en dólares.
 * Comprobado en ROJO: con la caja de antes, los 47.500 Bs se convertían a dólares al cargarlos.
 */

type M = Awaited<ReturnType<typeof mundo>>;
const PM = { banco: '0102', cedula: 'V-12345678', telefono: '0414-0000001' };

async function conTasa(tasa = 1_000) {
  const m = await mundo();
  await m.DB.prepare(
    "INSERT INTO tasas_cambio (pais, fecha, fuente, tasa) VALUES ('VE', date('now', '-4 hours'), 'bcv', ?)",
  )
    .bind(tasa)
    .run();
  await m.ciudad({ pagaEn: 'VES' });
  const a = await m.agente('Gerente de Ejemplo');
  return { m, a };
}

async function captura(m: M, agenteId: string) {
  const res = await m.e.m.crudo(`/datos/admin/agentes/${agenteId}/captura`, {
    method: 'POST',
    headers: { authorization: `Bearer ${m.e.admin.token}`, 'content-type': 'image/webp' },
    body: FOTO_PRUEBA as BodyInit,
  });
  return ((await res.json()) as { captura: string }).captura;
}

/** El conductor pide su retiro por pago móvil y el Gerente lo paga con una captura que cuadra. */
async function pagarRetiro(m: M, a: { cookie: string }, usd: number, bs: number) {
  const c = await m.conductor('Carlos Rojas', usd + 1_000);
  const p = await m.e.m.llamar(
    'POST',
    '/datos/repartidor/retiro-pago-movil',
    { monto: usd, ...PM },
    c.token,
  );
  expect(p.estado, JSON.stringify(p.datos)).toBe(201);
  const id = p.datos.retiro.id as string;
  const s = await m.e.m.crudo(`/datos/agent/withdrawals/${id}/proof`, {
    method: 'POST',
    headers: { cookie: a.cookie, 'content-type': 'image/webp', 'cf-connecting-ip': '10.9.9.9' },
    body: FOTO_PRUEBA as BodyInit,
  });
  const subida = (await s.json()) as { captura: string };
  const r = await m.como(a.cookie, 'POST', `withdrawals/${id}/pay`, {
    montoCaptura: bs,
    captura: subida.captura,
    referencia: '00038906',
  });
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
}

describe('C-GERENTE-DOS-CAJAS: fondo para pagar en bolívares y saldo para vender en dólares', () => {
  it('ejemplo 1: carga 47.500 Bs tal cual; paga 7.000 Bs (7 USD a 1.000) y le quedan 40.500 Bs', async () => {
    const { m, a } = await conTasa(1_000);
    const r = await m.admin('POST', `agentes/${a.id}/libro`, {
      concepto: 'fondo',
      caja: 'pagar',
      bolivares: 4_750_000,
      comprobante: '000038905',
      captura: await captura(m, a.id),
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.fondoBs.disponible).toBe(4_750_000);
    // No se convirtió a dólares: el saldo para vender sigue en cero.
    expect(r.datos.agente.fondo).toBe(0);

    await pagarRetiro(m, a, 700, 700_000);
    const caja = (await m.admin('GET', `agentes/${a.id}/caja`)).datos;
    expect(caja.fondoBs).toMatchObject({
      cargado: 4_750_000,
      pagado: 700_000,
      disponible: 4_050_000,
    });
    // El libro muestra el pago con su tasa.
    expect(caja.fondoBs.movimientos[0]).toMatchObject({
      tipo: 'pago_retiro',
      bs: -700_000,
      usd: 700,
      tasa: 1_000,
    });
    // El Gerente lo ve en bolívares en su panel.
    const yo = await m.como(a.cookie, 'GET', 'me');
    expect(yo.datos.agente.fondoBs).toMatchObject({ disponible: 4_050_000 });
    // C-DOS-CAJAS-VISIBLES: la tabla «Saldo de Gerentes de Zona» trae las dos cajas, cada una aparte.
    const lista = (await m.admin('GET', 'agentes')).datos.agentes as {
      id: string;
      fondo: number;
      fondoBs: number | null;
    }[];
    expect(lista.find((x) => x.id === a.id)).toMatchObject({ fondo: 0, fondoBs: 4_050_000 });
  });

  it('el comprobante no se repite y la carga en bolívares exige captura', async () => {
    const { m, a } = await conTasa();
    const sin = await m.admin('POST', `agentes/${a.id}/libro`, {
      concepto: 'fondo',
      bolivares: 100_000,
      comprobante: '000038905',
    });
    expect(sin.estado).toBe(422);
    const una = { concepto: 'fondo', bolivares: 100_000, comprobante: '000038905' };
    expect(
      (await m.admin('POST', `agentes/${a.id}/libro`, { ...una, captura: await captura(m, a.id) }))
        .estado,
    ).toBe(200);
    expect(
      (await m.admin('POST', `agentes/${a.id}/libro`, { ...una, captura: await captura(m, a.id) }))
        .estado,
    ).toBe(409);
  });

  it('ejemplo 2: el saldo para vender se carga y se ve en dólares; 10 USD se cobran a la tasa del día', async () => {
    const { m, a } = await conTasa(1_000);
    const r = await m.admin('POST', `agentes/${a.id}/libro`, {
      concepto: 'fondo',
      caja: 'vender',
      monto: 10_000,
      comprobante: 'ZELLE-001',
      captura: await captura(m, a.id),
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.agente.fondo).toBe(10_000);
    const caja = (await m.admin('GET', `agentes/${a.id}/caja`)).datos;
    expect(caja.saldoVender).toMatchObject({ disponible: 10_000, moneda: 'USD' });
    expect(caja.fondoBs.disponible).toBe(0);
    // 10 USD a 1.000 = 10.000 Bs hoy; mañana a 1.300 = 13.000 Bs: el dólar no se devalúa.
    const yo = await m.como(a.cookie, 'GET', 'me');
    expect(yo.datos.agente.tasa).toMatchObject({ tasa: 1_000 });
    expect(Math.round(1_000 * yo.datos.agente.tasa.tasa)).toBe(1_000_000);
  });
});

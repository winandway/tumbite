import { describe, expect, it } from 'vitest';
import { saludAgentes } from './agentes';
import { mundo } from './pruebas/agentesMundo';

/**
 * C-COBRO-BS-SIN-DOLARES (11 dic 2026) — Venezuela. El Gerente de Zona de Ciudad Guayana tenía fondo en
 * bolívares y 0 de «saldo para vender» en dólares: «Pagar» salía bloqueado y la pantalla del cobro
 * decía que no alcanzaba, con un conductor esperando. Un cobro en bolívares mira SOLO el fondo en
 * bolívares. Comprobado en ROJO con el código de antes (miraba el fondo en dólares).
 */

const TASA = 938.4037;

async function caso(bolivares: number) {
  const m = await mundo();
  await m.DB.prepare(
    "INSERT INTO tasas_cambio (pais, fecha, fuente, tasa) VALUES ('VE', date('now', '-4 hours'), 'bcv', ?)",
  )
    .bind(TASA)
    .run();
  expect((await m.ciudad({ pagaEn: 'VES', minimo: 100 })).estado).toBe(200);
  const a = await m.agente('Gerente de Ejemplo');
  if (bolivares) {
    const r = await m.admin('POST', `agentes/${a.id}/libro`, {
      concepto: 'fondo',
      caja: 'pagar',
      bolivares,
      comprobante: '000038905',
      captura: await m.capturaFondo(a.id),
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  }
  const c = await m.conductor('Carlos Rojas', 2_000);
  const p = await m.pedir(c.token, 1_400);
  expect(p.estado, JSON.stringify(p.datos)).toBe(201);
  const cobro = p.datos.cobro as { id: string; codigo: string; refMonto: number };
  const yo = async () => (await m.como(a.cookie, 'GET', 'me')).datos.agente;
  const ver = async () =>
    (await m.como(a.cookie, 'POST', 'payouts/lookup', { codigo: cobro.codigo })).datos.cobro;
  const pagar = () => m.como(a.cookie, 'POST', `payouts/${cobro.id}/pay`, { codigo: cobro.codigo });
  return { m, a, cobro, yo, ver, pagar };
}

describe('C-COBRO-BS-SIN-DOLARES: el Gerente paga en bolívares sin un dólar de saldo para vender', () => {
  it('el panel lo deja pagar, el cobro alcanza, paga y nada queda en negativo', async () => {
    const p = await caso(12_222_280);
    expect(await p.yo()).toMatchObject({ fondo: 0, hayFondo: true });
    expect(await p.ver()).toMatchObject({ alcanzaFondo: true, pasaTope: false });
    const pago = await p.pagar();
    expect(pago.estado, JSON.stringify(pago.datos)).toBe(200);
    // El recibo dice lo que queda en bolívares, no «$0.00» de un fondo que no se tocó.
    expect(pago.datos.recibo).toMatchObject({
      fondo: null,
      fondoBs: 12_222_280 - p.cobro.refMonto,
    });
    expect(await p.yo()).toMatchObject({
      fondo: 0,
      fondoBs: { disponible: 12_222_280 - p.cobro.refMonto },
    });
    expect(await saludAgentes(p.m.DB)).toBe('ok');
    // Nada de «fondo bajo, le quedan $0.00»: su saldo en dólares no es con lo que paga.
    const alertas = await p.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM agente_alertas WHERE agente_id = ? AND tipo = 'fondo_bajo' AND objeto = ''",
    )
      .bind(p.a.id)
      .first<{ n: number }>();
    expect(alertas?.n).toBe(0);
    const lista = (await p.m.admin('GET', `agentes/${p.a.id}`)).datos.agente;
    expect(lista).toMatchObject({ fondo: 0, fondoBajo: false });
  });

  it('con bolívares que no alcanzan: lo dice antes y no paga', async () => {
    const p = await caso(100_000);
    expect(await p.yo()).toMatchObject({ hayFondo: true });
    expect(await p.ver()).toMatchObject({ alcanzaFondo: false });
    const pago = await p.pagar();
    expect(pago.estado).toBe(409);
    expect(await p.ver()).toMatchObject({ alcanzaFondo: false });
  });

  it('sin bolívares no hay pago aunque tenga dólares para vender', async () => {
    const p = await caso(0);
    expect((await p.m.fondo(p.a.id, 10_000)).estado).toBe(200);
    expect(await p.yo()).toMatchObject({ fondo: 10_000, hayFondo: false });
    expect(await p.ver()).toMatchObject({ alcanzaFondo: false });
    expect((await p.pagar()).estado).toBe(409);
  });
});

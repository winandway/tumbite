import { describe, expect, it } from 'vitest';
import { FOTO_PRUEBA } from './pruebas/ayuda';
import { type Mundo, listoParaPagar, mundo } from './pruebas/agentesMundo';

/**
 * C-CAJA-EN-MANO-UNA-CAJA (23 dic 2026, Gerencia) — Venezuela (todo país donde el Gerente tiene dos
 * cajas). Cada pago baja UNA sola caja, la suya. Antes, en la caja del Gerente, «Debe tener en la mano»
 * (dólares) restaba TODO lo pagado válido, también lo que salió del fondo en bolívares: un retiro de
 * 2 USD pagado en bolívares bajaba bien el fondo (5.000 → 3.118,46 Bs) y además bajaba «en mano» de
 * 50 a 48 USD. Solo era un número en pantalla: el libro y el saldo para vender no se movían dos veces.
 * Ahora «en mano» resta solo lo pagado en dólares; lo pagado desde el fondo en bolívares se ve aparte.
 * Comprobado en ROJO: con la cuenta de antes, «en mano» quedaba en 43 USD en vez de 50.
 */

const PM = { banco: '0102', cedula: 'V-12345678', telefono: '0414-0000001' };

async function subirCaptura(m: Mundo, agenteId: string) {
  return (await m.capturaFondo(agenteId)) as string;
}

/** Un conductor pide su retiro por pago móvil y el Gerente lo paga con una captura que cuadra. */
async function pagarRetiro(m: Mundo, cookie: string, usd: number, bs: number) {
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
    headers: { cookie, 'content-type': 'image/webp', 'cf-connecting-ip': '10.9.9.7' },
    body: FOTO_PRUEBA as BodyInit,
  });
  const r = await m.como(cookie, 'POST', `withdrawals/${id}/pay`, {
    montoCaptura: bs,
    captura: ((await s.json()) as { captura: string }).captura,
    referencia: '00038906',
  });
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  expect(r.datos.retiro.estadoCaptura).toBe('coincide');
}

describe('C-CAJA-EN-MANO-UNA-CAJA: cada pago baja una sola caja', () => {
  it('Gerente de dos cajas: lo pagado en bolívares baja el fondo en Bs. y no «en mano» en dólares', async () => {
    const m = await mundo();
    await m.DB.prepare(
      "INSERT INTO tasas_cambio (pais, fecha, fuente, tasa) VALUES ('VE', date('now', '-4 hours'), 'bcv', 1000)",
    ).run();
    expect((await m.ciudad({ pagaEn: 'VES', minimo: 100 })).estado).toBe(200);
    const a = await m.agente('Gerente de Ejemplo');
    // Saldo para vender: 50 USD. Fondo para pagar: 10.000 Bs.
    expect(
      (
        await m.admin('POST', `agentes/${a.id}/libro`, {
          concepto: 'fondo',
          caja: 'vender',
          monto: 5_000,
          comprobante: 'ZELLE-0001',
          captura: await subirCaptura(m, a.id),
        })
      ).estado,
    ).toBe(200);
    expect(
      (
        await m.admin('POST', `agentes/${a.id}/libro`, {
          concepto: 'fondo',
          caja: 'pagar',
          bolivares: 1_000_000,
          comprobante: '000038905',
          captura: await subirCaptura(m, a.id),
        })
      ).estado,
    ).toBe(200);

    // Un retiro de 2 USD (2.000 Bs a 1.000) y un cobro en efectivo de 5 USD (5.000 Bs).
    await pagarRetiro(m, a.cookie, 200, 200_000);
    const d = await m.conductor('Luis Díaz', 2_000);
    const pedido = await m.pedir(d.token, 500);
    expect(pedido.estado, JSON.stringify(pedido.datos)).toBe(201);
    const cobro = pedido.datos.cobro as { id: string; codigo: string };
    const pago = await m.como(a.cookie, 'POST', `payouts/${cobro.id}/pay`, {
      codigo: cobro.codigo,
    });
    expect(pago.estado, JSON.stringify(pago.datos)).toBe(200);

    const caja = (await m.admin('GET', `agentes/${a.id}/caja`)).datos;
    // El fondo en bolívares baja una vez: 10.000 − 2.000 − 5.000 = 3.000 Bs.
    expect(caja.fondoBs).toMatchObject({ cargado: 1_000_000, disponible: 300_000 });
    // «En mano» en dólares no se mueve: ningún pago salió en dólares.
    expect(caja.totales).toMatchObject({
      enviado: 5_000,
      enMano: 5_000,
      pagadoValidoUsd: 0,
      pagadoValidoDesdeFondoBs: 700,
      // El total pagado válido no se pierde: es la suma de las dos cajas.
      pagadoValido: 700,
    });
    expect(caja.pagos.map((p: { monedaPago: string }) => p.monedaPago)).toEqual(['VES', 'VES']);
    // El saldo para vender tampoco se mueve dos veces.
    expect(caja.saldoVender.disponible).toBe(5_000);

    // Lo mismo ve el Gerente en su panel.
    const suyo = (await m.como(a.cookie, 'GET', 'withdrawals')).datos;
    expect(suyo.caja).toMatchObject({ enMano: 5_000, fondoBs: { disponible: 300_000 } });

    // El CSV: cada pago en su caja; las dos líneas suman el total de antes.
    const csv = await m.e.m.crudo(`/datos/admin/agentes/${a.id}/caja?formato=csv`, {
      headers: { authorization: `Bearer ${m.e.admin.token}` },
    });
    const texto = await csv.text();
    expect(texto).toContain('"Pagado a conductores en dólares, válido (USD)",0.00');
    expect(texto).toContain(
      '"Pagado a conductores desde el fondo en bolívares, válido (equivalente en USD)",7.00',
    );
    // El cobro en efectivo en bolívares dice los bolívares que salieron del fondo.
    expect(texto).toMatch(/Cobro en efectivo con código,[^\n]*,Luis Díaz,5\.00,5000\.00,/);
    expect(texto).toContain('Debe tener en la mano (USD),50.00');
  });

  it('Gerente de dos cajas con el fondo en bolívares gastado: sus dólares para vender no encienden la alerta de la caja', async () => {
    const m = await mundo();
    await m.DB.prepare(
      "INSERT INTO tasas_cambio (pais, fecha, fuente, tasa) VALUES ('VE', date('now', '-4 hours'), 'bcv', 1000)",
    ).run();
    expect((await m.ciudad({ pagaEn: 'VES', minimo: 100 })).estado).toBe(200);
    const a = await m.agente('Gerente de Ejemplo');
    for (const cuerpo of [
      { caja: 'vender', monto: 5_000, comprobante: 'ZELLE-0002' },
      { caja: 'pagar', bolivares: 200_000, comprobante: '000038907' },
    ])
      expect(
        (
          await m.admin('POST', `agentes/${a.id}/libro`, {
            concepto: 'fondo',
            ...cuerpo,
            captura: await subirCaptura(m, a.id),
          })
        ).estado,
      ).toBe(200);
    // Gasta todo el fondo en bolívares en un retiro y otro queda esperando más de 24 horas.
    await pagarRetiro(m, a.cookie, 200, 200_000);
    const c = await m.conductor('Ana Pérez', 2_000);
    const p = await m.e.m.llamar(
      'POST',
      '/datos/repartidor/retiro-pago-movil',
      { monto: 300, ...PM },
      c.token,
    );
    expect(p.estado, JSON.stringify(p.datos)).toBe(201);
    await m.DB.prepare(
      "UPDATE retiros_pago_movil SET creado_en = datetime('now', '-25 hours') WHERE id = ?",
    )
      .bind(p.datos.retiro.id)
      .run();
    const caja = (await m.admin('GET', `agentes/${a.id}/caja`)).datos;
    expect(caja.fondoBs.disponible).toBe(0);
    expect(caja.totales.enMano).toBe(5_000);
    // No tiene con qué pagar ese retiro: la alerta de «dinero en la mano» no sale (la falta de fondo
    // tiene su propio aviso, C-CAJA-SIN-NEGATIVO).
    expect(caja.alerta).toBe(false);
    expect((await m.admin('GET', 'agentes/caja/alertas')).datos.alertas).toHaveLength(0);
  });

  it('Gerente solo de dólares: «en mano» sigue igual que antes (enviado − pagado)', async () => {
    const m = await mundo();
    const { a, cobro } = await listoParaPagar(m);
    expect((await m.fondo(a.id, 5_000, 'TRF-SOLO-USD')).estado).toBe(200);
    const pago = await m.como(a.cookie, 'POST', `payouts/${cobro.id}/pay`, {
      codigo: cobro.codigo,
    });
    expect(pago.estado, JSON.stringify(pago.datos)).toBe(200);
    const caja = (await m.admin('GET', `agentes/${a.id}/caja`)).datos;
    expect(caja.pagos[0]).toMatchObject({ tipo: 'efectivo', monedaPago: 'USD' });
    expect(caja.totales).toMatchObject({
      enviado: 5_000,
      pagadoValido: 2_000,
      pagadoValidoUsd: 2_000,
      pagadoValidoDesdeFondoBs: 0,
      enMano: 3_000,
    });
    expect((await m.como(a.cookie, 'GET', 'withdrawals')).datos.caja).toMatchObject({
      enMano: 3_000,
    });
  });
});

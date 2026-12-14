import { describe, expect, it } from 'vitest';
import { historialAgente } from './agentes';
import { cortesLocales } from './agentesCaja';
import { saldoLibro } from './internacional/libro';
import { PIN_PRUEBA, mundo } from './pruebas/agentesMundo';
import { EL_VIGIA } from './pruebas/comidaVe';
import { bonoPorCarga } from './saldoPrepagoGerente';

/**
 * C-SALDO-PREPAGO-GERENTE (8 dic 2026, orden de Richard, parte 2 de C-GERENTE-DOS-CAJAS) — Venezuela.
 * Donde se paga en bolívares, el «Saldo para vender (USD)» es prepago: cada venta lo baja y no deja
 * deuda. Su comisión va como diga el ajuste de la ciudad: a) sumada a su saldo cada lunes (de
 * fábrica), b) aparte, c) como descuento al cargar.
 * Comprobado en ROJO: con la venta de antes, vender 10 USD subía la deuda y no tocaba su saldo.
 */

async function listo(cuerpoCiudad: Record<string, unknown> = {}, fondo = 10_000) {
  const m = await mundo();
  await m.DB.prepare(
    "INSERT INTO tasas_cambio (pais, fecha, fuente, tasa) VALUES ('VE', date('now', '-4 hours'), 'bcv', 1000)",
  ).run();
  expect((await m.ciudad({ pagaEn: 'VES', minimo: 100, ...cuerpoCiudad })).estado).toBe(200);
  const a = await m.agente('Gerente de Ejemplo');
  if (fondo) expect((await m.fondo(a.id, fondo, 'ZELLE-0001')).estado).toBe(200);
  const c = await m.conductor('Carlos Rojas');
  expect((await m.como(a.cookie, 'POST', 'drivers/find', { telefono: c.telefono })).estado).toBe(
    200,
  );
  let n = 0;
  const vender = (monto: number) =>
    m.como(a.cookie, 'POST', 'sales', {
      conductorId: c.id,
      monto,
      idem: `prepago-${++n}-${Math.random().toString(36).slice(2, 8)}`,
    });
  const cuenta = async (cuenta: 'fondo' | 'deuda') =>
    Number(
      (
        await m.DB.prepare(
          'SELECT COALESCE(SUM(monto), 0) AS s FROM agente_libro WHERE agente_id = ? AND cuenta = ?',
        )
          .bind(a.id, cuenta)
          .first<{ s: number }>()
      )?.s ?? 0,
    );
  /** Pasa las ventas a la semana pasada y pide la caja: ahí nace la liquidación. */
  const liquidar = async () => {
    const tz = (
      await m.DB.prepare('SELECT zona_horaria FROM zonas WHERE id = ?')
        .bind(EL_VIGIA.id)
        .first<{ zona_horaria: string }>()
    )?.zona_horaria as string;
    await m.DB.prepare("UPDATE ventas_saldo_agente SET creado_en = datetime(?, '+1 hour')")
      .bind(cortesLocales(tz).semanaPasada.desde)
      .run();
    return (await m.como(a.cookie, 'GET', 'cash')).datos.liquidaciones as {
      comision: number;
      aLiquidar: number;
      estado: string;
      referencia: string | null;
    }[];
  };
  return { m, a, c, vender, cuenta, liquidar };
}

describe('C-SALDO-PREPAGO-GERENTE: el saldo para vender es prepago', () => {
  it('vender 10 USD le saca 10 USD de su saldo y no deja deuda; sin saldo no vende; anular lo devuelve', async () => {
    const p = await listo();
    const v = await p.vender(1_000);
    expect(v.estado, JSON.stringify(v.datos)).toBe(201);
    expect(await p.cuenta('fondo')).toBe(9_000);
    expect(await p.cuenta('deuda')).toBe(0);
    // Su historial muestra la venta, no las filas internas que compensan la deuda.
    const hist = await historialAgente(p.m.DB, p.a.id);
    expect(hist.some((h) => h.concepto === 'venta_prepagada')).toBe(false);
    expect(hist.filter((h) => h.tipo === 'venta')).toHaveLength(1);
    // El conductor recibió sus 10 USD.
    expect(await saldoLibro(p.m.DB, p.c.id, 'prepago', 'VE', 'USD')).toBe(1_000);
    // Más de lo que tiene: no vende y lo dice claro.
    const sin = await p.vender(9_500);
    expect(sin.estado).toBe(409);
    expect(String(sin.datos.error ?? sin.datos.mensaje ?? JSON.stringify(sin.datos))).toMatch(
      /Tu saldo para vender es de .* y esta venta es de|balance to sell is/,
    );
    expect(await p.cuenta('fondo')).toBe(9_000);
    // Anular en sus 10 minutos le devuelve el saldo, sin deuda.
    const id = v.datos.recibo.ventaId as string;
    const u = await p.m.como(p.a.cookie, 'POST', `sales/${id}/undo`, { pin: PIN_PRUEBA });
    expect(u.estado, JSON.stringify(u.datos)).toBe(200);
    expect(await p.cuenta('fondo')).toBe(10_000);
    expect(await p.cuenta('deuda')).toBe(0);
  });

  it('a) de fábrica: el lunes su comisión (10 %) se suma a su saldo para vender, una sola vez', async () => {
    const p = await listo();
    expect((await p.vender(3_000)).estado).toBe(201);
    const lista = await p.liquidar();
    expect(lista[0]).toMatchObject({
      comision: 300,
      aLiquidar: 0,
      estado: 'pagada',
      referencia: 'SUMADA-AL-SALDO',
    });
    expect(await p.cuenta('fondo')).toBe(10_000 - 3_000 + 300);
    await p.liquidar();
    expect(await p.cuenta('fondo')).toBe(7_300);
  });

  it('b) aparte: la liquidación queda pendiente y su saldo no cambia', async () => {
    const p = await listo({ comisionSaldo: 'pago_aparte' });
    expect((await p.vender(3_000)).estado).toBe(201);
    const lista = await p.liquidar();
    expect(lista[0]).toMatchObject({ comision: 300, aLiquidar: 0, estado: 'pendiente' });
    expect(await p.cuenta('fondo')).toBe(7_000);
  });

  it('c) descuento al cargar: paga 90 y recibe 100; la semana no genera comisión', async () => {
    const p = await listo({ comisionSaldo: 'descuento_carga' }, 0);
    const r = await p.m.fondo(p.a.id, 9_000, 'ZELLE-0002');
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.bono).toBe(1_000);
    expect(await p.cuenta('fondo')).toBe(10_000);
    expect((await p.vender(3_000)).estado).toBe(201);
    const lista = await p.liquidar();
    expect(lista[0]).toMatchObject({ comision: 0, aLiquidar: 0, estado: 'pagada' });
    expect(await p.cuenta('fondo')).toBe(7_000);
    expect(bonoPorCarga(9_000, 1_000)).toBe(1_000);
  });

  it('el ajuste se ve y se cambia en la ciudad sin tocar código', async () => {
    const p = await listo({ comisionSaldo: 'pago_aparte' });
    const lista = (await p.m.admin('GET', 'agentes')).datos.ciudades as {
      zonaId: string;
      comisionSaldo: string;
      saldoPrepago: boolean;
    }[];
    expect(lista.find((z) => z.zonaId === EL_VIGIA.id)).toMatchObject({
      comisionSaldo: 'pago_aparte',
      saldoPrepago: true,
    });
    expect((await p.m.ciudad({ pagaEn: 'VES', minimo: 100, comisionSaldo: 'otra' })).estado).toBe(
      400,
    );
  });

  it('donde se paga en dólares todo sigue igual: la venta deja deuda y no toca el fondo', async () => {
    const m = await mundo();
    expect((await m.ciudad()).estado).toBe(200);
    const a = await m.agente();
    await m.fondo(a.id, 10_000);
    const c = await m.conductor('Ana Pérez');
    await m.como(a.cookie, 'POST', 'drivers/find', { telefono: c.telefono });
    const v = await m.como(a.cookie, 'POST', 'sales', {
      conductorId: c.id,
      monto: 1_000,
      idem: 'venta-dolares-0001',
    });
    expect(v.estado, JSON.stringify(v.datos)).toBe(201);
    const s = await m.DB.prepare(
      "SELECT SUM(CASE WHEN cuenta = 'fondo' THEN monto END) AS f, SUM(CASE WHEN cuenta = 'deuda' THEN monto END) AS d FROM agente_libro WHERE agente_id = ?",
    )
      .bind(a.id)
      .first<{ f: number; d: number }>();
    expect(s).toMatchObject({ f: 10_000, d: 1_000 });
  });
});

describe('C-GERENTE-DOS-CAJAS: el cobro en efectivo en bolívares sale del fondo en bolívares', () => {
  it('paga del fondo en bolívares y su saldo para vender en dólares queda igual', async () => {
    const p = await listo({}, 5_000);
    // Fondo para pagar: 10.000 Bs.
    const cap = await p.m.capturaFondo(p.a.id);
    expect(
      (
        await p.m.admin('POST', `agentes/${p.a.id}/libro`, {
          concepto: 'fondo',
          caja: 'pagar',
          bolivares: 1_000_000,
          comprobante: '000038905',
          captura: cap,
        })
      ).estado,
    ).toBe(200);
    const d = await p.m.conductor('Luis Díaz', 2_000);
    const pedido = await p.m.pedir(d.token, 500);
    expect(pedido.estado, JSON.stringify(pedido.datos)).toBe(201);
    const cobro = pedido.datos.cobro as { id: string; codigo: string };
    const pago = await p.m.como(p.a.cookie, 'POST', `payouts/${cobro.id}/pay`, {
      codigo: cobro.codigo,
    });
    expect(pago.estado, JSON.stringify(pago.datos)).toBe(200);
    expect(await p.cuenta('fondo')).toBe(5_000);
    const caja = (await p.m.admin('GET', `agentes/${p.a.id}/caja`)).datos;
    // 5 USD a 1.000 = 5.000 Bs: le quedan 5.000 de los 10.000.
    expect(caja.fondoBs.disponible).toBe(500_000);
    // Lo que Divoox le envió en dólares no cuenta la fila interna del pago en bolívares.
    const ficha = (await p.m.admin('GET', `agentes/${p.a.id}`)).datos.agente as {
      fondoRecibido: number;
    };
    expect(ficha.fondoRecibido).toBe(5_000);
  });
});

import { describe, expect, it } from 'vitest';
import { cuentaRestaurante } from './internacional/pagoComida';
import { EL_VIGIA } from './pruebas/comidaVe';
import { mundo } from './pruebas/agentesMundo';

/**
 * C-VENTA-COMERCIO (1 dic 2026, Richard por Gerencia: «el Gerente también vende saldo a sus comercios,
 * con su 10 %») — todos los países con prepago; arranca en Venezuela. El Gerente de Zona vende saldo a
 * un comercio de su equipo desde su panel, con su PIN, como a un conductor: UNA sentencia; el
 * disparador `ventas_saldo_comercio_acredita` acredita el saldo del comercio y sube la MISMA deuda
 * del Gerente en `agente_libro`. Su caja la cuenta como vendido (su 10 % sale de ahí). El flujo de los
 * conductores no cambia.
 */
async function conComercio() {
  const w = await mundo();
  expect((await w.ciudad()).estado).toBe(200);
  const ag = await w.agente();
  const codigoDe = async (lider: string) =>
    (
      await w.DB.prepare('SELECT codigo FROM equipos WHERE lider_id = ? AND activo = 1')
        .bind(lider)
        .first<{ codigo: string }>()
    )?.codigo as string;
  let n = 0;
  const comercio = async (nombre: string, codigo: string) => {
    n++;
    const c = await w.e.m.cuenta('restaurante', nombre);
    await w.DB.prepare(
      "INSERT INTO restaurantes (id, dueno_id, nombre, zona_id, estado) VALUES (?, ?, ?, ?, 'aprobado')",
    )
      .bind(`r-vc-${n}`, c.id, nombre, EL_VIGIA.id)
      .run();
    const r = await w.admin('POST', 'comercios-equipo', { usuarioId: c.id, codigo });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    return { ...c, rid: `r-vc-${n}` };
  };
  const villa = await comercio('Villa Ejemplo', await codigoDe(ag.usuarioId));
  const saldoDe = async (rid: string) =>
    Number(
      (
        await w.DB.prepare(
          "SELECT COALESCE(SUM(monto), 0) AS s FROM libro WHERE cuenta_id = ? AND bolsillo = 'prepago'",
        )
          .bind(cuentaRestaurante(rid))
          .first<{ s: number }>()
      )?.s,
    );
  const deudaDe = async (agenteId: string) =>
    Number(
      (
        await w.DB.prepare(
          "SELECT COALESCE(SUM(monto), 0) AS s FROM agente_libro WHERE agente_id = ? AND cuenta = 'deuda'",
        )
          .bind(agenteId)
          .first<{ s: number }>()
      )?.s,
    );
  const vender = (cuerpo: Record<string, unknown>, cookie = ag.cookie) =>
    w.como(cookie, 'POST', 'business-sales', cuerpo);
  return { w, ag, villa, comercio, codigoDe, saldoDe, deudaDe, vender };
}

describe('C-VENTA-COMERCIO', () => {
  it('venta normal: el comercio recibe su saldo, sube la deuda del Gerente y su caja la cuenta', async () => {
    const { w, ag, villa, saldoDe, deudaDe, vender } = await conComercio();
    const lista = await w.como(ag.cookie, 'GET', 'businesses');
    expect(lista.estado, JSON.stringify(lista.datos)).toBe(200);
    expect(lista.datos.comercios.map((c: { nombre: string }) => c.nombre)).toEqual([
      'Villa Ejemplo',
    ]);
    const r = await vender({ usuarioId: villa.id, monto: 1_000, idem: 'venta-comercio-1' });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos.recibo).toMatchObject({
      tipo: 'venta',
      monto: 1_000,
      conductor: 'Villa Ejemplo',
    });
    expect(await saldoDe(villa.rid)).toBe(1_000);
    expect(await deudaDe(ag.id)).toBe(1_000);
    const caja = await w.como(ag.cookie, 'GET', 'cash');
    expect(caja.estado, JSON.stringify(caja.datos)).toBe(200);
    expect(caja.datos.caja.semana.vendido).toBe(1_000);
  });

  it('monto inválido: cero, con decimales o sobre el tope no vende nada', async () => {
    const { ag, villa, saldoDe, deudaDe, vender } = await conComercio();
    for (const monto of [0, -5, 12.5])
      expect((await vender({ usuarioId: villa.id, monto, idem: `vc-mal-${monto}x` })).estado).toBe(
        400,
      );
    const caro = await vender({ usuarioId: villa.id, monto: 9_999_999, idem: 'vc-mal-caro' });
    expect([400, 409]).toContain(caro.estado);
    expect(await saldoDe(villa.rid)).toBe(0);
    expect(await deudaDe(ag.id)).toBe(0);
  });

  it('un comercio que no es de su equipo no se vende y no queda nada escrito', async () => {
    const { w, ag, comercio, codigoDe, saldoDe, deudaDe, vender } = await conComercio();
    const otro = await w.agente('Otra Casa Ejemplo');
    const ajeno = await comercio('Repuestos Ajenos', await codigoDe(otro.usuarioId));
    const r = await vender({ usuarioId: ajeno.id, monto: 1_000, idem: 'venta-ajena-1' });
    expect(r.estado).toBe(404);
    expect(await saldoDe(ajeno.rid)).toBe(0);
    expect(await deudaDe(ag.id)).toBe(0);
  });

  it('reintento con la misma llave: un solo cobro; otra venta con la misma llave se rechaza', async () => {
    const { villa, ag, saldoDe, deudaDe, vender } = await conComercio();
    const a = await vender({ usuarioId: villa.id, monto: 1_000, idem: 'venta-repetida-1' });
    const b = await vender({ usuarioId: villa.id, monto: 1_000, idem: 'venta-repetida-1' });
    expect(a.estado).toBe(201);
    expect(b.estado).toBe(201);
    expect(b.datos.recibo.numero).toBe(a.datos.recibo.numero);
    expect(await saldoDe(villa.rid)).toBe(1_000);
    expect(await deudaDe(ag.id)).toBe(1_000);
    const otra = await vender({ usuarioId: villa.id, monto: 2_000, idem: 'venta-repetida-1' });
    expect(otra.estado).toBe(409);
    expect(await saldoDe(villa.rid)).toBe(1_000);
  });

  it('el libro cuadra: lo vendido = saldo de los comercios = deuda del Gerente (y sin PIN no vende)', async () => {
    const { w, ag, villa, comercio, codigoDe, saldoDe, deudaDe, vender } = await conComercio();
    const otraTienda = await comercio('Mercado Ejemplo', await codigoDe(ag.usuarioId));
    expect((await vender({ usuarioId: villa.id, monto: 1_500, idem: 'cuadre-1aaa' })).estado).toBe(
      201,
    );
    expect(
      (await vender({ usuarioId: otraTienda.id, monto: 2_500, idem: 'cuadre-2aaa' })).estado,
    ).toBe(201);
    const sinPin = await vender({
      usuarioId: villa.id,
      monto: 1_000,
      idem: 'cuadre-3aaa',
      pin: '0000',
    });
    expect(sinPin.estado).not.toBe(201);
    const vendido = Number(
      (
        await w.DB.prepare(
          'SELECT COALESCE(SUM(monto), 0) AS s FROM ventas_saldo_comercio WHERE agente_id = ?',
        )
          .bind(ag.id)
          .first<{ s: number }>()
      )?.s,
    );
    expect(vendido).toBe(4_000);
    expect((await saldoDe(villa.rid)) + (await saldoDe(otraTienda.rid))).toBe(vendido);
    expect(await deudaDe(ag.id)).toBe(vendido);
    // El flujo de los conductores no se tocó: ninguna venta a conductor quedó escrita.
    const conductores = await w.DB.prepare(
      'SELECT COUNT(*) AS n FROM ventas_saldo_agente WHERE agente_id = ?',
    )
      .bind(ag.id)
      .first<{ n: number }>();
    expect(Number(conductores?.n)).toBe(0);
  });

  it('C-SALDO-PREPAGO-GERENTE: donde su saldo es prepago, la venta a un comercio lo baja y no deja deuda', async () => {
    const { w, ag, villa, saldoDe, deudaDe, vender } = await conComercio();
    await w.DB.prepare(
      "INSERT INTO tasas_cambio (pais, fecha, fuente, tasa) VALUES ('VE', date('now', '-4 hours'), 'bcv', 1000)",
    ).run();
    expect((await w.ciudad({ pagaEn: 'VES', minimo: 100 })).estado).toBe(200);
    expect((await w.fondo(ag.id, 3_000, 'ZELLE-0001')).estado).toBe(200);
    const fondoDe = async () =>
      Number(
        (
          await w.DB.prepare(
            "SELECT COALESCE(SUM(monto), 0) AS s FROM agente_libro WHERE agente_id = ? AND cuenta = 'fondo'",
          )
            .bind(ag.id)
            .first<{ s: number }>()
        )?.s,
      );
    const una = { usuarioId: villa.id, monto: 1_000, idem: 'prepago-comercio-1' };
    // Dos toques con la misma llave: baja una sola vez.
    for (let i = 0; i < 2; i++) {
      const r = await vender(una);
      expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    }
    expect(await saldoDe(villa.rid)).toBe(1_000);
    expect(await fondoDe()).toBe(2_000);
    expect(await deudaDe(ag.id)).toBe(0);
    // Más de lo que tiene: no vende, lo dice claro y no queda nada escrito.
    const sin = await vender({ usuarioId: villa.id, monto: 2_500, idem: 'prepago-comercio-2' });
    expect(sin.estado).toBe(409);
    expect(JSON.stringify(sin.datos)).toMatch(/saldo para vender es de|balance to sell is/);
    expect(await saldoDe(villa.rid)).toBe(1_000);
    expect(await fondoDe()).toBe(2_000);
    expect(await deudaDe(ag.id)).toBe(0);
  });
});

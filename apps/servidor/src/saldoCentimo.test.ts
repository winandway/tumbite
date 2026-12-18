import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { saldoPrepagoReferencia } from './pruebas/saldoPrepagoReferencia';
import { ORIGEN_CCS, abrirCaracas, conductorListoEn, escenarioVe } from './pruebas/motoVe';

/**
 * C-SALDO-CENTIMO (18 dic 2026, Gerencia) — todos los países · servidor. «/repartidor/saldo-prepago» es
 * dinero: cualquier cambio en cómo se lee (juntar lecturas, menos sentencias) tiene que dar EXACTAMENTE
 * lo mismo que la copia congelada del cálculo de antes (pruebas/saldoPrepagoReferencia.ts), céntimo a
 * céntimo, con regalo, bono por vencer, deuda con crédito, flota, retiros, regalos por cobrar y en
 * revisión, saldo reservado, recargas y cargas del equipo. El bono es sagrado (C-BONO-CONDUCTOR).
 */
afterEach(() => vi.unstubAllGlobals());

const RUTA = '/datos/repartidor/saldo-prepago';

describe('C-SALDO-CENTIMO · el saldo del conductor da lo mismo que el cálculo congelado', () => {
  it('en cada escenario de dinero, la ruta y la copia congelada coinciden céntimo a céntimo', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
    const e = await escenarioVe();
    const { m, admin, cliente } = e;
    await abrirCaracas(e);
    const ana = (
      await conductorListoEn(e, {
        zonaId: CCS.id,
        origen: ORIGEN_CCS,
        saldo: 2000,
        nombre: 'Conductor Ana',
      })
    ).rep;
    const luis = (
      await conductorListoEn(e, {
        zonaId: CCS.id,
        origen: ORIGEN_CCS,
        saldo: 0,
        nombre: 'Conductor Luis',
      })
    ).rep;
    const sql = (q: string, ...v: unknown[]) =>
      m.DB.prepare(q)
        .bind(...v)
        .run();
    let n = 0;
    const id = () => `centimo-${++n}`;
    const libro = (cuenta: string, bolsillo: string, monto: number, concepto: string) =>
      sql(
        "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto) VALUES (?, ?, ?, 'VE', 'USD', ?, ?)",
        id(),
        cuenta,
        bolsillo,
        monto,
        concepto,
      );
    const vistos: string[] = [];
    const comparar = async (quien: { id: string; token: string }, paso: string) => {
      const ruta = await m.llamar('GET', RUTA, undefined, quien.token);
      expect(ruta.estado, paso).toBe(200);
      // Después de la ruta (que vence lo que haya que vencer): la copia congelada ve lo mismo.
      const ref = await saldoPrepagoReferencia(m.DB, quien.id, 'es');
      expect(ruta.datos, paso).toEqual(JSON.parse(JSON.stringify(ref)));
      vistos.push(`${paso}: ${JSON.stringify(ruta.datos.disponible)}`);
      return ruta.datos as Record<string, unknown>;
    };

    await comparar(ana, 'saldo de una recarga');
    // Regalo de arranque vigente (C-REGALO-CONDUCTOR-TOPE-VENCE).
    await sql(
      "INSERT INTO cargas_saldo_conductor (id, conductor_id, zona_id, pais, moneda, monto, tipo, motivo, vence_en) VALUES (?, ?, ?, 'VE', 'USD', 500, 'regalo_nuevo', 'Bienvenida', datetime('now', '+5 days'))",
      id(),
      ana.id,
      CCS.id,
    );
    await libro(ana.id, 'prepago', 500, 'regalo_nuevo');
    const conRegalo = await comparar(ana, 'regalo de arranque vigente');
    expect(conRegalo.regaloArranque).toBeTruthy();
    // Saldo reservado para un viaje en curso.
    await libro(ana.id, 'prepago', -250, 'reserva');
    await libro(ana.id, 'reservado', 250, 'reserva');
    await comparar(ana, 'saldo reservado');
    // Carga del equipo con su comprobante.
    await sql(
      "INSERT INTO cargas_saldo_conductor (id, conductor_id, zona_id, pais, moneda, monto, tipo, motivo, comprobante, autor_id) VALUES (?, ?, ?, 'VE', 'USD', 700, 'manual', 'Pago en oficina', 'captura.jpg', ?)",
      id(),
      ana.id,
      CCS.id,
      admin.id,
    );
    await libro(ana.id, 'prepago', 700, 'carga_manual');
    await comparar(ana, 'carga del equipo');
    // Regalos de pasajeros por cobrar (en ganancias), uno ya pagado en parte.
    await sql(
      "INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia) VALUES (?, ?, 300, 'regalo', ?)",
      id(),
      ana.id,
      `regalo-viaje-${n}`,
    );
    await sql(
      "INSERT INTO pagos_regalo_conductor (id, conductor_id, monto, moneda, pais, referencia, pagado_por) VALUES (?, ?, 100, 'USD', 'VE', ?, ?)",
      id(),
      ana.id,
      `pago-${n}`,
      admin.id,
    );
    // Lo que Divoox ya cobró por esos regalos (Saldo Divoox de un pasajero, carrera cobrada).
    await sql(
      "INSERT INTO usos_saldo_divoox (operacion_id, cliente_id, conductor_id, monto, apartado, moneda, pais, estado) VALUES (?, ?, ?, 300, 300, 'USD', 'VE', 'cobrado')",
      `op-cobrado-${n}`,
      cliente.id,
      ana.id,
    );
    const porCobrar = await comparar(ana, 'regalos por cobrar');
    expect(porCobrar.regalosPorCobrar).toBe(200);
    expect((porCobrar.credito as { ganancias: number }).ganancias).toBe(200);
    // Regalo y Saldo Divoox en revisión (no se cobran ni pasan al saldo).
    await sql(
      "INSERT INTO regalos_en_revision (uso_id, operacion_id, codigo, cliente_id, telefono, aparato, conductor_id, monto, moneda) VALUES (?, ?, 'VIGIA', ?, '+584140000000', 'aparato-1', ?, 200, 'USD')",
      id(),
      `op-${n}`,
      cliente.id,
      ana.id,
    );
    await sql(
      "INSERT INTO usos_saldo_divoox (operacion_id, cliente_id, conductor_id, monto, apartado, moneda, pais, estado, detalle) VALUES (?, ?, ?, 150, 150, 'USD', 'VE', 'en_revision', 'Carrera muy corta')",
      `op-saldo-${n}`,
      cliente.id,
      ana.id,
    );
    const enRevision = await comparar(ana, 'regalos y saldo en revisión');
    expect(enRevision.regalosEnRevision).toEqual({ monto: 350, viajes: 2 });
    // Retiro por pago móvil pendiente.
    await sql(
      "INSERT INTO retiros_pago_movil (id, conductor_id, zona_id, pais, moneda, monto, banco, cedula, telefono) VALUES (?, ?, ?, 'VE', 'USD', 400, '0102', 'V12345678', '04140000000')",
      id(),
      ana.id,
      CCS.id,
    );
    await comparar(ana, 'retiro pendiente');
    // Bono que vence: la ruta lo vence (escribe una vez) y después las dos ven lo mismo.
    await sql(
      "INSERT INTO cargas_saldo_conductor (id, conductor_id, zona_id, pais, moneda, monto, tipo, motivo, vence_en) VALUES (?, ?, ?, 'VE', 'USD', 300, 'regalo_nuevo', 'Bono de arranque', datetime('now', '-1 hour'))",
      id(),
      luis.id,
      CCS.id,
    );
    await libro(luis.id, 'prepago', 300, 'regalo_nuevo');
    const vencido = await comparar(luis, 'bono por vencer');
    expect(vencido.regaloArranque).toBeNull();
    // Deuda con crédito de la ciudad (C-CREDITO-CONDUCTOR).
    await sql(
      'INSERT OR REPLACE INTO credito_conductor_ciudad (zona_id, limite) VALUES (?, 2000)',
      CCS.id,
    );
    await libro(luis.id, 'prepago', -1500, 'comision');
    const conDeuda = await comparar(luis, 'deuda con crédito');
    expect((conDeuda.credito as { debe: number }).debe).toBeGreaterThan(0);
    // Conductor de un Fleet Partner.
    await sql(
      "INSERT INTO socios_flota (id, nombre, zona_id, codigo, activo) VALUES ('socio-centimo', 'Flota Caracas', ?, 'FLOTACENTIMO', 1)",
      CCS.id,
    );
    await sql(
      "INSERT INTO flota_socio (usuario_id, socio_id) VALUES (?, 'socio-centimo')",
      luis.id,
    );
    await comparar(luis, 'conductor de flota');
    // Recargas con código y con tarjeta, acreditadas y fallidas.
    for (const [canal, estado, monto] of [
      ['codigo', 'acreditada', 1000],
      ['stripe', 'fallida', 500],
      ['stripe', 'acreditada', 800],
    ] as const)
      await sql(
        "INSERT INTO recargas (id, usuario_id, pais, moneda, monto, canal, estado) VALUES (?, ?, 'VE', 'USD', ?, ?, ?)",
        id(),
        luis.id,
        monto,
        canal,
        estado,
      );
    const conRecargas = await comparar(luis, 'recargas');
    expect(conRecargas.recargas).toHaveLength(3);
    expect(vistos).toHaveLength(11);
  }, 300_000);
});

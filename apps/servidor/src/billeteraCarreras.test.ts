import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';

/**
 * C-GANANCIAS-CARRERAS (robot de Android, 18 nov 2026): un viaje de moto pagado entero con regalo
 * salía «0 entregas» en Ganancias. La billetera dice el viaje de cada movimiento (el cobro con
 * tarjeta y el regalo de Divoox que lo pagó) para que Driver lo cuente como UNA carrera.
 */
describe('la billetera dice el viaje de cada movimiento', () => {
  it('regalo de un viaje y cobro con tarjeta llevan su viaje; el regalo de comida, no', async () => {
    const m = mundo();
    const c = await m.cuenta('repartidor');
    await m.DB.prepare(
      "INSERT INTO cupones_divoox (codigo, tipo, valor, presupuesto) VALUES ('PRUEBA', 'monto', 500, 10000)",
    ).run();
    await m.DB.batch([
      m.DB.prepare(
        `INSERT INTO usos_cupon_divoox (id, codigo, cliente_id, telefono, aparato, servicio, zona_id, pais, operacion_id, monto, moneda)
         VALUES ('uso-moto', 'PRUEBA', 'cli', '+1', 'ap', 'moto', 'Z', 'VE', 'op-moto', 113, 'USD'),
                ('uso-comida', 'PRUEBA', 'cli2', '+2', 'ap2', 'comida', 'Z', 'VE', 'ped-1', 100, 'USD')`,
      ),
      m.DB.prepare(
        `INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia) VALUES
           ('g1', ?1, 113, 'regalo', 'regalo-divoox:uso-moto'),
           ('g2', ?1, 100, 'regalo', 'regalo-divoox:uso-comida'),
           ('t1', ?1, 300, 'entrega', 'viaje-tarjeta-op-carro')`,
      ).bind(c.id),
    ]);
    const r = await m.llamar('GET', '/datos/billetera', undefined, c.token);
    expect(r.estado).toBe(200);
    const porId = new Map(
      (r.datos.movimientos as { id: string; operacionId: string | null }[]).map((x) => [
        x.id,
        x.operacionId,
      ]),
    );
    expect(porId.get('g1')).toBe('op-moto');
    expect(porId.get('t1')).toBe('op-carro');
    expect(porId.get('g2')).toBeNull();
  });
});

/**
 * C-AJUSTE-CON-NOMBRE (10 dic 2026, Richard: los conductores ven «Ajuste -$1.43» y no entienden) —
 * todos los países. La billetera dice de dónde sale cada movimiento para que la app le ponga nombre.
 */
describe('la billetera dice qué fue cada ajuste', () => {
  it('propina extra, devolución, anuncio, premio, regalos pasados al saldo y retiros', async () => {
    const m = mundo();
    const c = await m.cuenta('repartidor');
    const casos: [string, string, string][] = [
      ['propina-extra-ped1', 'ajuste', 'propina_extra'],
      ['devolucion:ped1:dev1:por:admin', 'ajuste', 'devolucion'],
      ['anuncio:camp1', 'ajuste', 'anuncio'],
      ['premio:semana:20', 'ajuste', 'premio'],
      ['regalo-a-saldo:r1', 'ajuste', 'regalo_a_saldo'],
      ['regalo-pago:r2', 'retiro', 'regalo_pagado'],
      ['cobro-efectivo:c1', 'retiro', 'cobro_efectivo'],
      ['cobro-efectivo-devuelto:c1', 'retiro', 'cobro_efectivo'],
      ['cargo-viaje-op1', 'entrega', 'cancelacion_pagada'],
    ];
    await m.DB.batch(
      casos.map(([referencia, concepto], i) =>
        m.DB.prepare(
          'INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia) VALUES (?, ?, 100, ?, ?)',
        ).bind(`m${i}`, c.id, concepto, referencia),
      ),
    );
    const r = await m.llamar('GET', '/datos/billetera', undefined, c.token);
    const porId = new Map(
      (r.datos.movimientos as { id: string; origen: string | null }[]).map((x) => [x.id, x.origen]),
    );
    casos.forEach(([referencia, , origen], i) =>
      expect(porId.get(`m${i}`), referencia).toBe(origen),
    );
  });
});

import { describe, expect, it } from 'vitest';
import { desgloseCancelacion, explicarNegativo, nombreMovimiento } from './movimientos';

/**
 * C-AJUSTE-CON-NOMBRE (10 dic 2026, Richard) — todos los países. Ningún conductor ve «Ajuste» a secas:
 * cada movimiento se nombra, y un saldo negativo se explica en palabras.
 */
const deuda = {
  monto: -143,
  concepto: 'ajuste',
  origen: 'cancelacion_cobrada',
  viajeFecha: '2026-12-10 22:40:00',
  metodoViaje: 'pago_movil',
};

describe('nombre de cada movimiento', () => {
  it('la cancelación cobrada para Divoox: título claro, qué pasó y la fecha del viaje', () => {
    const es = nombreMovimiento(deuda, 'es');
    expect(es.titulo).toBe('Cancelación que cobraste para Divoox');
    expect(es.explicacion).toContain('te la pagó junto con la carrera');
    expect(es.explicacion).toContain('Ese monto es de Divoox; el resto es tuyo.');
    expect(es.explicacion).toContain('10 de diciembre');
    const en = nombreMovimiento(deuda, 'en');
    expect(en.titulo).toBe('Cancellation fee you collected for Divoox');
    expect(en.explicacion).toContain('December 10');
  });

  // La autorización de la tarjeta es solo por el precio del viaje: la cancelación anterior no se le
  // cobra al pasajero. No se puede decir que venía en el total ni que el conductor la cobró.
  it('con tarjeta no afirma que la cobró: dice que se anotó y que escriba para revisarlo', () => {
    const m = { ...deuda, metodoViaje: 'tarjeta' };
    const es = nombreMovimiento(m, 'es');
    expect(es.titulo).toBe('Cancelación anterior anotada en tu saldo');
    expect(es.explicacion).toContain('Escríbenos desde Ayuda');
    expect(es.explicacion).not.toMatch(/te la pagó|venía sumada|el resto es tuyo/);
    expect(nombreMovimiento(m, 'en').titulo).toBe('Earlier cancellation fee noted on your balance');
    expect(explicarNegativo(-143, [m], 'es')?.texto).not.toContain('que cobraste');
  });

  it('pagando con Saldo Divoox, la cancelación va en lo que el pasajero le da en mano', () => {
    expect(nombreMovimiento({ ...deuda, metodoViaje: 'saldo' }, 'es').explicacion).toContain(
      'te la pagó junto con la carrera',
    );
  });

  it('ningún origen conocido se llama «Ajuste»', () => {
    for (const origen of [
      'cancelacion_cobrada',
      'cancelacion_pagada',
      'propina_extra',
      'devolucion',
      'anuncio',
      'premio',
      'regalo_a_saldo',
      'regalo_pagado',
      'cobro_efectivo',
      'saldo_divoox',
      'pago_movil',
    ])
      for (const idioma of ['es', 'en'] as const)
        expect(
          nombreMovimiento({ monto: -1, concepto: 'ajuste', origen }, idioma).titulo,
          origen,
        ).not.toMatch(/^(Ajuste|Adjustment)$/);
  });

  it('un ajuste sin origen conocido dice que lo hizo Divoox', () => {
    expect(nombreMovimiento({ monto: -1, concepto: 'ajuste' }, 'es').titulo).toBe(
      'Ajuste hecho por Divoox',
    );
  });
});

describe('saldo negativo en palabras', () => {
  it('solo con saldo negativo', () => {
    expect(explicarNegativo(0, [], 'es')).toBeNull();
    expect(explicarNegativo(500, [deuda], 'es')).toBeNull();
  });

  it('por cancelaciones cobradas: se descuenta solo y no hay que pagar nada ahora', () => {
    const t = explicarNegativo(-143, [deuda], 'es');
    expect(t?.titulo).toBe('Se descontará de tus ganancias');
    expect(t?.texto).toContain('cancelaciones que cobraste en tus viajes');
    expect(t?.texto).toContain('No tienes que pagar nada ahora.');
    expect(explicarNegativo(-143, [deuda], 'en')?.texto).toContain(
      'You don’t have to pay anything now.',
    );
  });

  it('si además hay una devolución a su cargo, no dice que todo son cancelaciones', () => {
    const t = explicarNegativo(
      -900,
      [deuda, { monto: -757, concepto: 'ajuste', origen: 'devolucion' }],
      'es',
    );
    expect(t?.texto).not.toContain('cancelaciones que cobraste');
    expect(t?.texto).toContain('No tienes que pagar nada ahora.');
  });
});

describe('al terminar el viaje', () => {
  it('desglosa la cancelación anterior', () => {
    const d = desgloseCancelacion(540, 143, 'es');
    expect(d?.lineas.map((l) => l.monto)).toEqual([540, 397, 143]);
    expect(desgloseCancelacion(540, 143, 'en')?.titulo).toBe(
      'The total includes an earlier cancellation fee',
    );
  });

  it('sin cancelación no sale nada', () => {
    expect(desgloseCancelacion(540, 0, 'es')).toBeNull();
    expect(desgloseCancelacion(null, 143, 'es')).toBeNull();
    expect(desgloseCancelacion(540, undefined, 'es')).toBeNull();
  });
});

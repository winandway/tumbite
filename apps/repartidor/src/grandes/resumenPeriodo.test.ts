import { describe, expect, it } from 'vitest';
import {
  cobrosDelPeriodo,
  desgloseCobrado,
  periodoIncompleto,
  resumenConEnMano,
  resumenPeriodo,
  textoTrabajos,
} from './resumenPeriodo';

describe('C-GANANCIAS-COHERENTES: el total del periodo en Ganancias', () => {
  it('un regalo de Divoox suma al total pero no cuenta como entrega', () => {
    expect(resumenPeriodo([{ id: 'm1', monto: 100, concepto: 'regalo' }])).toEqual({
      total: 100,
      entregas: 0,
      carreras: 0,
      regalos: 100,
      cupones: 0,
    });
  });
  it('la entrega y su propina son UNA entrega; el retiro no cuenta', () => {
    expect(
      resumenPeriodo([
        { id: 'm1', monto: 500, concepto: 'entrega', pedidoId: 'p1' },
        { id: 'm2', monto: 150, concepto: 'propina', pedidoId: 'p1' },
        { id: 'm3', monto: 400, concepto: 'entrega', pedidoId: 'p2' },
        { id: 'm4', monto: 100, concepto: 'regalo' },
        { id: 'm5', monto: -900, concepto: 'retiro' },
      ]),
    ).toEqual({ total: 1150, entregas: 2, carreras: 0, regalos: 100, cupones: 0 });
  });

  it('C-GANANCIAS-CARRERAS: un viaje cobrado con tarjeta (entrega sin pedido) cuenta como carrera', () => {
    const r = resumenPeriodo([
      { id: 'v1', monto: 900, concepto: 'entrega' },
      { id: 'v2', monto: 700, concepto: 'entrega', pedidoId: null },
      { id: 'm1', monto: 500, concepto: 'entrega', pedidoId: 'p1' },
      { id: 'g1', monto: 100, concepto: 'regalo' },
    ]);
    expect(r).toEqual({ total: 2200, entregas: 1, carreras: 2, regalos: 100, cupones: 0 });
    expect(textoTrabajos(r.entregas, r.carreras, 'es')).toBe('1 entrega · 2 carreras');
    expect(textoTrabajos(0, 1, 'es')).toBe('1 carrera');
    expect(textoTrabajos(0, 2, 'en')).toBe('2 trips');
    expect(textoTrabajos(3, 0, 'en')).toBe('3 deliveries');
    expect(textoTrabajos(0, 0, 'es')).toBe('0 entregas');
  });

  // Robot de Android (18 nov 2026): un viaje de moto pagado ENTERO con regalo (1,13 de regalo, 0 del
  // pasajero) salía «0 entregas». El regalo es el pago de un viaje real: ese viaje es 1 carrera, una
  // vez (también si además hubo cobro con tarjeta del mismo viaje).
  it('un viaje pagado con regalo cuenta como 1 carrera, una sola vez', () => {
    expect(
      resumenPeriodo([{ id: 'g1', monto: 113, concepto: 'regalo', operacionId: 'op-1' }]),
    ).toEqual({ total: 113, entregas: 0, carreras: 1, regalos: 113, cupones: 0 });
    const mixto = resumenPeriodo([
      { id: 'v1', monto: 300, concepto: 'entrega', operacionId: 'op-2' },
      { id: 'g2', monto: 100, concepto: 'regalo', operacionId: 'op-2' },
      { id: 'g3', monto: 100, concepto: 'regalo' },
    ]);
    expect(mixto.carreras).toBe(1);
    expect(mixto.regalos).toBe(200);
  });
});

describe('C-GANANCIAS-EN-MANO: el total del periodo incluye lo cobrado en mano', () => {
  const viaje = (id: string, monto: number, moneda = 'USD', montoLocal: number | null = null) =>
    ({
      id: `v:${id}`,
      tipo: 'carrera',
      fecha: '2026-11-19 15:00:00',
      monto,
      moneda,
      montoLocal,
    }) as const;

  it('Venezuela, todo en mano: el total ya no es cero, en dólares y con sus bolívares', () => {
    const r = resumenConEnMano(
      [],
      [viaje('a', 150, 'USD', 35_468), viaje('b', 200, 'USD', 47_291)],
    );
    expect(r.partes).toEqual([{ moneda: 'USD', monto: 350 }]);
    expect(r.enMano).toEqual([{ moneda: 'USD', monto: 350 }]);
    expect(r.bolivares).toBe(82_759);
    expect(r).toMatchObject({ entregas: 0, carreras: 2 });
  });

  it('Perú: los soles van aparte de los dólares de la billetera, nunca sumados', () => {
    const r = resumenConEnMano(
      [{ id: 'g1', monto: 100, concepto: 'regalo', operacionId: 'a' }],
      [viaje('a', 800, 'PEN'), viaje('b', 1200, 'PEN')],
    );
    expect(r.partes).toEqual([
      { moneda: 'USD', monto: 100 },
      { moneda: 'PEN', monto: 2000 },
    ]);
    expect(r.bolivares).toBe(0);
    // El viaje «a» ya contaba por su regalo: son dos carreras, no tres.
    expect(r.carreras).toBe(2);
  });

  it('solo soles en mano: no aparece un «$0.00» delante', () => {
    expect(resumenConEnMano([], [viaje('a', 800, 'PEN')]).partes).toEqual([
      { moneda: 'PEN', monto: 800 },
    ]);
  });

  it('sin nada: un solo cero en dólares, como siempre', () => {
    expect(resumenConEnMano([], [])).toMatchObject({
      partes: [{ moneda: 'USD', monto: 0 }],
      enMano: [],
      bolivares: 0,
      entregas: 0,
      carreras: 0,
    });
  });

  it('un pedido cobrado en mano cuenta como entrega y suma en su moneda', () => {
    const r = resumenConEnMano(
      [{ id: 'm1', monto: 500, concepto: 'entrega', pedidoId: 'p1' }],
      [{ id: 'p:p2', tipo: 'entrega', fecha: '2026-11-19 15:00:00', monto: 300, moneda: 'USD' }],
    );
    expect(r.partes).toEqual([{ moneda: 'USD', monto: 800 }]);
    expect(r.entregas).toBe(2);
  });

  it('cobrosDelPeriodo: hoy, semana y mes con la fecha local', () => {
    const ahora = new Date(2026, 10, 19, 18, 0, 0);
    const en = (d: Date) => d.toISOString().slice(0, 19).replace('T', ' ');
    const cobros = [
      { ...viaje('hoy', 100), fecha: en(new Date(2026, 10, 19, 9, 0, 0)) },
      { ...viaje('lunes', 100), fecha: en(new Date(2026, 10, 16, 9, 0, 0)) },
      { ...viaje('dia2', 100), fecha: en(new Date(2026, 10, 2, 9, 0, 0)) },
      { ...viaje('octubre', 100), fecha: en(new Date(2026, 9, 30, 9, 0, 0)) },
    ];
    expect(cobrosDelPeriodo(cobros, 'hoy', ahora).map((c) => c.id)).toEqual(['v:hoy']);
    expect(cobrosDelPeriodo(cobros, 'semana', ahora).map((c) => c.id)).toEqual([
      'v:hoy',
      'v:lunes',
    ]);
    expect(cobrosDelPeriodo(cobros, 'mes', ahora)).toHaveLength(3);
  });
});

describe('C-RESUMEN-SALDO-DIVOOX: el Saldo Divoox del pasajero, aparte de los cupones de Divoox', () => {
  it('lo pagado con Saldo Divoox va en «regalos» y el cupón de Divoox en «cupones»', () => {
    const r = resumenPeriodo([
      { id: 'a', monto: 500, concepto: 'regalo', operacionId: 'v1', origen: 'saldo_divoox' },
      { id: 'b', monto: 472, concepto: 'regalo', operacionId: 'v2', origen: 'saldo_divoox' },
      { id: 'c', monto: 300, concepto: 'regalo', operacionId: 'v3', origen: null },
      { id: 'd', monto: -900, concepto: 'retiro', origen: 'cobro_efectivo' },
    ]);
    expect(r).toMatchObject({ regalos: 972, cupones: 300, carreras: 3 });
  });
});

describe('C-DRIVER-EMULADOR: cada centavo del total tiene un renglón', () => {
  it('día mixto con efectivo, tarjeta, entrega, propina y un abono parcial sin duplicar la carrera', () => {
    const movimientos = [
      { id: 'a', concepto: 'entrega', operacionId: 'tarjeta', monto: 800 },
      { id: 'b', concepto: 'entrega', pedidoId: 'pedido', monto: 450 },
      { id: 'c', concepto: 'propina', pedidoId: 'pedido', monto: 100 },
      { id: 'd', concepto: 'regalo', operacionId: 'efectivo', monto: 50 },
      { id: 'e', concepto: 'retiro', monto: 200 },
      { id: 'f', concepto: 'ajuste', monto: -40 },
    ];
    const cobros = [
      {
        id: 'v:efectivo',
        tipo: 'carrera' as const,
        fecha: '2026-12-23 12:00:00',
        moneda: 'USD',
        monto: 350,
      },
    ];
    const arriba = resumenConEnMano(movimientos, cobros);
    const abajo = desgloseCobrado(movimientos, cobros);
    expect(arriba).toMatchObject({
      carreras: 2,
      entregas: 1,
      partes: [{ moneda: 'USD', monto: 1750 }],
    });
    expect(abajo).toEqual([
      {
        moneda: 'USD',
        carrerasApp: 850,
        carrerasMano: 350,
        entregas: 450,
        propinas: 100,
        otros: 0,
      },
    ]);
    for (const { moneda, ...lineas } of abajo)
      expect(Object.values(lineas).reduce((a, b) => a + b, 0)).toBe(
        arriba.partes.find((x) => x.moneda === moneda)?.monto,
      );
  });
  it('no mezcla monedas ni aplica la comisión otra vez', () => {
    const cobros = [
      {
        id: 'p:otro',
        tipo: 'entrega' as const,
        fecha: '2026-12-23 14:00:00',
        moneda: 'PEN',
        monto: 400,
      },
    ];
    expect(
      desgloseCobrado([{ id: 'viejo', concepto: 'entrega', monto: 600 }], cobros),
    ).toMatchObject([
      { moneda: 'USD', carrerasApp: 600 },
      { moneda: 'PEN', entregas: 400 },
    ]);
  });
});

describe('C-DRIVER-EMULADOR: devoluciones, propinas y límite del historial', () => {
  it('una ganancia trasladada y devuelta se cuenta una sola vez', () => {
    const movs = [
      { id: '1', concepto: 'regalo', monto: 500, operacionId: 'a' },
      { id: '2', concepto: 'ajuste', monto: -500, origen: 'regalo_a_saldo' },
      { id: '3', concepto: 'ajuste', monto: 500, origen: 'saldo_a_ganancias' },
    ];
    expect(resumenConEnMano(movs, []).partes).toEqual([{ moneda: 'USD', monto: 500 }]);
    expect(desgloseCobrado(movs, [])).toMatchObject([{ carrerasApp: 500, otros: 0 }]);
  });
  it('al anular una cancelación, el importe que regresa no es un ingreso nuevo', () => {
    const movs = [
      { id: '1', concepto: 'entrega', monto: 1400, operacionId: 'v' },
      { id: '2', concepto: 'ajuste', monto: -150, origen: 'cancelacion' },
      { id: '3', concepto: 'ajuste', monto: 150, origen: 'anulacion_cancelacion' },
    ];
    expect(resumenConEnMano(movs, []).partes).toEqual([{ moneda: 'USD', monto: 1400 }]);
    expect(desgloseCobrado(movs, [])).toMatchObject([{ carrerasApp: 1400, otros: 0 }]);
    expect(resumenPeriodo([{ id: '4', concepto: 'ajuste', monto: 150, origen: null }]).total).toBe(
      150,
    );
  });
  it('la propina extra es propina aunque el movimiento sea un ajuste', () => {
    const movs = [{ id: 'a', concepto: 'ajuste', monto: 120, origen: 'propina_extra' }];
    expect(desgloseCobrado(movs, [])).toMatchObject([{ propinas: 120, otros: 0 }]);
  });
  it('el límite se evalúa con las 100 filas originales, incluidos retiros', () => {
    const cien = Array.from({ length: 100 }, () => ({
      fecha: '2026-12-10 12:00:00',
      concepto: 'retiro',
    }));
    const enMes = (m: { fecha: string }) => m.fecha.startsWith('2026-12');
    expect(periodoIncompleto(cien, enMes)).toBe(true);
    expect(periodoIncompleto(cien.slice(0, 99), enMes)).toBe(false);
    cien[99] = { fecha: '2026-11-29 12:00:00', concepto: 'retiro' };
    expect(periodoIncompleto(cien, enMes)).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import {
  COMISION_RESTAURANTE_ARRANQUE_PB,
  COMISION_RESTAURANTE_PB,
  COMISION_RESTAURANTE_PUBLICIDAD_PB,
  comisionRestaurante,
  finArranqueComision,
  inicioComisionRestaurante,
} from './comisionRestaurante';
import { calcularPedido } from './bolsillos';

// C-COMISION-10-13 (Richard, 7 dic 2026): 10 % los tres primeros meses, 13 % después.
describe('C-COMISION-10-13: comisión del comercio por tiempo con Divoox', () => {
  it('las cifras de la regla: 10 %, 13 % y 3 % para publicidad', () => {
    expect(COMISION_RESTAURANTE_ARRANQUE_PB).toBe(1000);
    expect(COMISION_RESTAURANTE_PB).toBe(1300);
    expect(COMISION_RESTAURANTE_PUBLICIDAD_PB).toBe(300);
  });

  it('dentro de los tres meses: 10 % y dice cuándo cambia', () => {
    const c = comisionRestaurante('2027-01-15 10:00:00', new Date('2027-04-15T09:59:59Z'));
    expect(c).toEqual({ etapa: 'arranque', pb: 1000, cambiaEn: '2027-04-15T10:00:00.000Z' });
  });

  it('desde el cuarto mes: 13 %', () => {
    const c = comisionRestaurante('2027-01-15 10:00:00', new Date('2027-04-15T10:00:00Z'));
    expect(c).toEqual({ etapa: 'publicidad', pb: 1300, cambiaEn: null });
  });

  it('un 30 de noviembre termina el último día de febrero', () => {
    expect(finArranqueComision(new Date('2026-11-30T12:00:00Z')).toISOString()).toBe(
      '2027-02-28T12:00:00.000Z',
    );
  });

  it('sin aprobación todavía: 10 %, sin fecha de cambio (nunca gratis)', () => {
    expect(comisionRestaurante(null)).toEqual({ etapa: 'arranque', pb: 1000, cambiaEn: null });
    expect(comisionRestaurante('basura')).toEqual({ etapa: 'arranque', pb: 1000, cambiaEn: null });
  });

  it('los comercios de antes de la regla cuentan sus tres meses desde el 7 dic 2026', () => {
    const inicio = inicioComisionRestaurante(null, '2026-10-01 08:00:00');
    expect(inicio).toBe('2026-12-07T00:00:00.000Z');
    expect(comisionRestaurante(inicio, new Date('2027-03-06T23:59:59Z')).pb).toBe(1000);
    expect(comisionRestaurante(inicio, new Date('2027-03-07T00:00:00Z')).pb).toBe(1300);
  });

  it('la aprobación manda sobre el alta', () => {
    expect(inicioComisionRestaurante('2027-02-01 00:00:00', '2026-12-20 00:00:00')).toBe(
      '2027-02-01T00:00:00.000Z',
    );
  });

  it('el pedido cobra exactamente ese porcentaje, también al recoger', () => {
    const base = {
      lineas: [{ precioCentavos: 3000, cantidad: 1 }],
      plan: 'elite' as const,
      propina: 0,
      distanciaKm: 2,
    };
    expect(calcularPedido({ ...base, comisionRestaurantePb: 1000 }).comisionRestaurante).toBe(300);
    expect(calcularPedido({ ...base, comisionRestaurantePb: 1300 }).comisionRestaurante).toBe(390);
    expect(
      calcularPedido({ ...base, recogida: true, comisionRestaurantePb: 1300 }).comisionRestaurante,
    ).toBe(390);
  });
});

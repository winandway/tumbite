import { describe, expect, it } from 'vitest';
import { cargoCancelacionJusto, cargoNoSePresentoJusto } from './viajes';

/**
 * C-CANCELACION-JUSTA (2 dic 2026, Richard) — todos los países. Cifras de Guayana: moto 0,22 por km,
 * mínimo 0,50, tope 1,00; carro 0,45 por km, mínimo 1,00, tope 2,50.
 */
const MOTO = {
  cancelacionGratisS: 120,
  cargoCancelacion: 50,
  porKm: 22,
  minimo: 100,
  cargoNoSePresento: 50,
};
const CARRO = {
  cancelacionGratisS: 120,
  cargoCancelacion: 100,
  porKm: 45,
  minimo: 250,
  cargoNoSePresento: 100,
};
const base = {
  estado: 'asignado',
  segundosDesdeAsignacion: 300,
  kmAlAceptar: 2,
  kmAhora: 0.5,
  cobradasHoy: 0,
};

describe('C-CANCELACION-JUSTA · el cargo', () => {
  it('gratis antes de asignar, en los primeros 2 minutos o si el conductor no avanzó 300 m', () => {
    expect(cargoCancelacionJusto(MOTO, { ...base, estado: 'buscando' })?.cargo).toBe(0);
    expect(cargoCancelacionJusto(MOTO, { ...base, segundosDesdeAsignacion: 90 })).toMatchObject({
      cargo: 0,
      motivo: 'a_tiempo',
    });
    expect(cargoCancelacionJusto(MOTO, { ...base, kmAhora: 1.8 })).toMatchObject({
      cargo: 0,
      motivo: 'sin_avance',
    });
    // Sin GPS reciente no hay recorrido comprobado.
    expect(cargoCancelacionJusto(MOTO, { ...base, kmAhora: null })).toMatchObject({
      cargo: 0,
      motivo: 'sin_avance',
    });
    // Ya en viaje: no se cancela desde la app.
    expect(cargoCancelacionJusto(MOTO, { ...base, estado: 'en_curso' })).toBeNull();
  });

  it('lo recorrido por la tarifa por km, con mínimo y tope (Guayana)', () => {
    // 1,5 km recorridos: moto 0,33 → mínimo 0,50; carro 0,68 → mínimo 1,00.
    expect(cargoCancelacionJusto(MOTO, base)).toEqual({ cargo: 50, km: 1.5, motivo: 'recorrido' });
    expect(cargoCancelacionJusto(CARRO, base)).toEqual({
      cargo: 100,
      km: 1.5,
      motivo: 'recorrido',
    });
    // 4 km: moto 0,88; carro 1,80.
    const lejos = { ...base, kmAlAceptar: 4.5, kmAhora: 0.5 };
    expect(cargoCancelacionJusto(MOTO, lejos)?.cargo).toBe(88);
    expect(cargoCancelacionJusto(CARRO, lejos)?.cargo).toBe(180);
    // 9 km: llega al tope (el mínimo de un viaje).
    const muyLejos = { ...base, kmAlAceptar: 9.5, kmAhora: 0.5 };
    expect(cargoCancelacionJusto(MOTO, muyLejos)?.cargo).toBe(100);
    expect(cargoCancelacionJusto(CARRO, muyLejos)?.cargo).toBe(250);
    // Ya llegó: cuenta todo lo recorrido desde que aceptó.
    expect(
      cargoCancelacionJusto(CARRO, {
        ...base,
        estado: 'conductor_llego',
        kmAhora: null,
        kmAlAceptar: 4,
      })?.cargo,
    ).toBe(180);
  });

  it('anti-abuso: pasado el tope diario del conductor, el cliente no paga', () => {
    expect(cargoCancelacionJusto(MOTO, { ...base, cobradasHoy: 3 })).toMatchObject({
      cargo: 0,
      motivo: 'tope_diario',
    });
    expect(cargoNoSePresentoJusto(MOTO, { kmAlAceptar: 2, cobradasHoy: 3 })).toBe(0);
  });

  it('«no se presentó»: lo recorrido con su mínimo, hasta el tope', () => {
    expect(cargoNoSePresentoJusto(MOTO, { kmAlAceptar: 1, cobradasHoy: 0 })).toBe(50);
    expect(cargoNoSePresentoJusto(CARRO, { kmAlAceptar: 4, cobradasHoy: 0 })).toBe(180);
    expect(cargoNoSePresentoJusto(CARRO, { kmAlAceptar: 20, cobradasHoy: 0 })).toBe(250);
  });
});

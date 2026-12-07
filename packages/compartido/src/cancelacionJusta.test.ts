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

  it('C-CANCELACION-TIEMPO-Y-DISTANCIA: lo mayor entre el cargo fijo y el tiempo y la distancia, hasta el precio del viaje', () => {
    // El caso real (Guayana, 7 dic 2026): Raúl aceptó a 4,96 km, manejó 14 minutos y estaba en la
    // recogida cuando la pasajera canceló un viaje de 2,43. Antes recibía 1,00 (el mínimo de la ciudad).
    const MOTO_GUAYANA = { ...MOTO, porMinuto: 3 };
    const raul = {
      estado: 'asignado',
      segundosDesdeAsignacion: 854,
      kmAlAceptar: 4.96,
      kmAhora: 0,
      cobradasHoy: 0,
      precioViaje: 243,
    };
    // 4,96 km × 0,22 = 1,09 + 14,2 min × 0,03 = 0,43 → 1,52.
    expect(cargoCancelacionJusto(MOTO_GUAYANA, raul)).toEqual({
      cargo: 152,
      km: 4.96,
      motivo: 'recorrido',
    });
    // Nunca más que el viaje.
    expect(cargoCancelacionJusto(MOTO_GUAYANA, { ...raul, precioViaje: 120 })?.cargo).toBe(120);
    // Cerca y rápido: el cargo fijo de la ciudad.
    expect(
      cargoCancelacionJusto(MOTO_GUAYANA, {
        ...raul,
        kmAlAceptar: 0.8,
        segundosDesdeAsignacion: 180,
      })?.cargo,
    ).toBe(50);
    // «No se presentó» con el mismo camino y 5 minutos de espera: también por tiempo y distancia.
    expect(
      cargoNoSePresentoJusto(MOTO_GUAYANA, {
        kmAlAceptar: 4.96,
        cobradasHoy: 0,
        segundosDesdeAsignacion: 1154,
        precioViaje: 243,
      }),
    ).toBe(167);
  });

  it('«no se presentó»: lo recorrido con su mínimo, hasta el tope', () => {
    expect(cargoNoSePresentoJusto(MOTO, { kmAlAceptar: 1, cobradasHoy: 0 })).toBe(50);
    expect(cargoNoSePresentoJusto(CARRO, { kmAlAceptar: 4, cobradasHoy: 0 })).toBe(180);
    expect(cargoNoSePresentoJusto(CARRO, { kmAlAceptar: 20, cobradasHoy: 0 })).toBe(250);
  });
});

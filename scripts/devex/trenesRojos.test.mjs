import { describe, expect, it } from 'vitest';
import { esPantalla, medirTrenes } from './trenes-rojos.mjs';

const rojo = (rama, nombre) => ({
  rama,
  conclusion: 'failure',
  trabajos: [{ nombre, conclusion: 'failure' }],
});
const verde = (rama) => ({ rama, conclusion: 'success', trabajos: [] });

describe('C-VERIFY-PANTALLAS-EN-TRENES: medidor de trenes rojos por pantallas (condición 3)', () => {
  it('reconoce las pruebas de pantalla', () => {
    expect(esPantalla('recorrido (tanda 3)')).toBe(true);
    expect(esPantalla('candado-visual')).toBe(true);
    expect(esPantalla('compuerta / pruebas (tanda 1)')).toBe(false);
  });

  it('un tren cuenta una vez; solo cuentan las ramas de tren', () => {
    const m = medirTrenes([
      rojo('fase-tren-a', 'recorrido (tanda 1)'),
      verde('fase-tren-a'),
      verde('fase-tren-b'),
      rojo('fase-tren-c', 'compuerta / lint'),
      rojo('fase-devex-x', 'recorrido (tanda 1)'),
      { rama: 'fase-tren-d', conclusion: 'cancelled', trabajos: [] },
    ]);
    expect(m).toMatchObject({ total: 3, rojos: 2, porPantallas: 1 });
    expect(m.trenesPorPantallas).toEqual(['fase-tren-a']);
  });

  it('EN ROJO: más de uno de cada cinco por pantallas manda volver atrás; uno de cinco, no', () => {
    const cinco = ['a', 'b', 'c', 'd', 'e'].map((x) => verde(`fase-tren-${x}`));
    expect(medirTrenes([...cinco, rojo('fase-tren-a', 'candado-visual')]).volverAtras).toBe(false);
    expect(
      medirTrenes([
        ...cinco,
        rojo('fase-tren-a', 'candado-visual'),
        rojo('fase-tren-b', 'recorrido (tanda 2)'),
      ]).volverAtras,
    ).toBe(true);
    expect(medirTrenes([]).volverAtras).toBe(false);
  });
});

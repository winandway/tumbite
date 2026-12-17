import { describe, expect, it } from 'vitest';
import {
  PRECISION_APROXIMADA_M,
  PRECISION_MALA_M,
  clasePrecision,
  permisoAproximado,
  rangoPrecision,
} from './precisionUbicacion';

/** C-UBICACION-PRECISA (17 dic 2026, Gerencia) — todos los países. */
describe('C-UBICACION-PRECISA: la precisión del GPS del conductor', () => {
  it('clasifica por metros de error', () => {
    expect(clasePrecision(12)).toBe('buena');
    expect(clasePrecision(PRECISION_MALA_M)).toBe('buena');
    expect(clasePrecision(PRECISION_MALA_M + 1)).toBe('mala');
    expect(clasePrecision(PRECISION_APROXIMADA_M)).toBe('mala');
    expect(clasePrecision(PRECISION_APROXIMADA_M + 1)).toBe('aproximada');
    expect(clasePrecision(2000)).toBe('aproximada');
  });
  it('sin dato (apps viejas) no castiga a nadie', () => {
    expect(clasePrecision(null)).toBe('buena');
    expect(clasePrecision(undefined)).toBe('buena');
    expect(clasePrecision(Number.NaN)).toBe('buena');
  });
  it('el rango ordena: buena primero, mala después', () => {
    expect(rangoPrecision(10)).toBeLessThan(rangoPrecision(500));
    expect(rangoPrecision(null)).toBe(rangoPrecision(10));
  });
  it('detecta el permiso aproximado de Android y de iPhone', () => {
    expect(permisoAproximado({ android: { accuracy: 'coarse' } })).toBe(true);
    expect(permisoAproximado({ ios: { accuracy: 'reduced' } })).toBe(true);
    expect(permisoAproximado({ android: { accuracy: 'fine' } })).toBe(false);
    expect(permisoAproximado({ ios: { accuracy: 'full' } })).toBe(false);
    expect(permisoAproximado(null)).toBe(false);
    expect(permisoAproximado({})).toBe(false);
  });
});

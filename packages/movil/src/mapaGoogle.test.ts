import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));

import { esMapaDeGoogle, proveedorDelMapa } from './mapaGoogle';

/** C-MAPA-GOOGLE-EN-IPHONE (26 dic 2026) — todos los países. */
describe('C-MAPA-GOOGLE-EN-IPHONE · qué mapa pinta cada teléfono', () => {
  it('Android siempre es Google y no necesita proveedor', () => {
    expect(esMapaDeGoogle('android', {})).toBe(true);
    expect(proveedorDelMapa('android', { mapaGoogleIphone: true })).toBeUndefined();
  });

  it('iPhone sin la llave es el mapa de Apple: sin ruta de Google', () => {
    expect(esMapaDeGoogle('ios', {})).toBe(false);
    expect(esMapaDeGoogle('ios', null)).toBe(false);
    expect(esMapaDeGoogle('ios', { mapaGoogleIphone: 'si' })).toBe(false);
    expect(proveedorDelMapa('ios', {})).toBeUndefined();
    // Con lo que trae la compilación de hoy (sin la marca).
    expect(esMapaDeGoogle()).toBe(false);
    expect(proveedorDelMapa()).toBeUndefined();
  });

  it('iPhone con la llave es Google', () => {
    expect(esMapaDeGoogle('ios', { mapaGoogleIphone: true })).toBe(true);
    expect(proveedorDelMapa('ios', { mapaGoogleIphone: true })).toBe('google');
  });

  it('la web no es el mapa nativo de Google', () => {
    expect(esMapaDeGoogle('web', { mapaGoogleIphone: true })).toBe(false);
  });
});

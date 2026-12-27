import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({}));
vi.mock('react-native-safe-area-context', () => ({}));
vi.mock('./diseno', () => ({}));
vi.mock('./Hoja', () => ({}));
vi.mock('./fotoPrivada', () => ({}));
const { fotoDeLaTira } = await import('./Galeria');

describe('C-CAMIONES-GALERIA · la tira de fotos', () => {
  it('dice en qué foto quedó, y al estirarla por los lados no se sale', () => {
    expect([0, 170, 200, 375, 760].map((x) => fotoDeLaTira(x, 375, 3))).toEqual([0, 0, 1, 1, 2]);
    expect(fotoDeLaTira(-80, 375, 3)).toBe(0);
    expect(fotoDeLaTira(2000, 375, 3)).toBe(2);
    expect(fotoDeLaTira(100, 0, 3)).toBe(0);
    expect(fotoDeLaTira(0, 375, 0)).toBe(0);
  });
});

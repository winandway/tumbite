import { describe, it, expect } from 'vitest';
import { valida, inicial, esquema } from './llegadaSegura';
describe('Llegada segura', () => {
  it.each([
    [199, 0, true],
    [200, 0, true],
    [201, 0, false],
    [201, 1, true],
    [299, 98, false],
    [300, 100, true],
    [301, 100, false],
    [5056, 10, false],
  ])('distancia %i con precisión %i', (m, p, ok) =>
    expect(valida(inicial, Number(m), Number(p), 1)).toBe(ok),
  );
  it('no confía en datos viejos, futuros o imprecisos', () => {
    for (const edad of [-1, 31, 59, 60, 61]) expect(valida(inicial, 1, 5, edad)).toBe(false);
    expect(valida(inicial, 100, 500, 1)).toBe(false);
    expect(valida(inicial, 201, null, 1)).toBe(false);
  });
  it('no permite configurar distancias o tiempos inseguros', () => {
    for (const cambio of [
      { tope: 301 },
      { radio: 301 },
      { radio: 200, tope: 180 },
      { edad: 61 },
      { ausencia: 0 },
    ])
      expect(esquema.safeParse({ ...inicial, ...cambio }).success).toBe(false);
  });
});

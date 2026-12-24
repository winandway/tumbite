import { describe, expect, it } from 'vitest';
import { javaDeEstaMac } from './guardia-nube.mjs';

/** C-COMPILA-EN-ESTA-MAC (23 dic 2026): se compila en las dos Macs y cada una tiene Java en su sitio. */
describe('javaDeEstaMac', () => {
  const lugares = ['/chip-apple/java', '/intel/java'];
  it('usa el Java 17 que exista en esta computadora, en orden', () => {
    expect(javaDeEstaMac((p) => p === '/intel/java', lugares)).toBe('/intel/java');
    expect(javaDeEstaMac(() => true, lugares)).toBe('/chip-apple/java');
  });
  it('sin Java 17 lo dice claro en vez de apuntar a una carpeta que no está', () => {
    expect(() => javaDeEstaMac(() => false, lugares)).toThrow(/Java 17/);
  });
});

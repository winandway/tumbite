import { describe, expect, it } from 'vitest';
import { edadEnAnios } from './edadRepartidor';

/**
 * C-EDAD-NO-NEGATIVA (4 dic 2026): una fecha de nacimiento mal escrita (en el futuro) no puede producir
 * «Esta persona tiene -1 años» ni frenar la aprobación de una persona adulta. Se trata como desconocida.
 */
describe('C-EDAD-NO-NEGATIVA: una fecha imposible no da una edad negativa', () => {
  const hoy = new Date(Date.UTC(2026, 11, 4));

  it('calcula bien una fecha normal', () => {
    expect(edadEnAnios('1986-11-07', hoy)).toBe(40);
    expect(edadEnAnios('1986-12-05', hoy)).toBe(39);
  });

  it('una fecha en el futuro devuelve null, nunca un número negativo', () => {
    expect(edadEnAnios('2027-11-07', hoy)).toBeNull();
    expect(edadEnAnios('2026-12-31', hoy)).toBeNull();
  });

  it('una edad imposible tampoco cuenta', () => {
    expect(edadEnAnios('1850-01-01', hoy)).toBeNull();
  });

  it('lo que no es una fecha, null', () => {
    expect(edadEnAnios(null, hoy)).toBeNull();
    expect(edadEnAnios('07/11/1986', hoy)).toBeNull();
  });
});

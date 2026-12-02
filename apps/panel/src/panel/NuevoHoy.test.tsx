import { describe, expect, it } from 'vitest';
import { esDeHoy } from './NuevoHoy';

/** C-LISTAS-MAS-NUEVO-ARRIBA: «Nuevo hoy» con el día de quien mira, no el de Greenwich. */
describe('C-LISTAS-MAS-NUEVO-ARRIBA · Nuevo hoy', () => {
  it('una cuenta de hace un rato es de hoy; una de ayer no', () => {
    const ahora = new Date();
    const utc = (d: Date) => d.toISOString().slice(0, 19).replace('T', ' ');
    expect(esDeHoy(utc(new Date(ahora.getTime() - 60_000)), ahora)).toBe(true);
    expect(esDeHoy(utc(new Date(ahora.getTime() - 86_400_000 - 60_000)), ahora)).toBe(false);
    expect(esDeHoy(null, ahora)).toBe(false);
    expect(esDeHoy('basura', ahora)).toBe(false);
  });
});

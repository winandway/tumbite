import { describe, expect, it } from 'vitest';
import { horaEscrita, horaLegible, leerHora } from './camiones';

describe('C-CAMIONES-HORA: lo que escribe la persona es la hora que queda', () => {
  it.each([
    ['8', '', '08:00'],
    ['830', '', '08:30'],
    ['8:30', 'pm', '20:30'],
    ['11', '', '11:00'],
    ['12', '', '12:00'],
    ['12', 'am', '00:00'],
    ['2', '', '14:00'],
    ['2', 'am', '02:00'],
    ['1430', '', '14:30'],
    ['00:15', '', '00:15'],
    ['8:3', '', ''],
    ['25', '', ''],
    ['860', '', ''],
    ['', 'am', ''],
  ] as const)('«%s» con %s queda en %s', (texto, mitad, hora) => {
    expect(leerHora(texto, mitad)).toBe(hora);
  });

  it('lo que se vuelve a poner en la casilla se lee igual, a cualquier hora del día', () => {
    for (let h = 0; h < 24; h++) {
      const hora = `${String(h).padStart(2, '0')}:45`;
      expect(leerHora(horaEscrita(hora), h >= 12 ? 'pm' : 'am')).toBe(hora);
    }
    expect(horaLegible('14:30', 'es')).toBe('2:30 p. m.');
  });
});

import { describe, expect, it } from 'vitest';
import { PASOS_ASISTENTE, turnosDeHorarioSimple } from './asistenteLogica';

// C-ASISTENTE-COMERCIO: el horario del asistente es «estos días, de tal a tal hora».
describe('C-ASISTENTE-COMERCIO: el asistente', () => {
  it('va de los productos a encender, en ese orden', () => {
    expect(PASOS_ASISTENTE).toEqual(['productos', 'portada', 'horario', 'encender']);
  });
  it('arma un turno por día elegido', () => {
    expect(turnosDeHorarioSimple([6, 1, 1], '09:00', '21:30')).toEqual([
      { dia: 1, abre: '09:00', cierra: '21:30' },
      { dia: 6, abre: '09:00', cierra: '21:30' },
    ]);
  });
  it('no deja guardar sin días ni con horas mal escritas', () => {
    expect(turnosDeHorarioSimple([], '09:00', '21:00')).toBeNull();
    expect(turnosDeHorarioSimple([1], '9', '21:00')).toBeNull();
    expect(turnosDeHorarioSimple([1], '25:00', '21:00')).toBeNull();
    expect(turnosDeHorarioSimple([1], '09:00', '09:00')).toBeNull();
  });
});

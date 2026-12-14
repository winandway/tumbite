import { describe, expect, it } from 'vitest';
import {
  TEXTOS_PANEL_RANGO_FUNDADOR,
  TEXTOS_RANGO_FUNDADOR,
  ciudadCorta,
  cuposFundador,
  leerRangoFundador,
  topeFundadorDe,
} from './rangoFundador';

// C-RANGO-FUNDADOR: los números de fábrica, las cuentas del tope y los textos bilingües.
describe('C-RANGO-FUNDADOR · la pieza compartida', () => {
  it('Valencia 500, El Vigía 300, las demás 300; lo guardado por el dueño manda', () => {
    expect(topeFundadorDe('VE-CAR-VALENCIA')).toBe(500);
    expect(topeFundadorDe('VE-MER-ELVIGIA')).toBe(300);
    expect(topeFundadorDe('VE-BOL-GUAYANA')).toBe(300);
    expect(topeFundadorDe('VE-CAR-VALENCIA', 650)).toBe(650);
    expect(topeFundadorDe('VE-CAR-VALENCIA', 0)).toBe(0);
  });

  it('los cupos nunca son negativos y dicen cuántos quedaron por encima de un tope bajado', () => {
    expect(cuposFundador(500, 178)).toEqual({
      tope: 500,
      fundadores: 178,
      quedan: 322,
      porEncima: 0,
    });
    expect(cuposFundador(100, 178)).toEqual({
      tope: 100,
      fundadores: 178,
      quedan: 0,
      porEncima: 78,
    });
  });

  it('el distintivo lleva su número y su ciudad corta, en español y en inglés', () => {
    const r = { numero: 27, ciudad: ciudadCorta('Valencia, Carabobo') };
    expect(TEXTOS_RANGO_FUNDADOR.es.insignia(r)).toBe('Conductor fundador #27 · Valencia');
    expect(TEXTOS_RANGO_FUNDADOR.en.insignia(r)).toBe('Founding driver #27 · Valencia');
    expect(TEXTOS_RANGO_FUNDADOR.es.orgullo).toBe(
      'Fuiste de los primeros en mover tu ciudad con Divoox.',
    );
    expect(TEXTOS_RANGO_FUNDADOR.en.orgullo).toBe(
      'You were one of the first to move your city with Divoox.',
    );
    expect(TEXTOS_RANGO_FUNDADOR.es.insignia({ numero: 3, ciudad: '' })).toBe(
      'Conductor fundador #3',
    );
  });

  it('lo que llega mal del servidor no dibuja un distintivo', () => {
    expect(leerRangoFundador(null)).toBeNull();
    expect(leerRangoFundador({ numero: 0, ciudad: 'Valencia' })).toBeNull();
    expect(leerRangoFundador({ numero: 2.5 })).toBeNull();
    expect(leerRangoFundador({ numero: 4, ciudad: 'El Vigía, Mérida' })).toEqual({
      numero: 4,
      ciudad: 'El Vigía',
    });
  });

  it('el panel tiene los mismos textos en los dos idiomas', () => {
    expect(Object.keys(TEXTOS_PANEL_RANGO_FUNDADOR.en).sort()).toEqual(
      Object.keys(TEXTOS_PANEL_RANGO_FUNDADOR.es).sort(),
    );
    expect(Object.keys(TEXTOS_RANGO_FUNDADOR.en).sort()).toEqual(
      Object.keys(TEXTOS_RANGO_FUNDADOR.es).sort(),
    );
    expect(TEXTOS_PANEL_RANGO_FUNDADOR.es.porEncima(3)).toMatch(/conservan su rango/);
    expect(TEXTOS_PANEL_RANGO_FUNDADOR.en.porEncima(3)).toMatch(/keep it/);
  });
});

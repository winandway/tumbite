import { describe, expect, it } from 'vitest';
import { textoDistanciaLlegada, umbralInicioLejos } from './llegadaLejos';

/**
 * C-DISTANCIA-POR-PAIS (26 dic 2026, visto en el emulador en Michigan): «¿Ya vas en el viaje?» le decía
 * «1.8 km» al pasajero de Estados Unidos. La unidad la decide el país del viaje, nunca el idioma.
 */
describe('la distancia del inicio del viaje va por país', () => {
  it('Estados Unidos y Puerto Rico: millas (pies de cerca), también en español', () => {
    expect(textoDistanciaLlegada(1800, 'en', 'US')).toBe('1.1 mi');
    expect(textoDistanciaLlegada(1800, 'es', 'US')).toBe('1.1 mi');
    expect(textoDistanciaLlegada(1800, 'es', 'PR')).toBe('1.1 mi');
    expect(textoDistanciaLlegada(450, 'en', 'US')).toBe('0.3 mi');
    expect(textoDistanciaLlegada(100, 'en', 'US')).toBe('328 ft');
  });
  it('el resto: metros y kilómetros, también en inglés', () => {
    expect(textoDistanciaLlegada(1800, 'es', 'VE')).toBe('1,8 km');
    expect(textoDistanciaLlegada(1800, 'en', 'VE')).toBe('1.8 km');
    expect(textoDistanciaLlegada(452, 'en', 'CO')).toBe('450 m');
  });
  it('«lejos» para iniciar: 0.6 millas en Estados Unidos y 1 km en el resto', () => {
    expect(umbralInicioLejos('es', 'US')).toBe('0.6 millas');
    expect(umbralInicioLejos('en', 'US')).toBe('0.6 miles');
    expect(umbralInicioLejos('es', 'VE')).toBe('1 km');
    expect(umbralInicioLejos('en', 'VE')).toBe('1 km');
  });
});

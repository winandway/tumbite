import { describe, expect, it } from 'vitest';
import {
  CODIGO_CIUDAD,
  CODIGO_CIUDAD_NUEVA,
  idiomaDeCiudad,
  idiomaDeFabrica,
  zonaDeFabrica,
} from './zonaPorPais';
import { PAISES } from './pais/paises';
import { CIUDAD_ICA } from './perfilPeru';

describe('C-ZONA-POR-PAIS: una ciudad nueva nace con la moneda y la hora de su país', () => {
  it('Perú en soles y hora de Lima, igual que la ciudad de Ica', () => {
    expect(zonaDeFabrica('pe')).toEqual({
      moneda: CIUDAD_ICA.moneda,
      zonaHoraria: CIUDAD_ICA.zonaHoraria,
    });
  });
  it('Venezuela cobra en dólares con hora de Caracas; lo desconocido, como Estados Unidos', () => {
    expect(zonaDeFabrica('VE')).toEqual({ moneda: 'USD', zonaHoraria: 'America/Caracas' });
    expect(zonaDeFabrica('US')).toEqual({ moneda: 'USD', zonaHoraria: 'America/New_York' });
    expect(zonaDeFabrica('ZZ')).toEqual(zonaDeFabrica('US'));
    expect(zonaDeFabrica(null)).toEqual(zonaDeFabrica('US'));
  });
});

describe('C-ZONA-IDIOMA: el idioma de la ciudad', () => {
  it('nace del país: Estados Unidos en inglés; los de habla hispana, en español', () => {
    expect(idiomaDeFabrica('us')).toBe('en');
    for (const p of ['VE', 'PE', 'CO', 'MX', 'CL', 'PY', 'EC', 'AR'])
      expect(idiomaDeFabrica(p), p).toBe('es');
    for (const p of Object.values(PAISES)) expect(idiomaDeFabrica(p.iso)).toBe(p.idioma);
    expect(idiomaDeFabrica('ZZ')).toBe('en');
  });
  it('de respaldo para quien no tiene idioma: el de la ciudad, y español en un país de habla hispana', () => {
    expect(idiomaDeCiudad({ pais: 'US', idioma: 'es' })).toBe('es');
    expect(idiomaDeCiudad({ pais: 'US', idioma: 'en' })).toBe('en');
    expect(idiomaDeCiudad({ pais: 'US', idioma: null })).toBe('en');
    // Las ciudades de Venezuela que nacieron en inglés no le escriben en inglés a nadie.
    expect(idiomaDeCiudad({ pais: 'VE', idioma: 'en' })).toBe('es');
  });
});

describe('C-CARRO-EEUU: el código de una ciudad', () => {
  it('una que ya existe puede tener dos partes; una nueva lleva su estado', () => {
    for (const id of ['US-MI-NOVI', 'US-NOVI', 'US-NOVI-1234', 'VE-SANCARLOSDELZULIA'])
      expect(CODIGO_CIUDAD.test(id), id).toBe(true);
    for (const id of ['NOVI', 'US-', 'us-novi', 'US-N', 'US--NOVI', 'US NOVI'])
      expect(CODIGO_CIUDAD.test(id), id).toBe(false);
    expect(CODIGO_CIUDAD_NUEVA.test('US-MI-NOVI')).toBe(true);
    expect(CODIGO_CIUDAD_NUEVA.test('US-NOVI')).toBe(false);
  });
});

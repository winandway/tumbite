import { describe, expect, it } from 'vitest';
import {
  CIUDADES_RESTRINGIDAS,
  CODIGOS_RESTRINGIDOS,
  PAISES_RESTRINGIDOS,
  esRutaRestringida,
} from '@tumbite/compartido';
import { CIUDADES, COCINAS, PAISES } from './cobertura';

/**
 * C-SIN-JURISDICCIONES-RESTRINGIDAS (15 dic 2026, Richard por Gerencia): Stripe pidió sacar toda referencia
 * a Cuba del sitio (política de negocios restringidos); si no se responde, pueden cerrar la cuenta de
 * cobros. Cuba, Irán, Corea del Norte, Siria, Crimea, Donetsk y Luhansk no pueden aparecer en la lista de
 * cobertura, en el mapa del sitio ni en los selectores de país (que salen de esa misma lista). Falla en
 * rojo en la compuerta aunque nadie la mire.
 */
describe('C-SIN-JURISDICCIONES-RESTRINGIDAS · la cobertura del sitio', () => {
  it('ningún país de la lista de cobertura es una jurisdicción restringida', () => {
    const malos = PAISES.filter(
      (p) => CODIGOS_RESTRINGIDOS.includes(p.codigo ?? '') || PAISES_RESTRINGIDOS.includes(p.slug),
    ).map((p) => p.slug);
    expect(malos).toEqual([]);
  });

  it('ninguna ciudad de cobertura es de esas jurisdicciones ni cuelga de ellas', () => {
    const malos = CIUDADES.filter(
      (c) => CIUDADES_RESTRINGIDAS.includes(c.slug) || PAISES_RESTRINGIDOS.includes(c.pais ?? ''),
    ).map((c) => c.slug);
    expect(malos).toEqual([]);
  });

  it('las direcciones del mapa del sitio (países, ciudades y comidas) no incluyen ninguna', () => {
    const direcciones = [
      ...PAISES.map((p) => `/country/${p.slug}`),
      ...CIUDADES.map((c) => `/city/${c.slug}`),
      ...COCINAS.map((c) => `/food/${c.slug}`),
    ];
    expect(direcciones.filter((d) => esRutaRestringida(d) || esRutaRestringida(`/es${d}`))).toEqual(
      [],
    );
  });

  it('la cocina cubana sigue: es un tipo de restaurante, no un país', () => {
    expect(COCINAS.some((c) => c.slug === 'cuban')).toBe(true);
    expect(esRutaRestringida('/food/cuban')).toBe(false);
  });
});

describe('C-SIN-JURISDICCIONES-RESTRINGIDAS · reconocer la dirección', () => {
  it('todas las variantes de Cuba y de las otras jurisdicciones se reconocen', () => {
    for (const ruta of [
      '/country/cuba',
      '/es/country/cuba',
      '/country/cuba/',
      '/country/Cuba',
      '/country/cuba.html',
      '/es/country/iran',
      '/country/north-korea',
      '/country/syria',
      '/country/crimea',
      '/country/donetsk',
      '/country/luhansk',
      '/city/la-habana',
      '/es/city/havana',
    ])
      expect(esRutaRestringida(ruta), ruta).toBe(true);
  });

  it('un país o una ciudad normal no se confunde', () => {
    for (const ruta of ['/country/colombia', '/es/country/venezuela', '/city/miami', '/food/cuban'])
      expect(esRutaRestringida(ruta), ruta).toBe(false);
  });
});

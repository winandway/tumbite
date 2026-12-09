import { describe, expect, it } from 'vitest';
import { TEXTOS_SIN_CONDUCTORES, textoSinConductores } from './textosSinConductores';

/**
 * C-SIN-CONDUCTORES-CERCA (6 dic 2026) — todos los países. Lo que lee el pasajero sin conductores
 * cerca: la sugerencia del otro servicio va solo si de ese sí hay, y nunca se nombra una ciudad.
 */
describe('C-SIN-CONDUCTORES-CERCA · textos del pasajero', () => {
  it('antes de pedir: «no hay» y la sugerencia solo si del otro servicio hay', () => {
    expect(textoSinConductores('es', 'carro', 'moto')).toBe(
      'Ahora no hay Autodrivers conectados cerca. Prueba con Moto',
    );
    expect(textoSinConductores('es', 'moto', 'carro')).toBe(
      'Ahora no hay Motodrivers conectados cerca. Prueba con Carro',
    );
    expect(textoSinConductores('es', 'carro', null)).toBe(
      'Ahora no hay Autodrivers conectados cerca.',
    );
    expect(textoSinConductores('en', 'carro', 'moto')).toBe(
      'No car drivers are online near you right now. Try Moto',
    );
    expect(TEXTOS_SIN_CONDUCTORES.es.avisame).toBe('Avísame cuando haya uno');
  });

  it('en la búsqueda, la verdad: «Todavía no hay conductores conectados cerca. Seguimos buscando y te avisamos»', () => {
    const es = TEXTOS_SIN_CONDUCTORES.es;
    expect(`${es.buscandoTitulo}. ${es.buscandoCuerpo}`).toBe(
      'Todavía no hay conductores conectados cerca. Seguimos buscando y te avisamos.',
    );
    for (const t of [TEXTOS_SIN_CONDUCTORES.es, TEXTOS_SIN_CONDUCTORES.en])
      expect(JSON.stringify(t)).not.toMatch(/Miami|Vigía|Caracas|Novi|Ica|Guayana/);
  });
});

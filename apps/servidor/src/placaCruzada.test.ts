import { describe, expect, it } from 'vitest';
import { cruceDePlacas, normalizarPlaca } from './placaCruzada';

/**
 * C-PLACA-CRUZADA (5 dic 2026, Richard): la placa de la foto de la placa se cruza con la del registro
 * del vehículo y con la que escribió el conductor, para que el equipo lo vea en la ficha.
 */
describe('C-PLACA-CRUZADA: la placa de la foto contra el registro', () => {
  const docs = (placaFoto: string, placaRegistro: string) => [
    { id: 'f', tipo: 'foto_placa', placaLeida: placaFoto },
    { id: 'r', tipo: 'registro', placaLeida: placaRegistro },
  ];

  it('la misma placa en los dos dice «igual»', () => {
    const c = cruceDePlacas(docs('AH4JQ2T', 'AH4JQ2T'), 'AH4JQ2T');
    expect(c.get('f')?.estado).toBe('igual');
    expect(c.get('r')?.estado).toBe('igual');
    expect(c.get('f')?.placa).toBe('AH4JQ2T');
  });

  it('placas distintas dicen «distinta» y muestran contra qué se comparó', () => {
    const c = cruceDePlacas(docs('AH4JQ2T', 'AH4JQ3T'), 'AH4JQ2T');
    expect(c.get('f')?.estado).toBe('distinta');
    expect(c.get('f')?.contra).toBe('AH4JQ3T');
    expect(c.get('r')?.estado).toBe('distinta');
    expect(c.get('r')?.contra).toBe('AH4JQ2T');
  });

  it('aguanta guiones, espacios y minúsculas', () => {
    const c = cruceDePlacas(docs('ah4-jq2t', 'AH4 JQ2T'), 'AH4JQ2T');
    expect(c.get('f')?.estado).toBe('igual');
    expect(c.get('r')?.estado).toBe('igual');
    expect(normalizarPlaca('ah4-jq2t')).toBe('AH4JQ2T');
  });

  it('sin registro, se compara con la placa escrita', () => {
    const c = cruceDePlacas([{ id: 'f', tipo: 'foto_placa', placaLeida: 'AH4JQ2T' }], 'AH4JQ2T');
    expect(c.get('f')).toEqual({ estado: 'igual', placa: 'AH4JQ2T', contra: 'AH4JQ2T' });
  });

  it('si no hay con qué comparar, la deja «unica» (una persona decide)', () => {
    const c = cruceDePlacas([{ id: 'f', tipo: 'foto_placa', placaLeida: 'AH4JQ2T' }], null);
    expect(c.get('f')?.estado).toBe('unica');
  });

  it('una foto sin placa leída no inventa un cruce', () => {
    const c = cruceDePlacas(docs('', ''), 'AH4JQ2T');
    expect(c.size).toBe(0);
  });
});

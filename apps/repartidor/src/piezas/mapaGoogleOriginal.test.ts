import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { propsMapaGoogleOriginal, temaMapaDriver } from './mapaGoogleOriginalLogica';

/**
 * C-DRIVER-MAPA-GOOGLE (20 dic 2026, orden de Richard) — todos los países · solo Driver. El mapa
 * principal de Driver (inicio, oferta y viaje) es el de Google tal como viene: negocios y edificios
 * a la vista. Las demás apps y la web siguen con el estilo de Divoox (C-MAPA-SIEMPRE-CLARO).
 */
const leer = (r: string) => readFileSync(join(import.meta.dirname, r), 'utf8');

describe('C-DRIVER-MAPA-GOOGLE: el mapa original de Google en Driver', () => {
  it('sin estilo propio, con puntos de interés y edificios en relieve', () => {
    expect(propsMapaGoogleOriginal('dia')).toEqual({
      customMapStyle: undefined,
      userInterfaceStyle: 'light',
      showsPointsOfInterests: true,
      showsBuildings: true,
      showsIndoors: false,
    });
  });

  it('de noche usa el modo oscuro del propio mapa, no una paleta nuestra', () => {
    const noche = propsMapaGoogleOriginal('noche');
    expect(noche.userInterfaceStyle).toBe('dark');
    expect(noche.customMapStyle).toBeUndefined();
  });

  it('«Claro» y «Oscuro» mandan; en «Automático» sigue al teléfono', () => {
    expect(temaMapaDriver('oscuro', false)).toBe('noche');
    expect(temaMapaDriver('claro', true)).toBe('dia');
    expect(temaMapaDriver('auto', true)).toBe('noche');
    expect(temaMapaDriver('auto', false)).toBe('dia');
    expect(temaMapaDriver('auto', null)).toBe('dia');
  });

  it('el mapa principal de Driver lo aplica después de los colores de la pieza única', () => {
    const s = leer('Mapa.tsx');
    expect(s).toContain('useMapaGoogleOriginal()');
    expect(s).toMatch(/\{\.\.\.coloresMapa\}\s*\{\.\.\.googleOriginal\}/);
  });

  it('la pieza única de las demás apps no cambia (sigue el estilo de Divoox)', () => {
    const s = leer('../../../../packages/movil/src/mapaDivoox.tsx');
    expect(s).toMatch(/showsBuildings: false/);
    expect(s).toContain('showsPointsOfInterests: false');
  });
});

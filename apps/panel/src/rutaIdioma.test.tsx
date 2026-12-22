import { describe, expect, it } from 'vitest';
import { conIdioma, enChino, enEspanol, sinIdioma } from './rutaIdioma';

/** Candado C-INGLES-PRINCIPAL: el inglés va sin prefijo y el español bajo /es. */
describe('direcciones por idioma', () => {
  it('pasa de un idioma al otro sin tocar el panel ni las apps', () => {
    expect(conIdioma('/country/brazil', 'es')).toBe('/es/country/brazil');
    expect(conIdioma('/', 'es')).toBe('/es');
    expect(conIdioma('/es/country/brazil', 'en')).toBe('/country/brazil');
    expect(conIdioma('/es', 'en')).toBe('/');
    expect(conIdioma('/panel/orders', 'es')).toBe('/panel/orders');
    expect(conIdioma('/app/', 'es')).toBe('/app/');
    expect(conIdioma('/repartidor/', 'es')).toBe('/repartidor/');
    expect(conIdioma('/es/docs', 'es')).toBe('/es/docs');
    expect(enEspanol('/estados')).toBe(false);
    expect(sinIdioma('/es/how-it-works')).toBe('/how-it-works');
  });

  // C-FLEX-DOCS-CHINO: el chino existe solo en Docs (/zh/docs), con las mismas palabras en inglés.
  it('reconoce /zh solo en Docs y lo quita al cambiar de idioma', () => {
    expect(enChino('/zh/docs')).toBe(true);
    expect(enChino('/zh/docs/business/flex-api')).toBe(true);
    expect(enChino('/zh')).toBe(false);
    expect(enChino('/zh/how-it-works')).toBe(false);
    expect(enChino('/docs/business/flex-api')).toBe(false);
    expect(sinIdioma('/zh/docs/business/flex-api')).toBe('/docs/business/flex-api');
    expect(sinIdioma('/zh/how-it-works')).toBe('/zh/how-it-works');
    expect(conIdioma('/zh/docs', 'es')).toBe('/es/docs');
  });
});

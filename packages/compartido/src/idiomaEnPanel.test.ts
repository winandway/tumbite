import { describe, expect, it } from 'vitest';
import { idiomaDeDireccion, panelEnIdioma } from './idiomaEnPanel';

// C-PANEL-EN-IDIOMA-DE-LA-APP (13 dic 2026): con la app en inglés y el teléfono en español, «Change
// name, email, or password» abría la Configuración web EN ESPAÑOL (el panel seguía al teléfono).
describe('el panel que abre una app llega en el idioma de la app', () => {
  it('agrega el idioma a la dirección, con o sin otros parámetros', () => {
    expect(panelEnIdioma('/panel/settings', 'en')).toBe('/panel/settings?idioma=en');
    expect(panelEnIdioma('/panel/settings?vista=app', 'en')).toBe(
      '/panel/settings?vista=app&idioma=en',
    );
    expect(panelEnIdioma('/panel/earnings', 'es')).toBe('/panel/earnings?idioma=es');
  });

  it('cambia el idioma que ya traía, nunca lo repite', () => {
    expect(panelEnIdioma('/panel/settings?idioma=es&vista=app', 'en')).toBe(
      '/panel/settings?vista=app&idioma=en',
    );
  });

  it('el panel lee el idioma de la dirección; otro valor no cuenta', () => {
    expect(idiomaDeDireccion('?vista=app&idioma=en')).toBe('en');
    expect(idiomaDeDireccion('?idioma=es')).toBe('es');
    expect(idiomaDeDireccion('?idioma=fr')).toBeNull();
    expect(idiomaDeDireccion('')).toBeNull();
  });
});

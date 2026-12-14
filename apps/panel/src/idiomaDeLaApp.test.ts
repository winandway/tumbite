import { afterEach, describe, expect, it, vi } from 'vitest';
import { idiomaElegido, leerIdioma } from './idioma';

// C-PANEL-EN-IDIOMA-DE-LA-APP: la página que abre la app manda sobre el idioma del teléfono.
describe('el panel abierto desde la app', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('con la app en inglés y el teléfono en español, sale en inglés y lo recuerda', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('es-VE');
    localStorage.setItem('tumbite.idioma', 'es');
    window.history.replaceState(null, '', '/panel/settings?vista=app&idioma=en');
    expect(leerIdioma()).toBe('en');
    expect(idiomaElegido()).toBe('en');
    window.history.replaceState(null, '', '/panel/settings');
    expect(leerIdioma()).toBe('en');
  });

  it('sin idioma en la dirección, todo sigue como antes', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('es-VE');
    window.history.replaceState(null, '', '/panel/settings');
    expect(leerIdioma()).toBe('es');
    expect(idiomaElegido()).toBeNull();
  });
});

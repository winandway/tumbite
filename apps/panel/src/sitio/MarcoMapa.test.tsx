import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MarcoMapa } from './MarcoMapa';

/**
 * C-MAPA-EN-MARCO (26 dic 2026): lo que corre dentro del marco. Solo escucha a la página que lo
 * enmarca (mismo sitio) y solo le contesta a nuestro propio origen.
 */
const LLAVE = `AIza${'k'.repeat(35)}`;
const PINTAR = {
  divooxMapa: 'pintar',
  datos: {
    idioma: 'es',
    centro: { lat: 10.5, lng: -66.9 },
    alto: 320,
    etiqueta: 'Mapa para marcar el punto',
    puntos: [],
  },
};

function mensaje(datos: unknown, origen: string, fuente: unknown) {
  const e = new MessageEvent('message', { data: datos, origin: origen });
  Object.defineProperty(e, 'source', { value: fuente });
  act(() => {
    window.dispatchEvent(e);
  });
}

describe('C-MAPA-EN-MARCO · el marco del mapa', () => {
  const real = Object.getOwnPropertyDescriptor(window, 'parent');
  afterEach(() => {
    vi.unstubAllEnvs();
    if (real) Object.defineProperty(window, 'parent', real);
  });
  function enmarcar() {
    const pagina = { postMessage: vi.fn() };
    Object.defineProperty(window, 'parent', { value: pagina, configurable: true });
    return pagina;
  }

  it('avisa que está listo solo a nuestro sitio y pinta lo que le manda su página', () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_WEB_KEY', LLAVE);
    const pagina = enmarcar();
    render(<MarcoMapa />);
    expect(pagina.postMessage).toHaveBeenCalledWith(
      { divooxMapa: 'listo' },
      window.location.origin,
    );
    expect(screen.queryByRole('button', { name: 'Ver en el mapa' })).toBeNull();
    mensaje(PINTAR, window.location.origin, pagina);
    // Bajo demanda, como siempre: Google se carga cuando la persona toca el botón.
    expect(screen.getByRole('button', { name: 'Ver en el mapa' })).toBeTruthy();
    expect(document.querySelectorAll('script[src*="maps.googleapis.com"]')).toHaveLength(0);
  });

  it('no hace caso a otro sitio ni a otra ventana', () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_WEB_KEY', LLAVE);
    const pagina = enmarcar();
    render(<MarcoMapa />);
    mensaje(PINTAR, 'https://otro-sitio.example', pagina);
    mensaje(PINTAR, window.location.origin, {});
    expect(screen.queryByRole('button', { name: 'Ver en el mapa' })).toBeNull();
  });

  it('abierto solo, fuera de un marco, no muestra nada ni habla con nadie', () => {
    vi.stubEnv('VITE_GOOGLE_MAPS_WEB_KEY', LLAVE);
    const { container } = render(<MarcoMapa />);
    mensaje(PINTAR, window.location.origin, window);
    expect(container.innerHTML).toBe('');
  });
});

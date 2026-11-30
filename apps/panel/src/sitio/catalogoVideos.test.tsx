import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { videoDeGuia, videosEnSuIdioma } from '@tumbite/compartido';
import { App } from '../App';
import { Docs } from './docs/Docs';

/**
 * C-CATALOGO-VIDEOS (30 nov 2026): el catálogo único de videos publicados alimenta la franja «Mira
 * nuestros videos» de la portada y la guía de Docs que explica lo mismo.
 */
describe('C-CATALOGO-VIDEOS en la web', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('la franja de la portada en español lista los tres videos más nuevos y enlaza «Marketing y tutoriales»', () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 404 }));
    window.history.pushState(null, '', '/es');
    render(<App />);
    const franja = screen.getByRole('region', { name: 'Mira nuestros videos' });
    const enlaces = [...franja.querySelectorAll('.franja-videos-lista a')].map((a) =>
      a.getAttribute('href'),
    );
    expect(enlaces).toEqual([
      ...videosEnSuIdioma('es')
        .slice(0, 3)
        .map((v) => `/es/docs/marketing/${v.id}`),
      '/es/docs/marketing',
    ]);
  });

  it('la guía «Pedir un viaje en moto» muestra su video publicado', () => {
    const video = videoDeGuia('ordering/ride-moto');
    expect(video).not.toBeNull();
    render(<Docs ruta="/docs/ordering/ride-moto" idioma="es" videos={[]} />);
    const caja = screen.getByTestId('video-publicado');
    expect(caja.querySelector('a')).toHaveAttribute('href', `/es/docs/marketing/${video!.id}`);
  });
});

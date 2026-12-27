// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-ANUNCIO-NO-TAPA-CHAT (26 dic 2026, Richard) — todos los países. El anuncio de la portada nunca sale
 * encima del chat de soporte, y con el anuncio puesto la burbuja abre el chat al primer toque.
 */
const ID = 'restaurantes-divoox-2027';
const VISTO = `divoox:anuncio-interno:${ID}`;
const PERSONA = 'divoox:anuncios:persona';
const HOY = new Date(2026, 11, 27, 12);

/** Una carga de la página: módulos nuevos, y el servidor contesta los anuncios cuando `contestar`. */
async function cargaNueva() {
  vi.resetModules();
  const llamadas: string[] = [];
  let contestar: () => void = () => undefined;
  const espera = new Promise<void>((r) => (contestar = r));
  const json = (d: unknown, status = 200) =>
    new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const ruta = String(url);
    llamadas.push(`${init?.method ?? 'GET'} ${ruta}`);
    if (ruta.endsWith('/datos/anuncios-internos')) {
      await espera;
      return json({ vivos: [ID] });
    }
    return ruta.endsWith('/cuentas/yo') ? json({}, 401) : json({});
  });
  const { AnuncioInternoWeb } = await import('./AnuncioInternoWeb');
  const { ChatSoporte } = await import('./ChatSoporte');
  return {
    pintar: (idioma: 'es' | 'en' = 'es') =>
      render(
        <>
          <AnuncioInternoWeb idioma={idioma} ahora={HOY} />
          <ChatSoporte idioma={idioma} />
        </>,
      ),
    contestar: async () => {
      await waitFor(() => expect(llamadas).toContain('GET /datos/anuncios-internos'));
      await act(async () => {
        contestar();
        await new Promise((r) => setTimeout(r, 30));
      });
    },
    alcances: () => llamadas.filter((l) => l.startsWith('POST') && l.endsWith('/alcance')),
  };
}
const tocarBurbuja = async () => {
  await userEvent.click(screen.getByTestId('chat-soporte-burbuja'));
  expect(screen.getByTestId('chat-soporte')).toBeTruthy();
};
const cerrarChat = () => userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
const anuncio = () => screen.queryByTestId('anuncio-interno');

describe('C-ANUNCIO-NO-TAPA-CHAT', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('sin abrir el chat, el anuncio sale y cuenta como siempre', async () => {
    const w = await cargaNueva();
    w.pintar();
    await w.contestar();
    expect(anuncio()).not.toBeNull();
    expect(w.alcances()).toHaveLength(1);
  });

  it('con el chat abierto no sale, aunque la respuesta llegue después, y no cuenta nada', async () => {
    const w = await cargaNueva();
    w.pintar();
    await tocarBurbuja();
    await w.contestar();
    expect(anuncio()).toBeNull();
    expect(screen.getByTestId('chat-soporte')).toBeTruthy();
    expect(localStorage.getItem(VISTO)).toBeNull();
    expect(localStorage.getItem(PERSONA)).toBeNull();
    expect(w.alcances()).toHaveLength(0);
  });

  it('al cerrar el chat no salta, ni al volver a la portada; en la próxima carga sí', async () => {
    const w = await cargaNueva();
    const pagina = w.pintar();
    await tocarBurbuja();
    await w.contestar();
    await cerrarChat();
    expect(screen.queryByTestId('chat-soporte')).toBeNull();
    expect(anuncio()).toBeNull();
    // Va a otra página y vuelve a la portada, sin recargar.
    pagina.unmount();
    w.pintar();
    await w.contestar();
    expect(anuncio()).toBeNull();
    expect(localStorage.getItem(VISTO)).toBeNull();
    cleanup();

    const otra = await cargaNueva();
    otra.pintar();
    await otra.contestar();
    expect(anuncio()).not.toBeNull();
    expect(otra.alcances()).toHaveLength(1);
  });

  it('si el chat se abrió y se cerró antes de la respuesta, tampoco sale ni cuenta', async () => {
    const w = await cargaNueva();
    w.pintar();
    await tocarBurbuja();
    await cerrarChat();
    await w.contestar();
    expect(anuncio()).toBeNull();
    expect(localStorage.getItem(VISTO)).toBeNull();
    expect(w.alcances()).toHaveLength(0);
  });

  for (const idioma of ['es', 'en'] as const)
    it(`con el anuncio puesto, la burbuja abre el chat y lo quita; queda visto, no cerrado (${idioma})`, async () => {
      const w = await cargaNueva();
      w.pintar(idioma);
      await w.contestar();
      expect(anuncio()).not.toBeNull();
      await tocarBurbuja();
      expect(anuncio()).toBeNull();
      expect(JSON.parse(localStorage.getItem(VISTO) ?? '{}')).toEqual({
        veces: 1,
        ultimo: '2026-12-27',
        cerrado: false,
      });
      expect(w.alcances()).toHaveLength(1);
    });

  it('el fondo del anuncio va debajo de la burbuja y del chat: el toque llega a la burbuja', () => {
    const capa = (archivo: string, clase: string) => {
      const css = readFileSync(join(__dirname, archivo), 'utf8');
      const bloque = css.slice(css.indexOf(`\n${clase} {`));
      return Number(/z-index: (\d+);/.exec(bloque.slice(0, bloque.indexOf('}')))?.[1]);
    };
    const fondo = capa('portada.css', '.ld-anuncio-fondo');
    expect(fondo).toBeGreaterThan(capa('corporativa.css', '.web-publica .cabecera'));
    expect(fondo).toBeLessThan(capa('../estilos.css', '.chat-soporte-burbuja'));
    expect(fondo).toBeLessThan(capa('../estilos.css', '.chat-soporte'));
  });
});

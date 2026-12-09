import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PuertaCiudad } from './PuertaCiudad';
import { elegirCiudad, respuestaCatalogo } from '../pruebasLugar';

/**
 * C-SIN-CIUDAD-NO-EXISTE (29 nov 2026) — todos los países. La cuenta sin ciudad (el servidor dice
 * `falta`) no pasa de la pantalla «¿En qué ciudad estás?» hasta elegirla; con ciudad, ni la ve.
 * Comprobado en ROJO: sin la puerta en el panel (o leyendo `lugar` en vez de `falta`), la cuenta sin
 * ciudad veía su panel y la que ya tenía zona quedaba trabada.
 */
type Llamada = { metodo: string; url: string; cuerpo?: unknown };

function servidor(falta: boolean) {
  const llamadas: Llamada[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const cat = respuestaCatalogo(String(url));
    if (cat) return cat;
    const l = {
      metodo: init?.method ?? 'GET',
      url: String(url),
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    };
    llamadas.push(l);
    if (l.metodo === 'PUT')
      return new Response(
        JSON.stringify({
          lugar: (l.cuerpo as { lugar: unknown }).lugar,
          zona: null,
          enEspera: true,
          lugarEscrito: 'Maracaibo, Zulia',
          falta: false,
        }),
        { status: 200 },
      );
    return new Response(
      JSON.stringify({
        lugar: null,
        zona: falta ? null : { id: 'z', nombre: 'Z' },
        enEspera: false,
        falta,
      }),
      { status: 200 },
    );
  });
  return llamadas;
}

describe('C-SIN-CIUDAD-NO-EXISTE · la puerta de la ciudad en el panel web', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sin ciudad no deja ver el panel hasta elegirla, y al guardar sigue', async () => {
    const llamadas = servidor(true);
    render(
      <PuertaCiudad activa negocio={false} idioma="es">
        <p>Mi panel</p>
      </PuertaCiudad>,
    );
    expect(await screen.findByTestId('puerta-ciudad')).toBeTruthy();
    expect(screen.queryByText('Mi panel')).toBeNull();
    // Sin elegir no se guarda y lo dice en su casilla.
    await userEvent.click(screen.getByTestId('puerta-ciudad-guardar'));
    expect(screen.getByText('Elige tu ciudad de la lista.')).toBeTruthy();
    expect(llamadas.some((l) => l.metodo === 'PUT')).toBe(false);
    await elegirCiudad('maracaibo', 'Maracaibo');
    await userEvent.click(screen.getByTestId('puerta-ciudad-guardar'));
    expect(await screen.findByTestId('puerta-ciudad-espera')).toBeTruthy();
    expect(llamadas.find((l) => l.metodo === 'PUT')).toMatchObject({
      url: '/datos/cuentas/lugar',
      cuerpo: { lugar: { pais: 'VE', ciudad: 'Maracaibo' } },
    });
    await userEvent.click(screen.getByTestId('puerta-ciudad-guardar'));
    expect(await screen.findByText('Mi panel')).toBeTruthy();
  });

  it('con zona pero sin su lugar ve la pregunta SUAVE: «Ahora no» deja pasar y no se repite (C-CIUDADES-MUNICIPIOS)', async () => {
    window.localStorage.clear();
    servidor(false);
    const { unmount } = render(
      <PuertaCiudad activa negocio idioma="es">
        <p>Mi panel</p>
      </PuertaCiudad>,
    );
    expect(await screen.findByText('¿En qué ciudad y municipio está tu negocio?')).toBeTruthy();
    await userEvent.click(screen.getByTestId('puerta-ciudad-ahora-no'));
    expect(await screen.findByText('Mi panel')).toBeTruthy();
    unmount();
    render(
      <PuertaCiudad activa negocio idioma="es">
        <p>Mi panel</p>
      </PuertaCiudad>,
    );
    await waitFor(() => expect(screen.getByText('Mi panel')).toBeTruthy());
    expect(screen.queryByTestId('puerta-ciudad')).toBeNull();
  });

  it('la cuenta SIN ciudad no tiene «Ahora no»: elegirla sigue siendo obligatorio', async () => {
    window.localStorage.clear();
    servidor(true);
    render(
      <PuertaCiudad activa negocio={false} idioma="es">
        <p>Mi panel</p>
      </PuertaCiudad>,
    );
    expect(await screen.findByTestId('puerta-ciudad')).toBeTruthy();
    expect(screen.queryByTestId('puerta-ciudad-ahora-no')).toBeNull();
  });

  it('con su lugar ya elegido pasa directo', async () => {
    window.localStorage.clear();
    vi.stubGlobal(
      'fetch',
      async () =>
        new Response(
          JSON.stringify({
            lugar: { pais: 'VE', estado: 'G', municipio: 'Valencia', ciudad: 'Valencia' },
            zona: { id: 'z', nombre: 'Z' },
            enEspera: false,
            falta: false,
          }),
          { status: 200 },
        ),
    );
    render(
      <PuertaCiudad activa negocio idioma="es">
        <p>Mi panel</p>
      </PuertaCiudad>,
    );
    await waitFor(() => expect(screen.getByText('Mi panel')).toBeTruthy());
    expect(screen.queryByTestId('puerta-ciudad')).toBeNull();
  });

  it('el panel la pone a toda cuenta que no es del equipo', async () => {
    const fuente = await import('./PanelApp.tsx?raw');
    expect(fuente.default).toMatch(/if \(!esAdmin\)\s+contenido = \(\s+<PuertaCiudad activa/);
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SesionArmazon } from './armazon/Armazon';
import { AdminZonas } from './AdminZonas';

/**
 * C-ZONA-IDIOMA (26 dic 2026): la tarjeta de cada zona muestra su idioma y lo guarda al elegirlo.
 */
type Llamada = { metodo: string; url: string; cuerpo?: Record<string, unknown> };
const zona = (idioma: string) => ({
  id: 'US-EJ-EJEMPLO',
  nombre: 'Ciudad de ejemplo',
  pais: 'US',
  lat: 42.4,
  lng: -83.4,
  radioKm: 12,
  activa: true,
  restaurantes: 0,
  repartidores: 0,
  enEspera: 0,
  fotoPuertaObligatoria: false,
  idioma,
  municipio: null,
});

function servidor(falla = false, pais = 'US') {
  const llamadas: Llamada[] = [];
  let idioma = 'es';
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    const cuerpo = init?.body ? JSON.parse(String(init.body)) : undefined;
    llamadas.push({ metodo, url: String(url), cuerpo });
    const u = String(url);
    if (u.includes('/admin/preferencias/'))
      return new Response(JSON.stringify({ valor: {}, guardada: false }));
    if (u.endsWith('/datos/admin/zonas') && metodo === 'GET')
      return new Response(JSON.stringify({ zonas: [{ ...zona(idioma), pais }] }));
    if (metodo === 'PATCH' && u.endsWith('/datos/admin/zonas/US-EJ-EJEMPLO')) {
      if (falla)
        return new Response(JSON.stringify({ error: 'No pudimos guardar el cambio.' }), {
          status: 500,
        });
      idioma = String(cuerpo.idioma);
    }
    return new Response(JSON.stringify({ ok: true, ciudades: [], areas: [] }));
  });
  return llamadas;
}

const USUARIO = { id: 'emp-1', nombre: 'Soporte', correo: 'e@ejemplo.com', rol: 'admin' } as never;
const SESION = { usuario: USUARIO, idioma: 'es', cambiar: () => {}, salir: () => {} } as never;
const pintar = () =>
  render(
    <SesionArmazon.Provider value={SESION}>
      <AdminZonas usuario={USUARIO} idioma="es" />
    </SesionArmazon.Provider>,
  );

describe('C-ZONA-IDIOMA · casilla de idioma en la tarjeta de la zona', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it('muestra el idioma de la ciudad y lo guarda al elegir otro', async () => {
    const llamadas = servidor();
    pintar();
    const casilla = await screen.findByTestId('zona-idioma-US-EJ-EJEMPLO');
    expect(casilla).toHaveValue('es');
    await userEvent.selectOptions(casilla, 'en');
    await waitFor(() => expect(screen.getByTestId('zona-idioma-US-EJ-EJEMPLO')).toHaveValue('en'));
    expect(llamadas.find((l) => l.metodo === 'PATCH')).toMatchObject({
      url: expect.stringMatching(/\/datos\/admin\/zonas\/US-EJ-EJEMPLO$/),
      cuerpo: { idioma: 'en' },
    });
  });

  it('dice a quién le escribe en ese idioma, y en un país de habla hispana, que es siempre español', async () => {
    servidor();
    const { unmount } = pintar();
    expect(
      await screen.findByText(/En este idioma les escribimos a las personas que invitamos/),
    ).toBeInTheDocument();
    unmount();
    servidor(false, 'VE');
    pintar();
    expect(
      await screen.findByText(/En este país, a las personas .* siempre en español/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/En este idioma les escribimos/)).toBeNull();
  });

  it('si el servidor no lo guarda, lo dice y la casilla vuelve al idioma de antes', async () => {
    servidor(true);
    pintar();
    const casilla = await screen.findByTestId('zona-idioma-US-EJ-EJEMPLO');
    await userEvent.selectOptions(casilla, 'en');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByTestId('zona-idioma-US-EJ-EJEMPLO')).toHaveValue('es');
  });
});

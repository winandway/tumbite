import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminZonas } from './AdminZonas';
import { AvisoPanicoConductor } from './AvisoPanico';
import { CambiarCiudadConductor } from './CambiarCiudadConductor';

/**
 * C-PANICO-ANTES-DE-ACTIVAR (6 dic 2026, Gerencia) — todos los países. El equipo ve que una zona no
 * tiene responsable de pánico ANTES de activar conductores: en Zonas (y al encenderla con conductores
 * el panel pide el celular en esa misma zona), al cambiar a alguien de ciudad y en la ficha del
 * conductor que va a aprobar. Si el responsable se copió de otra ciudad, se pide confirmarlo.
 */
const USUARIO = { id: 'emp-1', nombre: 'Equipo', correo: 'e@ejemplo.com', rol: 'admin' } as never;
const ZONA = {
  id: 'VE-MER-CAJASECA',
  nombre: 'Caja Seca',
  pais: 'VE',
  lat: 9.1,
  lng: -71.1,
  radioKm: 12,
  activa: false,
  restaurantes: 0,
  repartidores: 3,
  enEspera: 0,
  fotoPuertaObligatoria: false,
  responsableNombre: '',
  responsableTelefono: '',
  responsableHeredadoDe: '',
};

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('Zonas: el responsable de pánico se pide antes de activar conductores', () => {
  it('una zona sin responsable lo dice; al encenderla con conductores, el servidor la frena y se pide el celular ahí mismo', async () => {
    const pedidos: { metodo: string; url: string }[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const metodo = init?.method ?? 'GET';
      pedidos.push({ metodo, url: String(url) });
      if (metodo === 'PATCH')
        return new Response(
          JSON.stringify({
            error: 'Esta zona no tiene responsable de pánico: ponlo antes de activar conductores.',
            campo: 'responsableTelefono',
          }),
          { status: 409 },
        );
      if (String(url).includes('/datos/admin/zonas'))
        return new Response(JSON.stringify({ zonas: [ZONA] }));
      return new Response(JSON.stringify({ ciudades: [], zonas: [] }));
    });
    render(<AdminZonas usuario={USUARIO} idioma="es" />);
    const aviso = await screen.findByTestId(`zona-sin-panico-${ZONA.id}`);
    expect(aviso).toHaveTextContent('Esta zona no tiene responsable de pánico');
    await userEvent.click(screen.getByRole('button', { name: 'Activar' }));
    await waitFor(() =>
      expect(screen.getByTestId(`zona-sin-panico-${ZONA.id}`)).toHaveTextContent(
        'Escribe su celular',
      ),
    );
    expect(pedidos.some((p) => p.metodo === 'PATCH')).toBe(true);
    expect(document.activeElement?.getAttribute('type')).toBe('tel');
  });

  it('un responsable copiado de otra ciudad se ve para confirmarlo', async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      if (String(url).includes('/datos/admin/zonas'))
        return new Response(
          JSON.stringify({
            zonas: [
              {
                ...ZONA,
                activa: true,
                responsableNombre: 'Responsable Vigía',
                responsableTelefono: '+584120000000',
                responsableHeredadoDe: 'VE-MER-ELVIGIA',
              },
              {
                ...ZONA,
                id: 'VE-MER-ELVIGIA',
                nombre: 'El Vigía',
                responsableTelefono: '+584120000000',
              },
            ],
          }),
        );
      return new Response(JSON.stringify({ ciudades: [], zonas: [] }));
    });
    render(<AdminZonas usuario={USUARIO} idioma="es" />);
    expect(await screen.findByTestId(`zona-panico-heredado-${ZONA.id}`)).toHaveTextContent(
      'se copió de El Vigía',
    );
  });
});

describe('la ficha del conductor y el cambio de ciudad avisan antes', () => {
  it('ficha: su zona sin responsable sale en rojo antes de aprobarlo', async () => {
    vi.stubGlobal(
      'fetch',
      async () =>
        new Response(
          JSON.stringify({
            zona: { id: ZONA.id, nombre: 'Caja Seca' },
            sinResponsable: true,
            heredadoDe: '',
          }),
        ),
    );
    render(<AvisoPanicoConductor id="c1" idioma="en" />);
    expect(await screen.findByTestId('aviso-panico-conductor')).toHaveTextContent(
      'Caja Seca has no panic contact: add one before activating drivers.',
    );
  });

  it('cambiar de ciudad a una sin responsable: lo dice en la confirmación', async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      if (String(url).includes('/ciudades-destino'))
        return new Response(
          JSON.stringify({
            actual: { zonaId: 'VE-MER-ELVIGIA', pais: 'VE' },
            ciudades: [
              { id: ZONA.id, nombre: 'Caja Seca', pais: 'VE', sinResponsablePanico: true },
            ],
          }),
        );
      return new Response(JSON.stringify({ zonaId: ZONA.id, codigo: 'VE-CJS-000001' }));
    });
    render(
      <CambiarCiudadConductor
        id="c1"
        idioma="es"
        alCerrar={() => undefined}
        alCambiar={() => undefined}
      />,
    );
    const lista = await screen.findByLabelText('Ciudad nueva');
    await waitFor(() => expect(screen.getByRole('option', { name: /Caja Seca/ })).toBeTruthy());
    await userEvent.selectOptions(lista, ZONA.id);
    await userEvent.type(screen.getByLabelText(/Motivo/), 'Vive en Caja Seca');
    await userEvent.click(screen.getByRole('button', { name: 'Revisar el cambio' }));
    expect(screen.getByTestId('cambiar-ciudad-sin-panico')).toHaveTextContent(
      'Caja Seca no tiene responsable de pánico',
    );
  });
});

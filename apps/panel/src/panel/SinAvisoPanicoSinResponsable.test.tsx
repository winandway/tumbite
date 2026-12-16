import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminZonas } from './AdminZonas';
import * as AvisoPanico from './AvisoPanico';
import { CambiarCiudadConductor } from './CambiarCiudadConductor';
import { SesionArmazon } from './armazon/Armazon';
import { SuperViajes } from './SuperViajes';

/**
 * C-SIN-AVISO-PANICO-SIN-RESPONSABLE (15 dic 2026, orden de Richard: «quitar del panel todo aviso o
 * alerta de pánico sin responsable… no lo quiere ver más») — todos los países. Ninguna pantalla del
 * superadmin avisa en rojo de una zona sin responsable de pánico, ni pide su celular para encenderla.
 * La casilla para ponerlo (ResponsableZona) sigue, y el responsable copiado de otra ciudad también.
 * Reemplaza a C-PANICO-ANTES-DE-ACTIVAR y C-PANICO-ZONA-A-LA-VISTA.
 */
const USUARIO = { id: 'emp-1', nombre: 'Equipo', correo: 'e@ejemplo.com', rol: 'admin' } as never;
const ZONA = {
  id: 'VE-EJ-SINPANICO',
  nombre: 'Ciudad Ejemplo',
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
const SIN_PANICO = /responsable de pánico|contacto de pánico|panic contact/i;

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('Zonas: sin aviso ni freno por falta de responsable de pánico', () => {
  it('una zona sin responsable no sale en rojo y se enciende sin pedir el celular', async () => {
    const pedidos: { metodo: string; url: string }[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const metodo = init?.method ?? 'GET';
      pedidos.push({ metodo, url: String(url) });
      if (metodo === 'PATCH') return new Response(JSON.stringify({ ok: true, espera: null }));
      if (String(url).includes('/datos/admin/zonas'))
        return new Response(JSON.stringify({ zonas: [ZONA] }));
      return new Response(JSON.stringify({ ciudades: [], zonas: [] }));
    });
    render(<AdminZonas usuario={USUARIO} idioma="es" />);
    // La casilla para poner un responsable sigue (para quien quiera ponerlo).
    await screen.findByTestId(`responsable-zona-${ZONA.id}`);
    expect(screen.queryByTestId(`zona-sin-panico-${ZONA.id}`)).toBeNull();
    expect(screen.queryAllByRole('alert').map((a) => a.textContent ?? '')).not.toContainEqual(
      expect.stringMatching(SIN_PANICO),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Activar' }));
    await waitFor(() => expect(pedidos.some((p) => p.metodo === 'PATCH')).toBe(true));
    expect(document.activeElement?.getAttribute('type')).not.toBe('tel');
    expect(screen.queryAllByRole('alert').map((a) => a.textContent ?? '')).not.toContainEqual(
      expect.stringMatching(SIN_PANICO),
    );
  });

  it('un responsable copiado de otra ciudad se sigue viendo para confirmarlo', async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      if (String(url).includes('/datos/admin/zonas'))
        return new Response(
          JSON.stringify({
            zonas: [
              {
                ...ZONA,
                activa: true,
                responsableNombre: 'Responsable Ejemplo',
                responsableTelefono: '+584120000000',
                responsableHeredadoDe: 'VE-EJ-OTRA',
              },
              {
                ...ZONA,
                id: 'VE-EJ-OTRA',
                nombre: 'Otra Ciudad',
                responsableTelefono: '+584120000000',
              },
            ],
          }),
        );
      return new Response(JSON.stringify({ ciudades: [], zonas: [] }));
    });
    render(<AdminZonas usuario={USUARIO} idioma="es" />);
    expect(await screen.findByTestId(`zona-panico-heredado-${ZONA.id}`)).toHaveTextContent(
      'se copió de Otra Ciudad',
    );
  });
});

describe('cambio de ciudad, ficha del conductor y Viajes: nada de «sin responsable»', () => {
  it('cambiar a una ciudad sin responsable no avisa nada', async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      if (String(url).includes('/ciudades-destino'))
        return new Response(
          JSON.stringify({
            actual: { zonaId: 'VE-EJ-OTRA', pais: 'VE' },
            // Aunque un servidor viejo todavía mande la marca, el panel no la muestra.
            ciudades: [
              { id: ZONA.id, nombre: ZONA.nombre, pais: 'VE', sinResponsablePanico: true },
            ],
          }),
        );
      return new Response(JSON.stringify({ zonaId: ZONA.id, codigo: 'VE-EJ-000001' }));
    });
    const { container } = render(
      <CambiarCiudadConductor
        id="c1"
        idioma="es"
        alCerrar={() => undefined}
        alCambiar={() => undefined}
      />,
    );
    const lista = await screen.findByLabelText('Ciudad nueva');
    await waitFor(() =>
      expect(screen.getByRole('option', { name: /Ciudad Ejemplo/ })).toBeTruthy(),
    );
    await userEvent.selectOptions(lista, ZONA.id);
    await userEvent.type(screen.getByLabelText(/Motivo/), 'Vive en Ciudad Ejemplo');
    await userEvent.click(screen.getByRole('button', { name: 'Revisar el cambio' }));
    expect(screen.queryByTestId('cambiar-ciudad-sin-panico')).toBeNull();
    expect(container.textContent).not.toMatch(SIN_PANICO);
  });

  it('la ficha del conductor ya no tiene aviso de pánico y los textos de «sin responsable» no existen', () => {
    expect(Object.keys(AvisoPanico)).not.toContain('AvisoPanicoConductor');
    for (const idioma of ['es', 'en'] as const)
      expect(Object.keys(AvisoPanico.T_PANICO[idioma]).sort()).toEqual([
        'heredadas',
        'heredado',
        'heredadoCiudad',
      ]);
  });

  it('Viajes · Emergencias no muestra la lista roja aunque el servidor la mande', async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      const u = String(url);
      if (u.includes('/datos/admin/panico/sin-atender'))
        return new Response(
          JSON.stringify({
            cantidad: 0,
            ultimo: null,
            zonasSinResponsable: [{ id: 'Z-1', nombre: 'Zona Norte' }],
          }),
        );
      if (u.includes('/datos/admin/viajes/precios-zona'))
        return new Response(JSON.stringify({ rutas: [] }));
      if (u.includes('/datos/admin/viajes/ajustes'))
        return new Response(JSON.stringify({ ajustes: [] }));
      if (u.includes('/datos/admin/viajes'))
        return new Response(JSON.stringify({ emergencias: [], viajes: [], tarifas: [] }));
      return new Response(JSON.stringify({}));
    });
    const sesion = {
      usuario: USUARIO,
      idioma: 'es',
      cambiar: () => {},
      salir: () => {},
    } as never;
    const { container } = render(
      <SesionArmazon.Provider value={sesion}>
        <SuperViajes base="/panel/super" idioma="es" />
      </SesionArmazon.Provider>,
    );
    await screen.findByText('No hay emergencias abiertas.');
    expect(screen.queryByTestId('zonas-sin-responsable-panico')).toBeNull();
    expect(container.textContent).not.toContain('Zona Norte');
    expect(container.textContent).not.toMatch(/sin responsable de pánico/i);
  });
});

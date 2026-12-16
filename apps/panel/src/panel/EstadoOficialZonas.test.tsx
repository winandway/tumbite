import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

/**
 * C-TERRITORIOS-VE: en Zonas, las ciudades sin su estado oficial, con el nombre del estado que
 * quedará, y un botón que corrige solo esas (con confirmación). Sin nada pendiente, no se muestra.
 */
const llamadas: { metodo: string; ruta: string; cuerpo?: unknown }[] = [];
let plan: unknown = null;
vi.mock('./api', () => ({
  pedir: vi.fn(async (metodo: string, ruta: string, cuerpo?: unknown) => {
    llamadas.push({ metodo, ruta, cuerpo });
    return metodo === 'POST'
      ? { aplicados: [{ id: 'VE-BOL-UPATA', antes: '', despues: 'F' }] }
      : plan;
  }),
}));
vi.mock('./permisosPanel', () => ({ usePermisos: () => ({ puedeVer: () => true }) }));
const { EstadoOficialZonas } = await import('./EstadoOficialZonas');

afterEach(() => {
  cleanup();
  llamadas.length = 0;
});

describe('EstadoOficialZonas', () => {
  it('muestra el estado que quedará y corrige solo esas ciudades', async () => {
    plan = {
      cambios: [{ id: 'VE-BOL-UPATA', nombre: 'Upata', antes: '', despues: 'F' }],
      sinResolver: [{ id: 'VE-SINESTADO', nombre: 'Pueblo Ejemplo' }],
    };
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<EstadoOficialZonas idioma="es" />);
    const fila = await screen.findByTestId('estado-oficial-VE-BOL-UPATA');
    expect(fila.textContent).toContain('Upata');
    expect(fila.textContent).toContain('sin estado');
    expect(fila.textContent).toContain('Bolívar (F)');
    expect(screen.getByText('Pueblo Ejemplo')).toBeTruthy();
    plan = { cambios: [], sinResolver: [] };
    fireEvent.click(screen.getByTestId('estado-oficial-corregir'));
    await waitFor(() =>
      expect(llamadas.find((x) => x.metodo === 'POST')?.cuerpo).toEqual({ ids: ['VE-BOL-UPATA'] }),
    );
    expect(await screen.findByText('1 ciudad quedó con su estado oficial.')).toBeTruthy();
  });

  it('sin nada pendiente no se muestra', async () => {
    plan = { cambios: [], sinResolver: [] };
    render(<EstadoOficialZonas idioma="en" />);
    await waitFor(() => expect(llamadas.length).toBe(1));
    expect(screen.queryByTestId('estado-oficial')).toBeNull();
  });

  it('una respuesta con otra forma no rompe la pantalla: la sección no sale', async () => {
    plan = { zonas: [] };
    render(<EstadoOficialZonas idioma="es" />);
    await waitFor(() => expect(llamadas.length).toBe(1));
    expect(screen.queryByTestId('estado-oficial')).toBeNull();
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EquipoDelConductor } from './EquipoDelConductor';
import { PermisosContexto } from './permisosPanel';

/**
 * C-ASIGNAR-EQUIPO-FICHA (30 nov 2026, Richard por Gerencia) — todos los países. En la ficha del
 * conductor se ve su equipo y, con el permiso de editar conductores, «Asignar al equipo de…» con los
 * equipos de Gerente de Zona de su ciudad.
 */
afterEach(() => vi.unstubAllGlobals());

const VISTA = {
  ciudad: 'Ciudad Ejemplo',
  actual: null,
  opciones: [{ id: 'eq-1', nombre: 'Equipo Ejemplo', lider: 'Ana Ejemplo' }],
};

function conPermiso(si: boolean, hijo: React.ReactNode) {
  return (
    <PermisosContexto.Provider
      value={{ acceso: null, cargando: false, puedeVer: () => si, recargar: () => undefined }}
    >
      {hijo}
    </PermisosContexto.Provider>
  );
}

describe('C-ASIGNAR-EQUIPO-FICHA · la ficha del conductor', () => {
  it('sin equipo: lo dice, ofrece el equipo del Gerente de su ciudad y lo asigna', async () => {
    const llamadas: { metodo: string; url: string; cuerpo: unknown }[] = [];
    let asignado = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        llamadas.push({
          metodo: init?.method ?? 'GET',
          url: String(url),
          cuerpo: init?.body ? JSON.parse(String(init.body)) : null,
        });
        if (init?.method === 'POST') {
          asignado = true;
          return new Response(JSON.stringify({ ok: true, equipo: VISTA.opciones[0] }), {
            status: 200,
          });
        }
        return new Response(
          JSON.stringify(asignado ? { ...VISTA, actual: VISTA.opciones[0] } : VISTA),
          { status: 200 },
        );
      }),
    );
    render(conPermiso(true, <EquipoDelConductor id="u-ejemplo-1" idioma="es" />));
    expect(await screen.findByTestId('ficha-equipo-actual')).toHaveTextContent('Sin equipo');
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Asignar al equipo de…' }),
      'eq-1',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Asignar' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Listo, ahora es parte de Equipo Ejemplo.',
    );
    const post = llamadas.find((l) => l.metodo === 'POST');
    expect(post?.url).toContain('/admin/repartidores/u-ejemplo-1/equipo');
    expect(post?.cuerpo).toEqual({ equipoId: 'eq-1' });
    await waitFor(() =>
      expect(screen.getByTestId('ficha-equipo-actual')).toHaveTextContent(
        'Equipo Ejemplo · Gerente de Zona: Ana Ejemplo',
      ),
    );
  });

  it('sin el permiso de editar conductores solo se ve el equipo', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(VISTA), { status: 200 })),
    );
    render(conPermiso(false, <EquipoDelConductor id="u-ejemplo-1" idioma="es" />));
    expect(await screen.findByTestId('ficha-equipo-actual')).toHaveTextContent('Sin equipo');
    expect(screen.queryByRole('combobox')).toBeNull();
  });

  it('en una ciudad sin Gerente de Zona lo dice en palabras', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ ...VISTA, opciones: [] }), { status: 200 })),
    );
    render(conPermiso(true, <EquipoDelConductor id="u-ejemplo-1" idioma="en" />));
    expect(
      await screen.findByText('There is no Zone Manager team in Ciudad Ejemplo yet.'),
    ).toBeTruthy();
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EquipoDelConductor } from './EquipoDelConductor';
import { PermisosContexto } from './permisosPanel';

/**
 * C-ASIGNAR-EQUIPO-FICHA / C-ASIGNAR-EQUIPO (30 nov 2026, Richard) — todos los países. En la ficha del
 * conductor se ve su equipo; «Asignar a un equipo» abre la ventana con buscador de los equipos de
 * Gerente de Zona de su ciudad; con equipo, el menú de tres puntos lo cambia o lo saca.
 * Comprobado en ROJO: la ficha pedía /admin/… sin /datos, recibía la página del sitio y la tarjeta
 * nunca aparecía en vivo (C-PANEL-DATOS).
 */
afterEach(() => vi.unstubAllGlobals());

const UNO = { id: 'eq-1', nombre: 'Equipo Ejemplo', lider: 'Ana Ejemplo' };
const DOS = { id: 'eq-2', nombre: 'Equipo Norte', lider: 'Luis Ejemplo' };
const VISTA = { ciudad: 'Ciudad Ejemplo', actual: null, opciones: [UNO, DOS] };

function conPermiso(si: boolean, hijo: React.ReactNode) {
  return (
    <PermisosContexto.Provider
      value={{ acceso: null, cargando: false, puedeVer: () => si, recargar: () => undefined }}
    >
      {hijo}
    </PermisosContexto.Provider>
  );
}

/** Un servidor de mentira que SOLO responde en /datos (como el de verdad). */
function servidor() {
  const llamadas: { metodo: string; url: string; cuerpo: unknown }[] = [];
  let actual: typeof UNO | null = null;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const u = String(url);
      const metodo = init?.method ?? 'GET';
      llamadas.push({ metodo, url: u, cuerpo: init?.body ? JSON.parse(String(init.body)) : null });
      if (!u.startsWith('/datos/'))
        return new Response('<!doctype html><title>Divoox</title>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        });
      if (metodo === 'POST') {
        const id = (JSON.parse(String(init?.body)) as { equipoId: string }).equipoId;
        actual = [UNO, DOS].find((e) => e.id === id) ?? null;
        return Response.json({ ok: true, cambio: true, equipo: actual });
      }
      if (metodo === 'DELETE') {
        actual = null;
        return Response.json({ ok: true, cambio: true });
      }
      return Response.json({ ...VISTA, actual });
    }),
  );
  return llamadas;
}

describe('C-ASIGNAR-EQUIPO · la ficha del conductor', () => {
  it('sin equipo: lo dice, busca por el nombre del Gerente y asigna (por /datos)', async () => {
    const llamadas = servidor();
    render(conPermiso(true, <EquipoDelConductor id="u-ejemplo-1" idioma="es" />));
    expect(await screen.findByTestId('ficha-equipo-actual')).toHaveTextContent('Sin equipo');
    await userEvent.click(screen.getByTestId('ficha-equipo-asignar'));
    await userEvent.type(await screen.findByTestId('asignar-equipo-buscar'), 'luis');
    expect(screen.queryByTestId('asignar-equipo-eq-1')).toBeNull();
    await userEvent.click(screen.getByTestId('asignar-equipo-eq-2'));
    expect(await screen.findByRole('status')).toHaveTextContent('Equipo Norte');
    const post = llamadas.find((l) => l.metodo === 'POST');
    expect(post?.url).toBe('/datos/admin/repartidores/u-ejemplo-1/equipo');
    expect(post?.cuerpo).toEqual({ equipoId: 'eq-2' });
    await waitFor(() =>
      expect(screen.getByTestId('ficha-equipo-actual')).toHaveTextContent(
        'Equipo Norte · Gerente de Zona: Luis Ejemplo',
      ),
    );
  });

  it('con equipo: el menú de tres puntos lo saca y queda «Sin equipo»', async () => {
    const llamadas = servidor();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(conPermiso(true, <EquipoDelConductor id="u-ejemplo-1" idioma="es" />));
    await screen.findByTestId('ficha-equipo-actual');
    await userEvent.click(screen.getByTestId('ficha-equipo-asignar'));
    await userEvent.click(await screen.findByTestId('asignar-equipo-eq-1'));
    await waitFor(() =>
      expect(screen.getByTestId('ficha-equipo-actual')).toHaveTextContent('Equipo Ejemplo'),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Opciones del equipo' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Sacar del equipo' }));
    await userEvent.click(await screen.findByTestId('asignar-equipo-sacar'));
    await waitFor(() =>
      expect(screen.getByTestId('ficha-equipo-actual')).toHaveTextContent('Sin equipo'),
    );
    expect(llamadas.some((l) => l.metodo === 'DELETE')).toBe(true);
  });

  it('sin el permiso de editar conductores solo se ve el equipo', async () => {
    servidor();
    render(conPermiso(false, <EquipoDelConductor id="u-ejemplo-1" idioma="es" />));
    expect(await screen.findByTestId('ficha-equipo-actual')).toHaveTextContent('Sin equipo');
    expect(screen.queryByTestId('ficha-equipo-asignar')).toBeNull();
  });

  it('en una ciudad sin Gerente de Zona lo dice en palabras', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ ...VISTA, opciones: [] })),
    );
    render(conPermiso(true, <EquipoDelConductor id="u-ejemplo-1" idioma="en" />));
    await userEvent.click(await screen.findByTestId('ficha-equipo-asignar'));
    expect(
      await screen.findByText('There is no Zone Manager team in Ciudad Ejemplo yet.'),
    ).toBeTruthy();
  });
});

describe('C-FLEET-PARTNER-VISIBLE · la flota en la ficha del conductor', () => {
  it('dice «Luis Villamizar · Fleet Partner» si el conductor está en su flota', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({ ...VISTA, flota: { id: 's1', nombre: 'Luis Villamizar' } }),
      ),
    );
    render(conPermiso(false, <EquipoDelConductor id="c1" idioma="es" />));
    expect((await screen.findByTestId('ficha-flota')).textContent).toBe(
      'Luis Villamizar · Fleet Partner',
    );
  });

  it('sin flota dice «Sin flota» (y en inglés, «No fleet»)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ ...VISTA, flota: null })),
    );
    const { unmount } = render(conPermiso(false, <EquipoDelConductor id="c1" idioma="es" />));
    expect((await screen.findByTestId('ficha-flota')).textContent).toBe('Sin flota');
    unmount();
    render(conPermiso(false, <EquipoDelConductor id="c1" idioma="en" />));
    expect((await screen.findByTestId('ficha-flota')).textContent).toBe('No fleet');
  });
});

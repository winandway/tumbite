import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CercaConfig } from './CercaConfig';
import { PermisosContexto } from './permisosPanel';

/** C-CERCA-ANTES-DE-PEDIR en el panel: se apaga todo o una sola ciudad, sin compilar. */
afterEach(() => vi.unstubAllGlobals());

function montar(puede = true) {
  const puts: Record<string, unknown>[] = [];
  let ajustes: Record<string, unknown> = { encendido: true, zonasApagadas: [] };
  const zonas = [
    { id: 'US-FL-MIAMI', nombre: 'Miami', pais: 'US' },
    { id: 'US-MI-NOVI', nombre: 'Novi', pais: 'US' },
  ];
  vi.stubGlobal('fetch', async (_u: string, init?: RequestInit) => {
    if (init?.method === 'PUT') {
      ajustes = JSON.parse(String(init.body)) as Record<string, unknown>;
      puts.push(ajustes);
      return Response.json(ajustes);
    }
    return Response.json({ ...ajustes, zonas });
  });
  render(
    <PermisosContexto.Provider
      value={{
        acceso: null,
        cargando: false,
        puedeVer: (p) => puede || p !== 'config.editar',
        recargar: () => undefined,
      }}
    >
      <CercaConfig idioma="es" />
    </PermisosContexto.Provider>,
  );
  return puts;
}

describe('C-CERCA-ANTES-DE-PEDIR: el interruptor en Configuración', () => {
  it('apagar una ciudad no apaga las demás, y se vuelve a encender', async () => {
    const puts = montar();
    await userEvent.click(await screen.findByTestId('cerca-ciudad-US-MI-NOVI'));
    expect(puts[0]).toEqual({ encendido: true, zonasApagadas: ['US-MI-NOVI'] });
    expect(await screen.findByText(/Guardado/)).toBeTruthy();
    expect(screen.getByTestId('cerca-ciudad-US-MI-NOVI')).not.toBeChecked();
    expect(screen.getByTestId('cerca-ciudad-US-FL-MIAMI')).toBeChecked();
    await userEvent.click(screen.getByTestId('cerca-ciudad-US-MI-NOVI'));
    expect(puts[1]).toEqual({ encendido: true, zonasApagadas: [] });
  });

  it('el interruptor general apaga todo; sin permiso solo se mira', async () => {
    const puts = montar();
    await userEvent.click(await screen.findByTestId('cerca-general'));
    expect(puts[0]).toMatchObject({ encendido: false });
    expect(await screen.findByText(/Guardado/)).toBeTruthy();
    expect(screen.getByTestId('cerca-ciudad-US-FL-MIAMI')).not.toBeChecked();
  });

  it('sin permiso de configuración se ve pero no se cambia', async () => {
    montar(false);
    expect(await screen.findByTestId('cerca-general')).toBeDisabled();
  });
});

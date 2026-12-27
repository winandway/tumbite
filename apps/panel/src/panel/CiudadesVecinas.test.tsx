import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CiudadesVecinas } from './CiudadesVecinas';
import { PermisosContexto } from './permisosPanel';

/** C-CIUDADES-VECINAS en el panel — todos los países: el interruptor por pareja de ciudades. */
afterEach(() => vi.unstubAllGlobals());

const CIUDADES = [
  { id: 'VE-A', nombre: 'Ciudad Uno', pais: 'VE' },
  { id: 'VE-B', nombre: 'Ciudad Dos', pais: 'VE' },
  { id: 'US-C', nombre: 'Novi', pais: 'US' },
];
type Par = { a: string; b: string; encendido: boolean };

function montar(puede = true) {
  const cambios: Par[] = [];
  vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') cambios.push(JSON.parse(String(init.body)) as Par);
    const ultimo = cambios.at(-1);
    return Response.json({
      ciudades: CIUDADES,
      parejas: ultimo ? [{ ...ultimo, nombreA: 'Ciudad Uno', nombreB: 'Ciudad Dos' }] : [],
    });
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
      <CiudadesVecinas idioma="es" />
    </PermisosContexto.Provider>,
  );
  return cambios;
}

describe('C-CIUDADES-VECINAS: la tarjeta de Configuración', () => {
  it('nace sin parejas; se elige una, queda encendida y se apaga con su interruptor', async () => {
    const cambios = montar();
    expect(await screen.findByText(/Ninguna pareja todavía/)).toBeTruthy();
    const boton = screen.getByRole('button', { name: 'Compartir conductores' });
    expect((boton as HTMLButtonElement).disabled).toBe(true);
    await userEvent.selectOptions(screen.getByLabelText('Primera ciudad'), 'VE-A');
    // La segunda: ni la misma ni una de otro país.
    const segunda = screen.getByLabelText('Segunda ciudad');
    expect([...segunda.querySelectorAll('option')].map((o) => o.value)).toEqual(['', 'VE-B']);
    await userEvent.selectOptions(segunda, 'VE-B');
    await userEvent.click(boton);
    expect((await screen.findByRole('status')).textContent).toBe(
      'Ciudad Uno y Ciudad Dos ya comparten conductores.',
    );
    const interruptor = await screen.findByRole('switch', { name: 'Ciudad Uno · Ciudad Dos' });
    expect((interruptor as HTMLInputElement).checked).toBe(true);
    await userEvent.click(interruptor);
    expect(await screen.findByText('Cada una por su lado')).toBeTruthy();
    expect(cambios).toEqual([
      { a: 'VE-A', b: 'VE-B', encendido: true },
      { a: 'VE-A', b: 'VE-B', encendido: false },
    ]);
  });

  it('sin permiso de configuración, la ve y no la cambia', async () => {
    montar(false);
    expect(
      await screen.findByText('Solo lo cambia quien tiene permiso de configuración.'),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Compartir conductores' })).toBeNull();
  });
});

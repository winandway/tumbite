import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DespertarRastreo } from './DespertarRastreo';
import { PermisosContexto } from './permisosPanel';

/**
 * C-DESPERTAR-NO-APAGA en el panel (28 dic 2026) — todos los países. La tarjeta enseña lo que dice el
 * servidor. No saberlo nunca se ve como «apagado», ni deja encender; apagar siempre es un toque.
 */
const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });
afterEach(() => vi.unstubAllGlobals());

function montar(
  op: { inicial?: unknown; falla?: boolean; puede?: boolean; putFalla?: boolean } = {},
) {
  const servidor: { ajuste: unknown; falla: boolean; putFalla: boolean } = {
    ajuste: op.inicial ?? { modo: 'apagado' },
    falla: op.falla ?? false,
    putFalla: op.putFalla ?? false,
  };
  const puestos: unknown[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url.includes('/datos/admin/zonas'))
      return json({
        zonas: [
          { id: 'Z-2', nombre: 'Miami' },
          { id: 'Z-1', nombre: 'El Vigía' },
        ],
      });
    if (init?.method === 'PUT') {
      puestos.push(JSON.parse(String(init.body)));
      if (servidor.putFalla) return json({ error: 'No se guardó.' }, 500);
      servidor.ajuste = puestos.at(-1);
      return json({ ...(servidor.ajuste as object), version: '0.1.200' });
    }
    if (servidor.falla) return json({ error: 'Falló.' }, 500);
    return json({ ...(servidor.ajuste as object), version: '0.1.200' });
  });
  render(
    <PermisosContexto.Provider
      value={{
        acceso: null,
        cargando: false,
        puedeVer: (p) => op.puede !== false || p !== 'config.editar',
        recargar: () => undefined,
      }}
    >
      <DespertarRastreo idioma="es" />
    </PermisosContexto.Provider>,
  );
  return { servidor, puestos };
}
const estado = async () => (await screen.findByTestId('despertar-rastreo-estado')).textContent;
const boton = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;

describe('C-DESPERTAR-NO-APAGA: la tarjeta de Configuración', () => {
  it('encendido en todas: «Apagar» es un toque y manda «apagado»', async () => {
    const { puestos } = montar({ inicial: { modo: 'todos' } });
    expect(await estado()).toBe('Ahora: Encendido en todas las ciudades.');
    await userEvent.click(boton('Apagar'));
    await waitFor(async () => expect(await estado()).toBe('Ahora: Apagado.'));
    expect(puestos).toEqual([{ modo: 'apagado' }]);
    expect((await screen.findByRole('status')).textContent).toContain('Apagado.');
  });

  it('«Solo estas ciudades» sin ninguna marcada no se guarda y lo dice', async () => {
    const { puestos } = montar();
    await estado();
    await userEvent.click(screen.getByRole('radio', { name: 'Solo estas ciudades' }));
    await userEvent.click(boton('Guardar'));
    expect((await screen.findByRole('alert')).textContent).toBe('Marca al menos una ciudad.');
    expect(puestos).toEqual([]);
  });

  it('con una ciudad marcada guarda solo esa, y el estado sale del servidor con su nombre', async () => {
    const { puestos } = montar();
    await estado();
    await userEvent.click(screen.getByRole('radio', { name: 'Solo estas ciudades' }));
    await userEvent.click(await screen.findByRole('checkbox', { name: 'El Vigía' }));
    await userEvent.click(boton('Guardar'));
    await waitFor(async () => expect(await estado()).toBe('Ahora: Encendido solo en: El Vigía.'));
    expect(puestos).toEqual([{ modo: 'zonas', zonas: ['Z-1'] }]);
  });

  it('quitar la última ciudad tampoco se guarda', async () => {
    const { puestos } = montar({ inicial: { modo: 'zonas', zonas: ['Z-1'] } });
    await userEvent.click(await screen.findByRole('checkbox', { name: 'El Vigía' }));
    await userEvent.click(boton('Guardar'));
    expect((await screen.findByRole('alert')).textContent).toBe('Marca al menos una ciudad.');
    expect(puestos).toEqual([]);
  });

  it('si no se puede leer, no parece apagado ni deja guardar; apagar sigue a la vista', async () => {
    const { servidor, puestos } = montar({ falla: true });
    expect((await screen.findByTestId('despertar-rastreo-sin-leer')).textContent).toContain(
      'No se pudo leer cómo está ahora',
    );
    expect(screen.queryByTestId('despertar-rastreo-estado')).toBeNull();
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Guardar' })).toBeNull();
    await userEvent.click(boton('Apagar'));
    await waitFor(() => expect(puestos).toEqual([{ modo: 'apagado' }]));
    servidor.falla = false;
    await waitFor(() => expect(boton('Leer otra vez').disabled).toBe(false));
    await userEvent.click(boton('Leer otra vez'));
    expect(await estado()).toBe('Ahora: Apagado.');
  });

  it('una respuesta que no se entiende cuenta como no leída', async () => {
    montar({ inicial: { modo: 'otro' } });
    await screen.findByTestId('despertar-rastreo-sin-leer');
    expect(screen.queryByTestId('despertar-rastreo-estado')).toBeNull();
  });

  it('si apagar falla, lo dice y sigue diciendo que está encendido', async () => {
    montar({ inicial: { modo: 'todos' }, putFalla: true });
    await estado();
    await userEvent.click(boton('Apagar'));
    expect((await screen.findByRole('alert')).textContent).toBe('No se guardó.');
    expect(await estado()).toBe('Ahora: Encendido en todas las ciudades.');
  });

  it('sin permiso de configuración se ve el estado, sin poder tocarlo', async () => {
    montar({ inicial: { modo: 'todos' }, puede: false });
    await estado();
    expect(boton('Apagar').disabled).toBe(true);
    expect(boton('Guardar').disabled).toBe(true);
  });
});

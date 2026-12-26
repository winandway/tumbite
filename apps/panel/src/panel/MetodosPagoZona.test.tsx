// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MetodosPagoZona } from './MetodosPagoZona';

/**
 * C-METODOS-PAGO-POR-ZONA (26 dic 2026) — todos los países. En Zonas, un interruptor por forma de
 * pago del país; al tocarlo se guarda y lo dice; si el servidor se niega, se ve su motivo.
 */
const ZONA = 'ZONA-DE-EJEMPLO';
function servir(respuestaPut: () => Response) {
  const llamadas: { metodo: string; cuerpo: string }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (ruta: string, init?: RequestInit) => {
      expect(String(ruta)).toBe(`/datos/admin/zonas/${ZONA}/metodos-pago`);
      const metodo = init?.method ?? 'GET';
      llamadas.push({ metodo, cuerpo: String(init?.body ?? '') });
      if (metodo === 'PUT') return respuestaPut();
      return new Response(
        JSON.stringify({
          zonaId: ZONA,
          pais: 'US',
          metodos: [
            { metodo: 'efectivo', activo: true },
            { metodo: 'tarjeta', activo: true },
          ],
        }),
        { headers: { 'content-type': 'application/json' } },
      );
    }),
  );
  return llamadas;
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('C-METODOS-PAGO-POR-ZONA · el interruptor en Zonas', () => {
  it('muestra las formas de pago del país y apaga la tarjeta al tocarla', async () => {
    const llamadas = servir(
      () =>
        new Response(
          JSON.stringify({
            zonaId: ZONA,
            pais: 'US',
            metodos: [
              { metodo: 'efectivo', activo: true },
              { metodo: 'tarjeta', activo: false },
            ],
          }),
          { headers: { 'content-type': 'application/json' } },
        ),
    );
    render(<MetodosPagoZona zonaId={ZONA} idioma="es" />);
    const tarjeta = await screen.findByRole('switch', { name: 'Tarjeta' });
    expect(tarjeta.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('switch', { name: 'Efectivo' })).toBeTruthy();
    fireEvent.click(tarjeta);
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toContain('Tarjeta: apagado en esta ciudad.'),
    );
    expect(screen.getByRole('switch', { name: 'Tarjeta' }).getAttribute('aria-checked')).toBe(
      'false',
    );
    expect(llamadas.at(-1)).toEqual({
      metodo: 'PUT',
      cuerpo: JSON.stringify({ metodo: 'tarjeta', activo: false }),
    });
  });

  it('si el servidor se niega, muestra su motivo y no cambia el interruptor', async () => {
    servir(
      () =>
        new Response(
          JSON.stringify({
            error: 'La ciudad tiene que quedar con al menos una forma de pago encendida.',
          }),
          { status: 409, headers: { 'content-type': 'application/json' } },
        ),
    );
    render(<MetodosPagoZona zonaId={ZONA} idioma="es" />);
    fireEvent.click(await screen.findByRole('switch', { name: 'Efectivo' }));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('al menos una forma de pago'),
    );
    expect(screen.getByRole('switch', { name: 'Efectivo' }).getAttribute('aria-checked')).toBe(
      'true',
    );
  });

  it('una respuesta sin la lista de formas de pago no rompe la pantalla de Zonas', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ zonas: [] }), {
            headers: { 'content-type': 'application/json' },
          }),
      ),
    );
    render(<MetodosPagoZona zonaId={ZONA} idioma="es" />);
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
    expect(screen.getByTestId(`metodos-pago-${ZONA}`)).toBeTruthy();
    expect(screen.queryAllByRole('switch')).toHaveLength(0);
  });
});

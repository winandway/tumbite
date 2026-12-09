import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CreditoConductores } from './CreditoConductores';

/** C-CREDITO-CONDUCTOR en el panel (8 dic 2026): el límite por ciudad se edita y se ve quién debe. */
describe('C-CREDITO-CONDUCTOR: crédito para comisiones en «Saldo de conductores»', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('muestra el límite de la ciudad, quién debe y guarda el límite nuevo en centavos', async () => {
    const pedidos: { metodo: string; ruta: string; cuerpo: unknown }[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const p = {
        metodo: init?.method ?? 'GET',
        ruta: String(url).replace(/^https?:\/\/[^/]+/, ''),
        cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
      };
      pedidos.push(p);
      const datos =
        p.metodo === 'GET'
          ? {
              ciudades: [
                {
                  zonaId: 'Z1',
                  ciudad: 'Ciudad Ejemplo',
                  moneda: 'USD',
                  limite: 1_000,
                  deFabrica: true,
                },
              ],
              deudores: [
                {
                  conductorId: 'c1',
                  nombre: 'Conductor Ejemplo',
                  telefono: null,
                  zonaId: 'Z1',
                  ciudad: 'Ciudad Ejemplo',
                  moneda: 'USD',
                  debe: 1_000,
                  limite: 1_000,
                  ganancias: 250,
                },
                {
                  conductorId: 'c2',
                  nombre: 'Otra Ciudad',
                  telefono: null,
                  zonaId: 'Z2',
                  ciudad: 'Otra',
                  moneda: 'USD',
                  debe: 300,
                  limite: 1_000,
                  ganancias: 0,
                },
              ],
            }
          : { ok: true };
      return new Response(JSON.stringify(datos), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    render(<CreditoConductores zonaId="Z1" idioma="es" />);
    await waitFor(() => expect(screen.getByTestId('credito-limite')).toHaveValue(10));
    expect(screen.getByText('Conductor Ejemplo')).toBeTruthy();
    expect(screen.queryByText('Otra Ciudad')).toBeNull();
    expect(screen.getByText(/Al límite/)).toBeTruthy();
    const casilla = screen.getByTestId('credito-limite');
    await userEvent.clear(casilla);
    await userEvent.type(casilla, '15');
    await userEvent.click(screen.getByTestId('credito-guardar'));
    await waitFor(() =>
      expect(pedidos.find((p) => p.metodo === 'PUT')).toMatchObject({
        ruta: '/datos/admin/credito-conductores/Z1',
        cuerpo: { limite: 1_500 },
      }),
    );
  });
});

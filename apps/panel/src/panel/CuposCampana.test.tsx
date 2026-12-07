import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CuposCampana, type Cupo } from './CuposCampana';

/**
 * C-CUPOS-REGALO-ZONA en el panel (6 dic 2026): cada cupo de campaña con su contador (dados y quedan),
 * «Lleno» cuando se cerró solo, y guardar en la ruta del cupo con los centavos y el interruptor.
 */
const CUPOS: Cupo[] = [
  {
    zonaId: 'Z1',
    tipo: 'clientes',
    monto: 500,
    cupo: 200,
    vigenciaDias: 30,
    encendido: true,
    dados: 120,
    restante: 80,
    lleno: false,
  },
  {
    zonaId: 'Z1',
    tipo: 'motos',
    monto: 500,
    cupo: 500,
    vigenciaDias: 30,
    encendido: true,
    dados: 500,
    restante: 0,
    lleno: true,
  },
];
type Pedido = { metodo: string; ruta: string; cuerpo: unknown };

describe('C-CUPOS-REGALO-ZONA: los cupos de campaña en «Saldo de conductores»', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  function servidor(pedidos: Pedido[]) {
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const p = {
        metodo: init?.method ?? 'GET',
        ruta: String(url).replace(/^https?:\/\/[^/]+/, ''),
        cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
      };
      pedidos.push(p);
      const datos =
        p.metodo === 'GET' ? { zonas: ['Z1'], zona: 'Z1', cupos: CUPOS } : { cupo: CUPOS[0] };
      return new Response(JSON.stringify(datos), { status: 200 });
    });
  }

  it('muestra el contador de cada cupo y «Lleno» en el que se cerró solo', async () => {
    servidor([]);
    render(<CuposCampana zonaId="Z1" idioma="es" />);
    const contador = await screen.findByTestId('cupo-clientes-contador');
    expect(contador.textContent).toMatch(/Dados: 120 · Quedan: 80/);
    const motos = screen.getByTestId('cupo-motos');
    expect(within(motos).getByText('Lleno: ya no entrega')).toBeTruthy();
    expect(within(screen.getByTestId('cupo-motos-contador')).getByText('0')).toBeTruthy();
    // El cupo que todavía no existe se puede crear (sin contador).
    expect(screen.queryByTestId('cupo-autos-contador')).toBeNull();
  });

  it('guarda el cupo en su ruta, en centavos, con el interruptor', async () => {
    const pedidos: Pedido[] = [];
    servidor(pedidos);
    render(<CuposCampana zonaId="Z1" idioma="es" />);
    const autos = await screen.findByTestId('cupo-autos');
    await userEvent.type(within(autos).getByLabelText('Regalo por persona (USD)'), '5');
    await userEvent.type(within(autos).getByLabelText('Personas como máximo'), '500');
    await userEvent.click(within(autos).getByLabelText('Encendido'));
    await userEvent.click(within(autos).getByRole('button', { name: 'Guardar cupo' }));
    await waitFor(() =>
      expect(pedidos.find((p) => p.metodo === 'PUT')?.ruta).toBe(
        '/datos/admin/campana-cupos/Z1/autos',
      ),
    );
    expect(pedidos.find((p) => p.metodo === 'PUT')?.cuerpo).toEqual({
      monto: 500,
      cupo: 500,
      vigenciaDias: 30,
      encendido: true,
    });
    expect(await screen.findByText('Cupo guardado.')).toBeTruthy();
  });

  it('en inglés, con el monto vacío no guarda y lo dice', async () => {
    const pedidos: Pedido[] = [];
    servidor(pedidos);
    render(<CuposCampana zonaId="Z1" idioma="en" />);
    const autos = await screen.findByTestId('cupo-autos');
    await userEvent.click(within(autos).getByRole('button', { name: 'Save quota' }));
    expect(await screen.findByText('Enter the gift per person, in dollars.')).toBeTruthy();
    expect(pedidos.some((p) => p.metodo === 'PUT')).toBe(false);
  });
});

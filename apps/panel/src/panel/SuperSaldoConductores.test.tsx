import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SuperSaldoConductores } from './SuperSaldoConductores';

/**
 * C-REGALO-COMERCIO-NUEVO en el panel (29 nov 2026): al lado del regalo de arranque del conductor,
 * «Regalo de bienvenida para negocios nuevos» muestra lo entregado y guarda en su propia ruta.
 */
const REGALO = {
  zonaId: 'Z1',
  monto: 500,
  presupuesto: 10_000,
  activo: true,
  dado: 1_000,
  restante: 9_000,
  conductores: 2,
  topeDiario: 2_500,
  vigenciaDias: 30,
  dadoUltimas24h: 500,
  encendidoEn: '2026-11-29 12:00:00',
};
type Pedido = { metodo: string; ruta: string; cuerpo: unknown };

describe('C-REGALO-COMERCIO-NUEVO: el regalo de negocios en «Saldo de conductores»', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('muestra lo entregado en palabras y guarda en la ruta del negocio', async () => {
    const pedidos: Pedido[] = [];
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
              zonas: [{ id: 'Z1', nombre: 'Ciudad Ejemplo', pais: 'VE', moneda: 'USD' }],
              ciudad: {
                zonaId: 'Z1',
                zona: 'Ciudad Ejemplo',
                moneda: 'USD',
                total: 0,
                conectados: 0,
                sinSaldo: 0,
                conductores: [],
              },
              regalosNuevos: [],
              regalosComercio: [REGALO],
              topes: {
                cargaMaxima: 10_000,
                regaloNuevoMaximo: 2_000,
                presupuestoRegaloNuevoMaximo: 100_000,
              },
            }
          : { regalo: REGALO };
      return new Response(JSON.stringify(datos), { status: 200 });
    });
    render(<SuperSaldoConductores idioma="es" />);
    const tarjeta = await screen.findByTestId('saldo-regalo-comercio');
    expect(within(tarjeta).getByText('Regalo de bienvenida para negocios nuevos')).toBeTruthy();
    expect(within(tarjeta).getByText(/2 negocios lo recibieron/)).toBeTruthy();
    await userEvent.click(
      within(tarjeta).getByRole('button', { name: 'Guardar el regalo de negocios' }),
    );
    await waitFor(() =>
      expect(pedidos.find((p) => p.metodo === 'PUT')?.ruta).toBe(
        '/datos/admin/regalo-comercio-nuevo/Z1',
      ),
    );
    expect(pedidos.find((p) => p.metodo === 'PUT')?.cuerpo).toMatchObject({
      monto: 500,
      presupuesto: 10_000,
      topeDiario: 2_500,
      vigenciaDias: 30,
      activo: true,
    });
  });
});

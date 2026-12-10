import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CorteBienvenida } from './CorteBienvenida';

/**
 * C-CORTE-BONO-RUTA en el panel (9 dic 2026): el corte de la bienvenida se ve en Configuración; solo el
 * dueño ve las casillas, y al guardar manda la clave, la fecha (vacía = sin corte) y el motivo.
 */
type Pedido = { metodo: string; ruta: string; cuerpo: unknown };
function servidor(dueno: boolean) {
  const pedidos: Pedido[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const p = {
      metodo: init?.method ?? 'GET',
      ruta: String(url).replace(/^https?:\/\/[^/]+/, ''),
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    };
    pedidos.push(p);
    const vacio = (p.cuerpo as { valor?: string } | undefined)?.valor === '';
    return new Response(
      JSON.stringify({
        finClientes: {
          valor: vacio ? '' : '2026-12-08 00:00:00',
          efectivo: vacio ? null : '2026-12-08 00:00:00',
          actualizadoEn: null,
        },
        saldoVence: { valor: null, actualizadoEn: null },
        dueno,
      }),
      { status: 200 },
    );
  });
  return pedidos;
}

describe('C-CORTE-BONO-RUTA · el corte de la bienvenida en el panel', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('quien no es el dueño lo ve, pero no lo puede cambiar', async () => {
    servidor(false);
    render(<CorteBienvenida idioma="es" />);
    expect((await screen.findByTestId('corte-rige')).textContent).toContain('2026-12-08 00:00:00');
    expect(screen.getByTestId('corte-solo-dueno')).toBeTruthy();
    expect(screen.queryByTestId('corte-fin-clientes')).toBeNull();
  });

  it('el dueño quita el corte con su motivo y queda sin corte', async () => {
    const pedidos = servidor(true);
    render(<CorteBienvenida idioma="es" />);
    await screen.findByTestId('corte-fin-clientes');
    await userEvent.type(screen.getByTestId('corte-motivo'), 'orden de Richard 9 dic');
    await userEvent.click(screen.getByTestId('corte-quitar-fin'));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('auditoría'));
    expect(pedidos.at(-1)).toMatchObject({
      metodo: 'PUT',
      ruta: '/datos/admin/saldo-regalos/corte-bono',
      cuerpo: { clave: 'fin_clientes', valor: '', motivo: 'orden de Richard 9 dic' },
    });
    expect(screen.getByTestId('corte-rige').textContent).toContain('Sin corte');
  });

  it('«Guardar» manda el día y la hora que estaban puestos', async () => {
    const pedidos = servidor(true);
    render(<CorteBienvenida idioma="es" />);
    await screen.findByTestId('corte-fin-clientes');
    await waitFor(() => expect(screen.getByDisplayValue('00:00:00')).toBeTruthy());
    await userEvent.type(screen.getByTestId('corte-motivo'), 'sigue igual');
    await userEvent.click(screen.getByTestId('corte-guardar-fin'));
    await waitFor(() => expect(pedidos.at(-1)?.metodo).toBe('PUT'));
    expect(pedidos.at(-1)?.cuerpo).toMatchObject({ valor: '2026-12-08 00:00:00' });
  });
});

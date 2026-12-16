import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReservasColgadas } from './ReservasColgadas';

/**
 * C-RESERVA-VIAJE-DEVUELTA en el panel: la comisión colgada de antes del arreglo se devuelve con
 * un botón y una confirmación que dice monto y nombre; sin nada colgado (o sin permiso) no aparece.
 */
type Pedido = { metodo: string; ruta: string; cuerpo: unknown };
const RESERVA = {
  operacionId: 'op-1',
  conductorId: 'cond-1',
  monto: 69,
  nombre: 'Conductor Ejemplo',
  moneda: 'USD',
};

function simular(listas: unknown[][], estado = 200) {
  const pedidos: Pedido[] = [];
  let gets = 0;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const p = {
      metodo: init?.method ?? 'GET',
      ruta: String(url).replace(/^https?:\/\/[^/]+/, ''),
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    };
    pedidos.push(p);
    const datos =
      p.metodo === 'GET'
        ? { reservas: listas[Math.min(gets++, listas.length - 1)] }
        : { ok: true, devuelto: 69 };
    return new Response(JSON.stringify(estado === 200 ? datos : { error: 'permiso' }), {
      status: estado,
    });
  });
  return pedidos;
}

describe('C-RESERVA-VIAJE-DEVUELTA: devolver una comisión colgada desde el panel', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('pide confirmación con monto y nombre, y devuelve esa sola', async () => {
    const pedidos = simular([[RESERVA], []]);
    render(<ReservasColgadas idioma="es" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Devolver' }));
    expect(screen.getByText(/Vas a devolver \$0[.,]69 al saldo de Conductor Ejemplo/)).toBeTruthy();
    expect(pedidos.some((p) => p.metodo === 'POST')).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar la devolución' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/Listo/));
    const posts = pedidos.filter((p) => p.metodo === 'POST');
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({
      ruta: '/datos/admin/reservas-colgadas/devolver',
      cuerpo: { operacionId: 'op-1', conductorId: 'cond-1' },
    });
  });

  it('sin nada colgado no muestra nada', async () => {
    const pedidos = simular([[]]);
    const { container } = render(<ReservasColgadas idioma="es" />);
    await waitFor(() => expect(pedidos.length).toBe(1));
    expect(container.innerHTML).toBe('');
  });

  it('sin permiso no muestra nada', async () => {
    const pedidos = simular([[RESERVA]], 403);
    const { container } = render(<ReservasColgadas idioma="en" />);
    await waitFor(() => expect(pedidos.length).toBe(1));
    expect(container.innerHTML).toBe('');
  });
});

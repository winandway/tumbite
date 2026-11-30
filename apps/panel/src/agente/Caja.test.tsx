import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AnularVenta, Caja, CrearPin } from './Caja';

/**
 * Paquete E (30 nov 2026) en el panel del Agente Divoox: crear el PIN, la caja con la comisión «Sin
 * definir» (nunca un porcentaje inventado), el cierre del día con PIN y anular con PIN.
 */
type Pedido = { metodo: string; ruta: string; cuerpo: unknown };
const SUMAS = {
  vendido: 3_000,
  ventas: 2,
  anulado: 0,
  pagoMovil: 2_000,
  efectivo: 1_000,
  pagado: 0,
  pagos: 0,
};
const CAJA = {
  dia: '2026-11-30',
  cerradoHoy: false,
  fondo: 10_000,
  deuda: 3_000,
  hoy: SUMAS,
  semana: SUMAS,
  mes: SUMAS,
  comision: { definida: true, bp: 1000, semana: 300 },
  porLiquidar: 3_000,
};

function servidor(respuestas: (p: Pedido) => unknown) {
  const pedidos: Pedido[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const p = {
      metodo: init?.method ?? 'GET',
      ruta: String(url).replace(/^https?:\/\/[^/]+/, ''),
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    };
    pedidos.push(p);
    return new Response(JSON.stringify(respuestas(p) ?? {}), { status: 200 });
  });
  return pedidos;
}
const dinero = (c: number) => `$${(c / 100).toFixed(2)}`;

describe('C-AGENTE-PIN y C-AGENTE-CAJA en el panel del agente', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('crear el PIN pide repetirlo y lo manda a su ruta', async () => {
    const pedidos = servidor(() => ({ ok: true }));
    const listo = vi.fn();
    render(<CrearPin idioma="es" alListo={listo} />);
    await userEvent.type(screen.getByTestId('agente-pin-nuevo'), '7391');
    await userEvent.type(screen.getByTestId('agente-pin-repite'), '7390');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar mi PIN' }));
    expect(screen.getByRole('alert').textContent).toMatch(/no coinciden/);
    expect(pedidos).toHaveLength(0);
    await userEvent.clear(screen.getByTestId('agente-pin-repite'));
    await userEvent.type(screen.getByTestId('agente-pin-repite'), '7391');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar mi PIN' }));
    await waitFor(() => expect(listo).toHaveBeenCalled());
    expect(pedidos[0]).toMatchObject({
      metodo: 'POST',
      ruta: '/datos/agent/pin',
      cuerpo: { pin: '7391' },
    });
  });

  it('C-AGENTE-COMISION-10: la caja muestra la comisión ganada al 10 % y cierra el día solo con el PIN', async () => {
    const pedidos = servidor((p) =>
      p.metodo === 'GET' ? { caja: CAJA, liquidaciones: [], cierres: [] } : { cierre: {} },
    );
    render(<Caja idioma="es" dinero={dinero} pagoMovil />);
    const comision = await screen.findByTestId('agente-caja-comision');
    expect(comision.textContent).toMatch(/\$3\.00/);
    expect(comision.textContent).toMatch(/10 %/);
    expect(comision.textContent).not.toMatch(/Sin definir/);
    expect(screen.getByTestId('agente-caja-hoy').textContent).toMatch(/Por pago móvil: \$20\.00/);
    await userEvent.click(screen.getByTestId('agente-cerrar-dia'));
    const confirmar = screen.getByTestId('agente-cerrar-dia-confirmar');
    expect((confirmar as HTMLButtonElement).disabled).toBe(true);
    await userEvent.type(screen.getByTestId('agente-pin-cierre'), '2580');
    await userEvent.click(confirmar);
    await waitFor(() =>
      expect(pedidos.find((x) => x.metodo === 'POST')).toMatchObject({
        ruta: '/datos/agent/close-day',
        cuerpo: { pin: '2580' },
      }),
    );
  });

  it('anular una venta pide el PIN', async () => {
    const pedidos = servidor(() => ({ anulada: {} }));
    const listo = vi.fn();
    render(<AnularVenta idioma="en" ventaId="va-abc-1" alListo={listo} />);
    await userEvent.click(screen.getByTestId('agente-anular'));
    await userEvent.type(screen.getByTestId('agente-pin-anular-va-abc-1'), '2580');
    await userEvent.click(screen.getByRole('button', { name: 'Yes, reverse the sale' }));
    await waitFor(() => expect(listo).toHaveBeenCalled());
    expect(pedidos[0]).toMatchObject({
      ruta: '/datos/agent/sales/va-abc-1/undo',
      cuerpo: { pin: '2580' },
    });
  });
});

import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HITOS_PUNTOS } from '@tumbite/compartido';
import { SuperPuntos } from './SuperPuntos';

// C-PUNTOS-POR-COMISION (6 dic 2026): el equipo ve los ocho hitos y su premio, y el pago a la
// billetera está APAGADO hasta que Gerencia confirme los montos; encenderlo pide confirmación.
describe('C-PUNTOS-POR-COMISION en el panel', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function servidor() {
    const llamadas: { metodo: string; url: string; cuerpo?: unknown }[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const metodo = init?.method ?? 'GET';
      llamadas.push({
        metodo,
        url: String(url),
        cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
      });
      if (metodo === 'PUT') return new Response(JSON.stringify({ ok: true }), { status: 200 });
      return new Response(
        JSON.stringify({
          hitos: HITOS_PUNTOS,
          valores: [],
          topes: [],
          estados: [],
          pagosActivos: false,
          conductoresConPuntos: 4,
          puntosTotales: 120,
        }),
        { status: 200 },
      );
    });
    return llamadas;
  }

  it('muestra los ocho hitos con su premio y el pago apagado', async () => {
    servidor();
    render(<SuperPuntos idioma="es" />);
    const tabla = await screen.findByTestId('puntos-hitos');
    await waitFor(() => expect(within(tabla).getAllByRole('row')).toHaveLength(9));
    expect(within(tabla).getByText('Corona')).toBeTruthy();
    expect(screen.getByTestId('puntos-pagos').textContent).not.toBe('');
    expect(screen.getByTestId('puntos-pagos').className).not.toContain('texto-exito');
  });

  it('encender el pago pide confirmación: sin el sí no manda nada', async () => {
    const llamadas = servidor();
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<SuperPuntos idioma="es" />);
    await screen.findByTestId('puntos-hitos');
    const boton = await screen.findByRole('button', { name: /encender/i });
    await userEvent.click(boton);
    expect(confirmar).toHaveBeenCalledTimes(1);
    expect(llamadas.filter((l) => l.metodo === 'PUT')).toEqual([]);
    confirmar.mockReturnValue(true);
    await userEvent.click(boton);
    await waitFor(() =>
      expect(llamadas.filter((l) => l.metodo === 'PUT')).toEqual([
        {
          metodo: 'PUT',
          url: expect.stringContaining('/datos/admin/puntos/pagos'),
          cuerpo: { activos: true },
        },
      ]),
    );
  });
});

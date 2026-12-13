import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Agente } from './Agente';

/**
 * C-VENTA-MOTIVO (13 dic 2026, Gerencia): antes de enviar, la casilla del monto dice el mínimo y el
 * máximo y, si el monto no entra, POR QUÉ (nunca un botón apagado sin explicar). Donde el saldo para
 * vender es prepago, tampoco deja pasar de ese saldo, y si está en cero lo dice arriba.
 */
const YO = {
  nombre: 'Gerente De Ejemplo',
  ciudad: 'Ciudad De Ejemplo',
  servicioActivo: true,
  moneda: 'USD',
  pagaEn: 'USD',
  tasa: null,
  fondo: 10_000,
  fondoBajo: false,
  deuda: 0,
  pagadoHoy: 0,
  vendidoHoy: 0,
  topePago: 10_000,
  topeDia: 50_000,
  topeVenta: 10_000,
  ventaMinima: 1_000,
  topeDeuda: 50_000,
  pagosBloqueados: false,
  tienePin: true,
  pais: 'VE',
};

function servidor(extra: Record<string, unknown> = {}) {
  vi.stubGlobal('fetch', async (url: string) => {
    const ruta = String(url).replace(/^https?:\/\/[^/]+/, '');
    if (ruta === '/datos/agent/me')
      return new Response(JSON.stringify({ agente: { ...YO, ...extra } }));
    if (ruta === '/datos/agent/drivers/find')
      return new Response(
        JSON.stringify({
          conductor: {
            id: 'c1',
            nombre: 'Conductor De Ejemplo',
            telefonoFinal: '0010',
            conFoto: false,
          },
        }),
      );
    if (ruta === '/datos/agent/businesses') return new Response(JSON.stringify({ comercios: [] }));
    return new Response(JSON.stringify({ error: 'No hay datos.' }), { status: 404 });
  });
}

async function hastaElMonto() {
  render(<Agente ruta="/es/gerente" idioma="es" />);
  await screen.findByTestId('agente-inicio');
  await userEvent.click((await screen.findAllByRole('button', { name: /Vender saldo/ }))[0]!);
  await screen.findByTestId('agente-vender');
  await userEvent.type(screen.getAllByRole('textbox')[0]!, '04140000010');
  await userEvent.click(screen.getByRole('button', { name: 'Buscar' }));
  await screen.findByTestId('agente-venta-limites');
  return screen.getAllByRole('textbox').at(-1)!;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('C-VENTA-MOTIVO: la casilla del monto', () => {
  it('debajo del mínimo y encima del máximo dice por qué y no deja revisar', async () => {
    servidor();
    const monto = await hastaElMonto();
    await userEvent.type(monto, '5');
    expect((await screen.findByTestId('agente-venta-motivo')).textContent).toMatch(
      /^La recarga mínima en tu ciudad es de .*10/,
    );
    expect(screen.getByRole('button', { name: 'Revisar la venta' })).toHaveProperty(
      'disabled',
      true,
    );
    await userEvent.clear(monto);
    await userEvent.type(monto, '150');
    expect((await screen.findByTestId('agente-venta-motivo')).textContent).toMatch(
      /^El máximo por venta es de .*100/,
    );
    await userEvent.clear(monto);
    await userEvent.type(monto, '20');
    expect(screen.queryByTestId('agente-venta-motivo')).toBeNull();
    expect(screen.getByRole('button', { name: 'Revisar la venta' })).toHaveProperty(
      'disabled',
      false,
    );
  });

  it('prepago: con el saldo para vender en cero lo dice arriba y no deja pasar de él', async () => {
    servidor({ pagaEn: 'VES', saldoParaVender: 0 });
    const monto = await hastaElMonto();
    expect((await screen.findByTestId('agente-venta-sin-saldo')).textContent).toMatch(
      /^Tu saldo para vender es de .*0.*Pídele a Divoox/,
    );
    await userEvent.type(monto, '20');
    expect(screen.getByRole('button', { name: 'Revisar la venta' })).toHaveProperty(
      'disabled',
      true,
    );
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DarPromo, type EstadoPromo, TarjetaPromo } from './Promo';

/**
 * C-PROMO-GERENTE (6 dic 2026) en el panel del Gerente: la tarjeta aparte de su saldo de venta, el
 * motivo con ejemplos que se tocan, su propia cuenta sin botón de dar, y la entrega con su PIN.
 */
type Pedido = { metodo: string; ruta: string; cuerpo: unknown };
const PROMO: EstadoPromo = {
  disponible: 5_000,
  moneda: 'USD',
  soloConductores: false,
  movimientos: [],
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

describe('C-PROMO-GERENTE en el panel del Gerente', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('la tarjeta muestra lo disponible y sin saldo no deja dar', () => {
    const dar = vi.fn();
    const { rerender } = render(<TarjetaPromo idioma="es" promo={PROMO} alDar={dar} />);
    expect(screen.getByTestId('agente-promo-disponible').textContent).toBe('$50.00');
    expect(screen.getByText('Saldo promocional disponible')).toBeTruthy();
    expect(screen.getByTestId('agente-ir-promo')).toHaveProperty('disabled', false);
    rerender(<TarjetaPromo idioma="es" promo={{ ...PROMO, disponible: 0 }} alDar={dar} />);
    expect(screen.getByTestId('agente-ir-promo')).toHaveProperty('disabled', true);
  });

  it('a su propia cuenta no hay botón de dar', async () => {
    servidor((p) =>
      p.ruta === '/datos/agent/promo/find'
        ? {
            persona: {
              id: 'yo',
              tipo: 'cliente',
              nombre: 'Gerente Ejemplo',
              telefonoFinal: '0011',
              propio: true,
            },
          }
        : {},
    );
    render(
      <DarPromo idioma="es" cuenta="g" promo={PROMO} alCambiar={vi.fn()} alVolver={vi.fn()} />,
    );
    await userEvent.click(screen.getByRole('radio', { name: 'Cliente' }));
    await userEvent.type(screen.getByLabelText('o su código de invitación'), 'EJEMPLO01');
    await userEvent.click(screen.getByTestId('agente-promo-buscar'));
    await waitFor(() => expect(screen.getByTestId('agente-promo-propio')).toBeTruthy());
    expect(screen.queryByTestId('agente-promo-revisar')).toBeNull();
  });

  it('el motivo se toca de los ejemplos y la entrega va con su PIN', async () => {
    const pedidos = servidor((p) =>
      p.ruta === '/datos/agent/promo/find'
        ? {
            persona: {
              id: 'c1',
              tipo: 'conductor',
              nombre: 'Conductor Ejemplo',
              telefonoFinal: '0012',
              propio: false,
            },
          }
        : p.ruta === '/datos/agent/promo/grants'
          ? {
              recibo: {
                id: 'r1',
                concepto: 'entrega',
                nombre: 'Conductor Ejemplo',
                monto: 1_000,
                moneda: 'USD',
                motivo: 'Grabó un video para Divoox',
              },
              promo: { ...PROMO, disponible: 4_000 },
            }
          : {},
    );
    const cambiar = vi.fn();
    render(
      <DarPromo idioma="es" cuenta="g" promo={PROMO} alCambiar={cambiar} alVolver={vi.fn()} />,
    );
    await userEvent.type(screen.getByLabelText('o su código de invitación'), 'EJEMPLO01');
    await userEvent.click(screen.getByTestId('agente-promo-buscar'));
    await waitFor(() => expect(screen.getByTestId('agente-promo-ficha')).toBeTruthy());
    await userEvent.type(screen.getByLabelText('Monto'), '10');
    // Sin motivo no se puede revisar.
    expect(screen.getByTestId('agente-promo-revisar')).toHaveProperty('disabled', true);
    await userEvent.click(screen.getByRole('button', { name: 'Grabó un video para Divoox' }));
    expect((screen.getByTestId('agente-promo-motivo') as HTMLTextAreaElement).value).toBe(
      'Grabó un video para Divoox',
    );
    await userEvent.click(screen.getByTestId('agente-promo-revisar'));
    await userEvent.type(screen.getByTestId('agente-pin-promo'), '2580');
    await userEvent.click(screen.getByTestId('agente-promo-dar-boton'));
    await waitFor(() => expect(screen.getByTestId('agente-promo-listo')).toBeTruthy());
    const dado = pedidos.find((p) => p.ruta === '/datos/agent/promo/grants');
    expect(dado?.cuerpo).toMatchObject({
      personaId: 'c1',
      tipo: 'conductor',
      monto: 1_000,
      motivo: 'Grabó un video para Divoox',
      pin: '2580',
    });
    expect(cambiar).toHaveBeenCalledWith(expect.objectContaining({ disponible: 4_000 }));
  });
});

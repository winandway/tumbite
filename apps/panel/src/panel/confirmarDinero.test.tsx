import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { RecargasRestaurantesAdmin } from './RecargasRestaurantesAdmin';
import { BandejaAgentes } from './SuperAgentesExtra';

/**
 * C-REVISION-EN-TARJETAS (12 dic 2026, Gerencia): en TODA lista del panel con botones que mueven
 * dinero, cada elemento va en su tarjeta, el botón dice el monto y el nombre, y nada sale al servidor
 * sin la ventana que los repite. Aquí, las recargas de negocios y los fondos de agentes; las demás
 * pantallas lo prueban en sus propios archivos. Los nombres son de ejemplo.
 */
type Llamada = { metodo: string; url: string; cuerpo?: unknown };
function servidor(get: unknown) {
  const llamadas: Llamada[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    llamadas.push({
      metodo,
      url: String(url),
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    return new Response(JSON.stringify(metodo === 'GET' ? get : { ok: true }), { status: 200 });
  });
  return llamadas;
}
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('C-REVISION-EN-TARJETAS · otras listas con botones de dinero', () => {
  it('recargas de negocios: «Acreditar» nombra monto y negocio, y no acredita sin confirmar', async () => {
    const llamadas = servidor({
      recargas: [
        {
          id: 'rec-1',
          restaurante: 'Comercio Ejemplo',
          monto: 1000,
          moneda: 'USD',
          referencia: 'REF-EJEMPLO-1',
          banco: null,
          creadoEn: '2026-12-11 14:00:00',
        },
      ],
    });
    render(<RecargasRestaurantesAdmin idioma="es" />);
    const tarjeta = await screen.findByTestId('recarga-rec-1');
    const envios = () => llamadas.filter((l) => l.metodo === 'POST');
    fireEvent.click(
      within(tarjeta).getByRole('button', { name: /^Acreditar .*10[.,]00.* a Comercio Ejemplo$/ }),
    );
    expect(envios()).toHaveLength(0);
    const ventana = screen.getByTestId('confirmar-dinero');
    expect(ventana.textContent).toContain('Comercio Ejemplo');
    expect(ventana.textContent).toContain('REF-EJEMPLO-1');
    fireEvent.click(within(ventana).getByRole('button', { name: 'Cancelar' }));
    expect(envios()).toHaveLength(0);
    fireEvent.click(within(tarjeta).getByRole('button', { name: /^Acreditar / }));
    fireEvent.click(
      within(screen.getByTestId('confirmar-dinero')).getByRole('button', {
        name: /^Sí, acreditar .* a Comercio Ejemplo$/,
      }),
    );
    await waitFor(() => expect(envios()).toHaveLength(1));
    expect(envios()[0]!.url).toContain('/recargas/rec-1/acreditar');
  });

  it('fondos de agentes: cada fondo en su tarjeta, «Firmar» nombra monto y agente, y no firma sin confirmar', async () => {
    const llamadas = servidor({});
    render(
      <BandejaAgentes
        idioma="es"
        alertas={[]}
        porFirmar={[
          {
            id: 'f-1',
            agenteId: 'a-1',
            agente: 'Agente Uno',
            monto: 5000,
            comprobante: 'C-1',
            motivo: '',
          },
          {
            id: 'f-2',
            agenteId: 'a-2',
            agente: 'Agente Dos',
            monto: 8000,
            comprobante: 'C-2',
            motivo: '',
          },
        ]}
        dinero={(c) => `US$ ${(c / 100).toFixed(2)}`}
        alCambiar={() => {}}
      />,
    );
    const dos = screen.getByTestId('fondo-f-2');
    expect(within(dos).queryByText('Agente Uno')).toBeNull();
    fireEvent.click(within(dos).getByRole('button', { name: 'Firmar US$ 80.00 para Agente Dos' }));
    expect(llamadas).toHaveLength(0);
    fireEvent.click(
      within(screen.getByTestId('confirmar-dinero')).getByRole('button', {
        name: 'Sí, firmar US$ 80.00 para Agente Dos',
      }),
    );
    await waitFor(() => expect(llamadas).toHaveLength(1));
    expect(llamadas[0]!.url).toContain('/datos/admin/agentes/fondos/f-2/firmar');
    expect(llamadas[0]!.cuerpo).toEqual({ aprobar: true });
  });
});

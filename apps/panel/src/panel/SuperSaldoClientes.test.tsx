import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { SuperSaldoClientes } from './SuperSaldoClientes';

/**
 * C-REVISION-EN-TARJETAS (12 dic 2026, Gerencia): cada viaje pagado con saldo en revisión va en su
 * propia tarjeta, con sus botones adentro y el nombre de la persona en el texto, y nada mueve dinero
 * sin una ventana que repita el monto y los nombres. Los nombres son de ejemplo.
 */
type Llamada = { metodo: string; url: string; cuerpo?: unknown };
const TOPES = { porCarga: 5000, porDiaEquipo: 20000, porDiaCliente: 10000 };
const DATOS = {
  clientes: [],
  resumen: { disponible: 0, apartado: 0, enRevision: 700, moneda: 'USD' },
  revisiones: [
    {
      operacionId: 'op-uno',
      monto: 200,
      moneda: 'USD',
      detalle: 'No se pudo comprobar el recorrido.',
      cliente: 'Ana Ejemplo',
      conductor: 'Luis Ejemplo',
      creadoEn: '2026-12-11 14:00:00',
    },
    {
      operacionId: 'op-dos',
      monto: 500,
      moneda: 'USD',
      detalle: 'El viaje duró muy poco.',
      cliente: 'Marta Ejemplo',
      conductor: 'Pablo Ejemplo',
      creadoEn: '2026-12-11 15:00:00',
    },
  ],
  topes: TOPES,
  maximos: TOPES,
};
function servidor() {
  const llamadas: Llamada[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    llamadas.push({
      metodo: init?.method ?? 'GET',
      url: String(url),
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    const metodo = init?.method ?? 'GET';
    const u = String(url);
    // La carga masiva de la misma pantalla lee sus propias dos rutas.
    const MASIVA = { porCliente: 500, porCarga: 5000, porDiaPersona: 5000, porDiaGlobal: 10000 };
    const cuerpo =
      metodo !== 'GET'
        ? { ok: true }
        : u.includes('/saldo-regalos/masiva')
          ? { cargas: [], topes: MASIVA, maximos: MASIVA }
          : u.includes('/saldo-regalos/reglas')
            ? { zonas: [] }
            : DATOS;
    return new Response(JSON.stringify(cuerpo), { status: 200 });
  });
  return llamadas;
}
afterEach(() => vi.unstubAllGlobals());

describe('C-REVISION-EN-TARJETAS · viajes pagados con saldo en revisión', () => {
  it('cada viaje va en su tarjeta, con sus datos y sus dos botones adentro, con el nombre en el texto', async () => {
    servidor();
    render(<SuperSaldoClientes idioma="es" />);
    const dos = await screen.findByTestId('revision-op-dos');
    const uno = screen.getByTestId('revision-op-uno');
    // Los botones de un viaje viven DENTRO de su tarjeta, junto a su monto, su cliente y su conductor.
    expect(within(dos).getByText('Marta Ejemplo')).toBeTruthy();
    expect(within(dos).getByText('Pablo Ejemplo')).toBeTruthy();
    expect(within(dos).getByText(/5[.,]00/)).toBeTruthy();
    expect(
      within(dos).getByRole('button', { name: 'Aprobar y pagar a Pablo Ejemplo' }),
    ).toBeTruthy();
    expect(
      within(dos).getByRole('button', { name: 'Rechazar y devolver a Marta Ejemplo' }),
    ).toBeTruthy();
    expect(
      within(uno).getByRole('button', { name: 'Aprobar y pagar a Luis Ejemplo' }),
    ).toBeTruthy();
    expect(within(uno).queryByText('Pablo Ejemplo')).toBeNull();
    // Ningún botón genérico sin nombre.
    expect(screen.queryByRole('button', { name: 'Aprobar y pagar al conductor' })).toBeNull();
  });

  it('aprobar no mueve el dinero hasta confirmar en la ventana que repite monto y nombres; cancelar no manda nada', async () => {
    const llamadas = servidor();
    render(<SuperSaldoClientes idioma="es" />);
    const dos = await screen.findByTestId('revision-op-dos');
    const envios = () => llamadas.filter((l) => l.metodo === 'POST');
    fireEvent.click(within(dos).getByRole('button', { name: 'Aprobar y pagar a Pablo Ejemplo' }));
    expect(envios()).toHaveLength(0);
    let ventana = screen.getByTestId('revision-confirmar');
    expect(ventana.textContent).toMatch(/5[.,]00/);
    expect(ventana.textContent).toContain('Pablo Ejemplo');
    expect(ventana.textContent).toContain('Marta Ejemplo');
    fireEvent.click(within(ventana).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByTestId('revision-confirmar')).toBeNull();
    expect(envios()).toHaveLength(0);
    // Rechazar: su propia ventana, con el nombre del cliente; al confirmar, sale UNA llamada de ese viaje.
    fireEvent.click(
      within(dos).getByRole('button', { name: 'Rechazar y devolver a Marta Ejemplo' }),
    );
    ventana = screen.getByTestId('revision-confirmar');
    fireEvent.click(
      within(ventana).getByRole('button', { name: /Sí, devolver .* a Marta Ejemplo/ }),
    );
    await waitFor(() => expect(envios()).toHaveLength(1));
    expect(envios()[0]!.url).toContain('/datos/admin/saldo-clientes/revisiones/op-dos');
    expect(envios()[0]!.cuerpo).toMatchObject({ aprobar: false });
  });
});

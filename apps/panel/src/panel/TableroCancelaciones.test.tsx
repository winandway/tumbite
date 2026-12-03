import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TableroCancelaciones } from './TableroCancelaciones';
import { PermisosContexto } from './permisosPanel';

/**
 * C-CANCELACION-JUSTA, ajuste de Richard (2 dic 2026) — todos los países. El tablero del panel: cuántas
 * hubo, cuánto se acreditó, cuánto se cobró y quién tiene más strikes; y la suspensión, apagada hasta
 * encenderla aquí (solo quien configura viajes).
 */
const TABLERO = {
  dias: 30,
  reglas: {
    strikesParaAviso: 3,
    borrarTrasViajes: 10,
    suspension: { activa: false, strikes: 5, dias: 7 },
  },
  porMoneda: [
    {
      moneda: 'USD',
      cuantas: 4,
      cancelaciones: 3,
      noSePresento: 1,
      acreditado: 350,
      cobrado: 200,
      pendiente: 150,
    },
  ],
  masStrikes: [{ id: 'c1', nombre: 'Cliente Ejemplo', strikes: 3, debe: 150, moneda: 'USD' }],
};

function servidor() {
  const llamadas: { metodo: string; url: string; cuerpo: unknown }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    llamadas.push({
      metodo,
      url: String(url),
      cuerpo: init?.body ? JSON.parse(String(init.body)) : null,
    });
    if (metodo === 'PUT')
      return new Response(JSON.stringify({ reglas: JSON.parse(String(init?.body)) }));
    return new Response(JSON.stringify(TABLERO));
  });
  return llamadas;
}
afterEach(() => vi.unstubAllGlobals());

describe('C-CANCELACION-JUSTA · tablero del panel', () => {
  it('muestra cuántas, lo acreditado, lo cobrado, lo pendiente y quién tiene más strikes', async () => {
    servidor();
    render(<TableroCancelaciones idioma="es" />);
    const usd = await screen.findByTestId('cancelaciones-USD');
    expect(usd.textContent).toMatch(/Cancelaciones con cargo: 3/);
    expect(usd.textContent).toMatch(/Acreditado a conductores: .*3[.,]50/);
    expect(usd.textContent).toMatch(/Cobrado a clientes: .*2[.,]00/);
    expect(usd.textContent).toMatch(/Por cobrar a clientes: .*1[.,]50/);
    expect(screen.getByTestId('cancelaciones-strikes').textContent).toMatch(
      /Cliente Ejemplo · 3 strikes/,
    );
  });

  it('la suspensión viene apagada y se enciende y guarda desde aquí', async () => {
    const llamadas = servidor();
    render(<TableroCancelaciones idioma="es" />);
    const casilla = (await screen.findByTestId('cancelaciones-suspension')) as HTMLInputElement;
    expect(casilla.checked).toBe(false);
    await userEvent.click(casilla);
    await userEvent.click(screen.getByRole('button', { name: 'Guardar reglas' }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'PUT')?.cuerpo).toMatchObject({
        suspension: { activa: true, strikes: 5, dias: 7 },
      }),
    );
  });

  it('quien no configura viajes solo mira: sin botón de guardar', async () => {
    servidor();
    render(
      <PermisosContexto.Provider
        value={{
          acceso: null,
          cargando: false,
          puedeVer: (p) => p !== 'viajes.configurar',
          recargar: () => undefined,
        }}
      >
        <TableroCancelaciones idioma="es" />
      </PermisosContexto.Provider>,
    );
    await screen.findByTestId('tablero-cancelaciones');
    expect(screen.queryByRole('button', { name: 'Guardar reglas' })).toBeNull();
  });
});

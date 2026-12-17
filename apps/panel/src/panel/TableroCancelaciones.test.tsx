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

  describe('anular un cargo a un pasajero (C-UN-VIAJE-UN-CONDUCTOR)', () => {
    const DEUDAS = [
      {
        id: 'd-pend',
        clienteId: 'c1',
        cliente: 'Pasajero Pendiente',
        motivo: 'no_se_presento',
        monto: 75,
        moneda: 'USD',
        estado: 'pendiente',
        operacionId: 'op1',
        conductor: 'Conductor Uno',
        creadoEn: '2026-12-17 22:24:53',
      },
      {
        id: 'd-cob',
        clienteId: 'c2',
        cliente: 'Pasajero Cobrado',
        motivo: 'no_se_presento',
        monto: 119,
        moneda: 'USD',
        estado: 'cobrada',
        operacionId: 'op2',
        conductor: 'Conductor Dos',
        creadoEn: '2026-12-17 19:33:01',
      },
      {
        id: 'd-ya',
        clienteId: 'c3',
        cliente: 'Pasajero Anulado',
        motivo: 'cancelacion',
        monto: 100,
        moneda: 'USD',
        estado: 'perdonada',
        operacionId: null,
        conductor: null,
        creadoEn: '2026-12-16 10:00:00',
      },
    ];
    function conDeudas() {
      const llamadas: { metodo: string; url: string; cuerpo: unknown }[] = [];
      vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
        const metodo = init?.method ?? 'GET';
        llamadas.push({
          metodo,
          url: String(url),
          cuerpo: init?.body ? JSON.parse(String(init.body)) : null,
        });
        if (metodo === 'POST') return new Response(JSON.stringify({ repetida: false }));
        return new Response(JSON.stringify({ ...TABLERO, deudas: DEUDAS }));
      });
      return llamadas;
    }

    it('la pendiente dice «Anular cargo» y la cobrada «Anular y devolver»; la anulada no tiene botón', async () => {
      conDeudas();
      render(<TableroCancelaciones idioma="es" />);
      const pend = await screen.findByTestId('cargo-d-pend');
      expect(pend.textContent).toMatch(/Anular cargo/);
      expect(screen.getByTestId('cargo-d-cob').textContent).toMatch(/Anular y devolver/);
      expect(screen.getByTestId('cargo-d-ya').querySelector('button')).toBeNull();
    });

    it('pide motivo de al menos 10 letras antes de confirmar y llama a la ruta sin devolver en la pendiente', async () => {
      const llamadas = conDeudas();
      render(<TableroCancelaciones idioma="es" />);
      await userEvent.click(await screen.findByRole('button', { name: 'Anular cargo' }));
      const confirmar = screen.getByRole('button', { name: /Confirmar: anular el cargo/ });
      expect((confirmar as HTMLButtonElement).disabled).toBe(true);
      await userEvent.type(screen.getByTestId('motivo-d-pend'), 'Viaje reofrecido tras soltarlo');
      expect((confirmar as HTMLButtonElement).disabled).toBe(false);
      await userEvent.click(confirmar);
      await waitFor(() => {
        const post = llamadas.find((l) => l.metodo === 'POST');
        expect(post?.url).toMatch(/\/datos\/admin\/deudas-pasajero\/d-pend\/anular$/);
        expect(post?.cuerpo).toMatchObject({
          motivo: 'Viaje reofrecido tras soltarlo',
          devolverAlPasajero: false,
        });
      });
    });

    it('la cobrada anula y devuelve al pasajero', async () => {
      const llamadas = conDeudas();
      render(<TableroCancelaciones idioma="es" />);
      await userEvent.click(await screen.findByRole('button', { name: 'Anular y devolver' }));
      await userEvent.type(screen.getByTestId('motivo-d-cob'), 'El viaje ya tuvo otro conductor');
      await userEvent.click(screen.getByRole('button', { name: /anular y devolver el dinero/ }));
      await waitFor(() =>
        expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toMatchObject({
          devolverAlPasajero: true,
        }),
      );
    });

    it('«Quitar todos los pendientes» pide motivo y llama a la ruta del lote', async () => {
      const llamadas = conDeudas();
      render(<TableroCancelaciones idioma="es" />);
      await userEvent.click(
        await screen.findByRole('button', { name: 'Quitar todos los cargos pendientes' }),
      );
      const confirmar = screen.getByRole('button', { name: /quitar todos los pendientes/ });
      expect((confirmar as HTMLButtonElement).disabled).toBe(true);
      await userEvent.type(screen.getByTestId('motivo-lote'), 'Quitamos las sanciones al empezar');
      await userEvent.click(confirmar);
      await waitFor(() => {
        const post = llamadas.find((l) => l.metodo === 'POST');
        expect(post?.url).toMatch(/\/datos\/admin\/deudas-pasajero\/anular-todas$/);
        expect(post?.cuerpo).toMatchObject({
          alcance: 'pendientes',
          motivo: 'Quitamos las sanciones al empezar',
        });
      });
    });

    it('«Anular y devolver todos los cobrados» manda el alcance de las cobradas', async () => {
      const llamadas = conDeudas();
      render(<TableroCancelaciones idioma="es" />);
      await userEvent.click(
        await screen.findByRole('button', { name: 'Anular y devolver todos los cobrados' }),
      );
      await userEvent.type(screen.getByTestId('motivo-lote'), 'Quitamos las sanciones al empezar');
      await userEvent.click(screen.getByRole('button', { name: /devolver todos los cobrados/ }));
      await waitFor(() =>
        expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toMatchObject({
          alcance: 'cobradas',
        }),
      );
    });

    it('sin permiso de reembolsos no aparece ningún botón de anular', async () => {
      conDeudas();
      render(
        <PermisosContexto.Provider
          value={{
            acceso: null,
            cargando: false,
            puedeVer: (p) => p !== 'dinero.reembolsar',
            recargar: () => undefined,
          }}
        >
          <TableroCancelaciones idioma="es" />
        </PermisosContexto.Provider>,
      );
      await screen.findByTestId('cargo-d-pend');
      expect(screen.queryByRole('button', { name: /Anular/ })).toBeNull();
    });
  });
});

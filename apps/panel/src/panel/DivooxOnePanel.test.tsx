import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DivooxOnePanel } from './DivooxOnePanel';

/**
 * C-DIVOOX-ONE en el panel (13 dic 2026): el interruptor por ciudad (apagado al publicar), el gasto de
 * hoy contra el tope fijo de 5 dólares y la medición del piloto con «viajes sin toque: cero».
 */
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status });

afterEach(() => vi.unstubAllGlobals());

const estado = (encendida: boolean, micro: number, sinToque = 0) => ({
  zonas: [{ id: 'VE-UNO', nombre: 'Ciudad Norte', pais: 'VE', encendida }],
  gasto: {
    centavos: Math.floor(micro / 10_000),
    microdolares: micro,
    topeCentavos: 500,
    llamadas: 9,
    llegoAlTope: micro >= 5_000_000,
    intentosSinToque: sinToque,
  },
  medicion: {
    zonas: encendida
      ? {
          'VE-UNO': {
            frases: 10,
            tarjetas: 4,
            cambiadas: 1,
            confirmadas: 2,
            viajes: 2,
            canceladosOne: 0,
            manuales: 5,
            canceladosManual: 1,
          },
        }
      : {},
    viajesSinToque: 0,
  },
});

describe('C-DIVOOX-ONE · Configuración', () => {
  it('nace apagado; al tocar la ciudad se enciende con PUT y muestra el gasto con sus fracciones', async () => {
    const puestos: unknown[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (String(url) === '/datos/admin/one' && init?.method === 'PUT') {
        puestos.push(JSON.parse(String(init.body)));
        return json({ ok: true });
      }
      if (String(url) === '/datos/admin/one') return json(estado(puestos.length > 0, 2_672));
      return json({});
    });
    render(<DivooxOnePanel idioma="es" />);
    const casilla = (await screen.findByTestId('divoox-one-VE-UNO')).querySelector('input')!;
    expect(casilla.checked).toBe(false);
    expect(screen.getByTestId('divoox-one-gasto').textContent).toContain('$0.0027');
    expect(screen.getByTestId('divoox-one-gasto').textContent).toContain('$5.00');
    await userEvent.click(casilla);
    await waitFor(() => expect(puestos).toEqual([{ zonas: { 'VE-UNO': true } }]));
    await waitFor(() =>
      expect(
        (screen.getByTestId('divoox-one-VE-UNO').querySelector('input') as HTMLInputElement)
          .checked,
      ).toBe(true),
    );
    expect(screen.getByTestId('divoox-one-medicion').textContent).toContain('Ciudad Norte');
  });

  it('al llegar al tope lo dice y muestra los intentos del modelo que el servidor negó', async () => {
    vi.stubGlobal('fetch', async () => json(estado(true, 5_000_000, 2)));
    render(<DivooxOnePanel idioma="es" />);
    expect(await screen.findByText(/Llegó al tope de hoy/)).toBeTruthy();
    expect(screen.getByText(/intentó pedir 2 viajes sin el toque/)).toBeTruthy();
  });
});

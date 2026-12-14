import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RACHA_FABRICA } from '@tumbite/compartido';
import { RachaConfiguracion, SuperRacha } from './SuperRacha';
import { RachaGerente } from '../agente/RachaGerente';

/**
 * C-RACHA-DIVOOX en los paneles (14 dic 2026, Richard por Gerencia): el superadmin ve el costo del mes
 * por ciudad y el ranking; en Configuración fija los números por ciudad (con historial). El Gerente de
 * Zona ve el ranking de su equipo y el costo de su ciudad.
 */
const DATOS = {
  fabrica: RACHA_FABRICA,
  todas: null,
  ciudades: [
    { id: 'Z1', nombre: 'Ciudad Uno', pais: 'VE', config: { ...RACHA_FABRICA, origen: 'fabrica' } },
  ],
  costo: [
    {
      zona: 'Z1',
      ganado: 1234,
      usado: 500,
      viajes: 40,
      vivo: 734,
      tope: 10000,
      servicioMesAnterior: 20000,
    },
  ],
  ranking: [
    { id: 'c1', nombre: 'Ana Pérez', zona: 'Z1', dias: 9, mejor: 12, protectores: 1, saldo: 85 },
  ],
  historial: [],
};

describe('C-RACHA-DIVOOX: paneles', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('el superadmin ve el costo del mes con el nombre de la ciudad y el ranking', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify(DATOS), { status: 200 }));
    render(<SuperRacha idioma="es" />);
    const costo = await screen.findByTestId('racha-costo');
    expect(costo.textContent).toMatch(/Ciudad Uno/);
    expect(costo.textContent).toMatch(/12[.,]34/);
    expect(costo.textContent).toMatch(/100[.,]00/);
    const ranking = screen.getByTestId('racha-ranking').textContent ?? '';
    expect(ranking).toMatch(/Ana Pérez/);
    expect(ranking).toMatch(/9/);
    expect(ranking).toMatch(/Sí/);
  });

  it('la configuración: valor fuera de rango no deja guardar; guardar manda la ciudad y sus números', async () => {
    const llamadas: { url: string; metodo: string; cuerpo: unknown }[] = [];
    vi.stubGlobal('fetch', async (url: string, op?: RequestInit) => {
      const metodo = op?.method ?? 'GET';
      llamadas.push({ url, metodo, cuerpo: op?.body ? JSON.parse(String(op.body)) : null });
      return new Response(JSON.stringify(metodo === 'GET' ? DATOS : { ok: true }), {
        status: 200,
      });
    });
    render(<RachaConfiguracion idioma="es" />);
    const ej = await screen.findByTestId('racha-Z1-ejemplo');
    expect(ej.textContent).toMatch(/gana 8 centavos hoy/);
    expect(screen.getByTestId('racha-config-Z1').textContent).toMatch(/Regla de fábrica/);
    // La tarjeta de todas dice que la de fábrica va solo en Venezuela (no engaña con «Encendida»).
    expect(screen.getByTestId('racha---origen').textContent).toMatch(/solo en Venezuela/);
    // El descuento por viaje nunca pasa del 50 % de la comisión.
    fireEvent.change(screen.getByTestId('racha-Z1-canjePct'), { target: { value: '60' } });
    expect(ej.textContent).toMatch(/va de 0 a 50/);
    expect((screen.getByTestId('racha-Z1-guardar') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByTestId('racha-Z1-canjePct'), { target: { value: '40' } });
    fireEvent.change(screen.getByTestId('racha-Z1-multiplicadores'), {
      target: { value: '1=1, 7=3' },
    });
    expect(ej.textContent).toMatch(/gana 12 centavos hoy/);
    fireEvent.click(screen.getByTestId('racha-Z1-guardar'));
    await waitFor(() => expect(llamadas.some((l) => l.metodo === 'PUT')).toBe(true));
    expect(llamadas.find((l) => l.metodo === 'PUT')?.cuerpo).toMatchObject({
      zonaId: 'Z1',
      canjePct: 40,
      multiplicadores: [
        { desde: 1, milesimas: 1000 },
        { desde: 7, milesimas: 3000 },
      ],
    });
  });

  it('el aviso tiene que llegar antes de que pierda lo de hoy', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify(DATOS), { status: 200 }));
    render(<RachaConfiguracion idioma="en" />);
    fireEvent.change(await screen.findByTestId('racha-Z1-minutosAviso'), {
      target: { value: '30' },
    });
    expect(screen.getByTestId('racha-Z1-ejemplo').textContent).toMatch(/alert has to arrive/);
  });

  it('el Gerente de Zona ve el ranking de su equipo y el costo de su ciudad', async () => {
    vi.stubGlobal(
      'fetch',
      async () =>
        new Response(JSON.stringify({ activa: true, costo: DATOS.costo, ranking: DATOS.ranking }), {
          status: 200,
        }),
    );
    render(<RachaGerente idioma="es" />);
    expect((await screen.findByTestId('racha-ranking')).textContent).toMatch(/Ana Pérez/);
    expect(screen.getByTestId('racha-costo').textContent).toMatch(/Tu ciudad/);
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { REGLA_ESPERA_PUNTOS } from '@tumbite/compartido';
import { PromoEsperaPuntos } from './PromoEsperaPuntos';

/**
 * C-ESPERA-PUNTOS-PROMO en el panel (13 dic 2026, Richard por Gerencia): una tarjeta por país y por
 * ciudad con su interruptor, sus números y la frase de ejemplo en vivo; guardar manda la regla al
 * servidor y el historial muestra quién, cuándo, antes → después.
 */
const DATOS = {
  fabrica: REGLA_ESPERA_PUNTOS,
  reglas: [],
  ciudades: [{ id: 'Z1', nombre: 'Ciudad Uno', pais: 'VE' }],
  historial: [],
};

describe('C-ESPERA-PUNTOS-PROMO: la pantalla de la promoción', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('el ejemplo cambia en vivo: con la regla de fábrica, 15 minutos = 5 puntos = $0.10; con 50 puntos = 0,50 USD, $0.05', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify(DATOS), { status: 200 }));
    render(<PromoEsperaPuntos idioma="es" />);
    const ej = await screen.findByTestId('pep-VE--ejemplo');
    expect(ej.textContent).toMatch(/15 minutos gana 5 puntos = .*0[.,]10/);
    fireEvent.change(screen.getByTestId('pep-VE--usd'), { target: { value: '0.50' } });
    expect(ej.textContent).toMatch(/gana 5 puntos = .*0[.,]05/);
    // Apagada: la frase lo dice; fuera de rango: dice el porqué y no deja guardar.
    fireEvent.click(screen.getByTestId('pep-VE--activa'));
    expect(ej.textContent).toMatch(/Apagada/);
    fireEvent.change(screen.getByTestId('pep-VE--pu'), { target: { value: '0' } });
    expect(ej.textContent).toMatch(/va de 1 a 1000/);
    expect((screen.getByTestId('pep-VE--guardar') as HTMLButtonElement).disabled).toBe(true);
    // La ciudad tiene su propia tarjeta, que sigue la del país.
    expect(screen.getByTestId('promo-espera-VE:Z1').textContent).toMatch(/Regla de fábrica/);
  });

  it('guardar manda la regla y el historial muestra el antes → después', async () => {
    const llamadas: { metodo: string; cuerpo: unknown }[] = [];
    const despues = { ...REGLA_ESPERA_PUNTOS, centavosUnidad: 50 };
    vi.stubGlobal('fetch', async (_url: string, op?: RequestInit) => {
      const metodo = op?.method ?? 'GET';
      llamadas.push({ metodo, cuerpo: op?.body ? JSON.parse(String(op.body)) : null });
      if (metodo === 'PUT')
        return new Response(
          JSON.stringify({
            ...DATOS,
            reglas: [{ pais: 'VE', ciudad: 'Z1', regla: despues, cambiadoEn: '2026-12-13' }],
            historial: [
              {
                id: 'h1',
                pais: 'VE',
                ciudad: 'Z1',
                antes: null,
                despues,
                quien: 'Soporte',
                cuando: '2026-12-13 10:00:00',
              },
            ],
          }),
          { status: 200 },
        );
      return new Response(JSON.stringify(DATOS), { status: 200 });
    });
    render(<PromoEsperaPuntos idioma="es" />);
    fireEvent.change(await screen.findByTestId('pep-VE-Z1-usd'), { target: { value: '0.50' } });
    fireEvent.click(screen.getByTestId('pep-VE-Z1-guardar'));
    await waitFor(() => expect(screen.getByTestId('promo-espera-historial')).toBeTruthy());
    expect(llamadas.find((l) => l.metodo === 'PUT')?.cuerpo).toEqual({
      pais: 'VE',
      ciudad: 'Z1',
      regla: despues,
    });
    const h = screen.getByTestId('promo-espera-historial').textContent ?? '';
    expect(h).toMatch(/Soporte/);
    expect(h).toMatch(/Sin regla propia →/);
    expect(screen.getByTestId('promo-espera-VE:Z1').textContent).toMatch(
      /Regla propia de la ciudad/,
    );
    expect(screen.getByText(/Usar la regla del país/)).toBeTruthy();
  });
});

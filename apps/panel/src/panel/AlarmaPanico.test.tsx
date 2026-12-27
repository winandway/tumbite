import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AlarmaPanico, debeSonar, silencioAlDia } from './AlarmaPanico';

/**
 * C-PANICO-PANEL (24 nov 2026) — todos los países. Un pánico sin atender pone el panel del equipo en
 * rojo y hace sonar la sirena propia aunque la pestaña esté detrás; «Silenciar» calla hasta el
 * próximo pánico nuevo.
 */
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('C-PANICO-PANEL', () => {
  it('suena solo con un pánico abierto que no se silenció', () => {
    expect(debeSonar(null, null)).toBe(false);
    expect(debeSonar({ cantidad: 0, ultimo: null }, null)).toBe(false);
    expect(debeSonar({ cantidad: 1, ultimo: 't1' }, null)).toBe(true);
    expect(debeSonar({ cantidad: 1, ultimo: 't1' }, 't1')).toBe(false);
    expect(debeSonar({ cantidad: 2, ultimo: 't2' }, 't1')).toBe(true);
    // C-PANICO-PREGUNTA: silenciado, vuelve a sonar si el mismo caso sube a rojo («Llamar ya»).
    expect(debeSonar({ cantidad: 1, ultimo: 't1', enRojo: 1 }, 't1')).toBe(true);
    expect(debeSonar({ cantidad: 1, ultimo: 't1', enRojo: 1 }, 't1|1')).toBe(false);
  });

  it('C-EMERGENCIA-CONDUCTOR-SE-ATIENDE: la sirena sigue a `suenan`; pasada su media hora, solo la franja', async () => {
    expect(debeSonar({ cantidad: 1, ultimo: 't1', suenan: 0 }, null)).toBe(false);
    expect(debeSonar({ cantidad: 1, ultimo: 't1', suenan: 1 }, null)).toBe(true);
    vi.stubGlobal(
      'fetch',
      async () => new Response(JSON.stringify({ cantidad: 1, ultimo: 't1', suenan: 0 })),
    );
    render(<AlarmaPanico idioma="es" base="/equipo" />);
    expect(await screen.findByTestId('alarma-panico')).toHaveTextContent('tómalo o ciérralo');
    expect(screen.queryByRole('button', { name: 'Silenciar' })).toBeNull();
    cleanup();
  });

  it('atender uno no vuelve a encender la sirena, y el siguiente que suba a rojo sí suena', () => {
    // Dos en rojo, silenciados; alguien atiende uno.
    expect(debeSonar({ cantidad: 1, ultimo: 't1', enRojo: 1 }, 't2|2')).toBe(false);
    const queda = silencioAlDia({ cantidad: 1, ultimo: 't1', enRojo: 1 }, 't2|2');
    expect(queda).toBe('t2|1');
    expect(debeSonar({ cantidad: 2, ultimo: 't2', enRojo: 2 }, queda)).toBe(true);
    // Volvió a tocar el botón: el último toque es más nuevo que lo silenciado.
    expect(debeSonar({ cantidad: 1, ultimo: 't3', enRojo: 1 }, queda)).toBe(true);
  });

  it('franja roja con el enlace a atender, sirena en bucle y «Silenciar» la calla', async () => {
    vi.stubGlobal(
      'fetch',
      async () =>
        new Response(JSON.stringify({ cantidad: 1, ultimo: '2026-11-24 10:00:00' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    );
    const sonando: boolean[] = [];
    class AudioFalso {
      loop = false;
      play() {
        sonando.push(true);
        return Promise.resolve();
      }
      pause() {
        sonando.push(false);
      }
    }
    vi.stubGlobal('Audio', AudioFalso);
    render(<AlarmaPanico idioma="es" base="/equipo" />);
    const franja = await screen.findByTestId('alarma-panico');
    expect(franja).toHaveTextContent('PÁNICO sin atender');
    expect(screen.getByRole('link', { name: 'Ver y atender' })).toHaveAttribute(
      'href',
      '/equipo/rides',
    );
    await waitFor(() => expect(sonando).toContain(true));
    await userEvent.click(screen.getByRole('button', { name: 'Silenciar' }));
    expect(sonando.at(-1)).toBe(false);
    expect(screen.getByTestId('alarma-panico')).toHaveTextContent('El caso sigue abierto');
    // C-EMERGENCIA-CONDUCTOR-SE-ATIENDE: al ir a «Ver y atender» la página se carga de nuevo; antes la sirena
    // volvía a sonar por lo mismo que se acababa de silenciar.
    cleanup();
    sonando.length = 0;
    render(<AlarmaPanico idioma="es" base="/equipo" />);
    expect(await screen.findByTestId('alarma-panico')).toHaveTextContent('PÁNICO sin atender');
    expect(sonando).not.toContain(true);
    expect(screen.queryByRole('button', { name: 'Silenciar' })).toBeNull();
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { CONFIG_DINERO_INICIAL } from '@tumbite/compartido';
import userEvent from '@testing-library/user-event';
import { App } from '../App';

describe('calculadora pública (C-CALCULADORA)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 404 }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('abre en restaurantes con lo que le queda en cada app y cambia de pestaña', async () => {
    window.history.pushState(null, '', '/es/calculator');
    render(<App />);
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    const panel = within(screen.getByRole('main')).getByRole('tabpanel');
    // C-COMISION-10-13: de 10 000 dólares quedan 9 000 (10 %) y 8 700 (13 %); DoorDash Basic, 8 500.
    expect(panel).toHaveTextContent(/9[.,]000/);
    expect(panel).toHaveTextContent(/8[.,]700/);
    expect(panel).toHaveTextContent(/8[.,]500/);
    expect(panel).toHaveTextContent(/publicidad/);
    const pestanas = within(screen.getByRole('main')).getAllByRole('tab');
    // C-SIN-FRANQUICIAS: tres pestañas, sin la de franquicia.
    expect(pestanas).toHaveLength(3);
    expect(pestanas.map((x) => x.textContent).join(' ')).not.toMatch(/franquicia|franchise/i);
    await userEvent.click(pestanas[2]!);
    expect(pestanas[2]).toHaveAttribute('aria-selected', 'true');
    expect(window.location.hash).not.toBe('');
  });

  it('existe también en inglés', () => {
    window.history.pushState(null, '', '/calculator');
    render(<App />);
    expect(within(screen.getByRole('main')).getAllByRole('tab')).toHaveLength(3);
    const panel = within(screen.getByRole('main')).getByRole('tabpanel');
    expect(panel).toHaveTextContent(/first three months \(10%\).*9,000/);
    expect(panel).toHaveTextContent(/from month four \(13%\).*8,700/);
    expect(panel).toHaveTextContent(/advertising/);
  });

  // C-COMISION-10-13 (7 dic 2026): ya no hay planes; la comisión del comercio es la regla única
  // (10 % los tres primeros meses y 13 % después) aunque el servidor mande la tabla vieja de planes.
  it('usa el 10 % y el 13 % de la regla única, sin selector de planes', async () => {
    vi.stubGlobal('fetch', async (url: string) =>
      String(url).endsWith('/datos/config-dinero')
        ? new Response(
            JSON.stringify({
              config: {
                ...CONFIG_DINERO_INICIAL,
                comisionPb: { inicial: 500, crece: 1250, elite: 1500 },
              },
            }),
            { status: 200 },
          )
        : new Response('{}', { status: 404 }),
    );
    window.history.pushState(null, '', '/calculator');
    render(<App />);
    const panel = within(screen.getByRole('main')).getByRole('tabpanel');
    await waitFor(() => expect(panel).toHaveTextContent(/8,700/));
    expect(panel).not.toHaveTextContent(/9,500/);
    expect(panel).not.toHaveTextContent(/Starter|Growth|Elite|Inicial|Crece|Élite/);
    expect(within(panel).queryByRole('combobox')).toBeNull();
  });
});

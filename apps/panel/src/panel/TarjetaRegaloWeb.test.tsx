import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as api from './api';
import { TarjetaRegaloVista, TarjetaRegaloWeb } from './TarjetaRegaloWeb';

/**
 * C-TARJETA-VIRTUAL (1 dic 2026, Richard): la tarjeta regalo en la web de comercios, como una tarjeta
 * de crédito: el logo, «Tarjeta regalo», el monto grande, el nombre y para qué sirve (las comisiones,
 * nunca la comida ni los productos).
 */
describe('C-TARJETA-VIRTUAL · web de comercios', () => {
  it('dice el monto, el nombre y para qué sirve', () => {
    render(
      <TarjetaRegaloVista
        regalo={{
          monto: 500,
          moneda: 'USD',
          estado: 'listo',
          falta: [],
          nombre: 'Pizzería Central',
        }}
        quien="comercio"
        idioma="es"
      />,
    );
    const t = screen.getByTestId('tarjeta-regalo');
    expect(t.querySelector('.tregalo-tarjeta')).not.toBeNull();
    expect(screen.getByAltText('Divoox')).toBeTruthy();
    expect(screen.getByTestId('tarjeta-regalo-monto').textContent).toBe('5 USD');
    expect(t.textContent).toMatch(/Tarjeta regalo/);
    expect(t.textContent).toMatch(/Pizzería Central/);
    expect(screen.getByTestId('tarjeta-regalo-uso').textContent).toBe(
      'Cubre las comisiones de Divoox de tus próximas ventas.',
    );
  });

  it('sin regalo no se dibuja', () => {
    const { container } = render(<TarjetaRegaloVista regalo={null} quien="comercio" idioma="es" />);
    expect(container.innerHTML).toBe('');
  });
});

/**
 * C-REGALO-COMERCIO-TARJETA-UNA-VEZ (14 dic 2026, Richard por Gerencia, tras ver el inicio de Villa
 * Recarga): la tarjeta grande sale una vez, se puede cerrar y queda marcada; después el saldo de
 * regalo es solo una línea discreta. Nunca una tarjeta fija en el inicio.
 */
describe('C-REGALO-COMERCIO-TARJETA-UNA-VEZ · web de comercios', () => {
  const REGALO = { monto: 500, moneda: 'USD', estado: 'listo', falta: [], nombre: 'Villa' };
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('nueva: sale grande, se marca vista y se puede cerrar', async () => {
    const pedir = vi
      .spyOn(api, 'pedir')
      .mockImplementation(async (metodo: string) =>
        metodo === 'GET' ? { regalo: { ...REGALO, vista: false } } : { ok: true },
      );
    render(<TarjetaRegaloWeb quien="comercio" idioma="es" />);
    await screen.findByTestId('tarjeta-regalo');
    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith('POST', '/datos/cuentas/yo/regalo/vista', {}),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar la tarjeta regalo' }));
    expect(screen.queryByTestId('tarjeta-regalo')).toBeNull();
  });

  it('ya vista: el inicio no la pinta y no la vuelve a marcar', async () => {
    const pedir = vi
      .spyOn(api, 'pedir')
      .mockResolvedValue({ regalo: { ...REGALO, vista: true } } as never);
    const { container } = render(<TarjetaRegaloWeb quien="comercio" idioma="es" />);
    await waitFor(() => expect(pedir).toHaveBeenCalledTimes(1));
    expect(container.innerHTML).toBe('');
  });

  it('en el saldo: una línea discreta, en español y en inglés', async () => {
    vi.spyOn(api, 'pedir').mockResolvedValue({ regalo: { ...REGALO, vista: true } } as never);
    const { unmount } = render(<TarjetaRegaloWeb quien="comercio" idioma="es" modo="linea" />);
    expect((await screen.findByTestId('saldo-regalo-linea')).textContent).toBe(
      'Saldo de regalo: 5 USD, cubre tus comisiones',
    );
    expect(screen.queryByTestId('tarjeta-regalo')).toBeNull();
    unmount();
    render(<TarjetaRegaloWeb quien="comercio" idioma="en" modo="linea" />);
    expect((await screen.findByTestId('saldo-regalo-linea')).textContent).toBe(
      'Gift balance: 5 USD, covers your fees',
    );
  });
});

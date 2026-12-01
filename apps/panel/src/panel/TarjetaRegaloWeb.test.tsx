import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TarjetaRegaloVista } from './TarjetaRegaloWeb';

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

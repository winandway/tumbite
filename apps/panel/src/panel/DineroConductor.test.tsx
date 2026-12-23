import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DineroConductorLinea } from './DineroConductor';

/**
 * C-PROMO-PASADA-A-SALDO (12 dic 2026, Gerencia): la ficha del conductor (superadmin) y la tarjeta del
 * equipo (Gerente de Zona) dicen cuánto se le debe en efectivo y explican lo que pasó a su saldo.
 */
describe('C-PROMO-PASADA-A-SALDO · el dinero del conductor en los paneles', () => {
  it('con todo pasado al saldo: «Le debemos en efectivo» en cero y la explicación a la vista', () => {
    render(
      <DineroConductorLinea
        idioma="es"
        dinero={{ moneda: 'USD', debemosEfectivo: 0, conPromocion: 611, pasadoASaldo: 611 }}
      />,
    );
    const caja = screen.getByTestId('dinero-conductor');
    expect(screen.getByTestId('debemos-efectivo').textContent).toMatch(/0[.,]00/);
    expect(caja.textContent).toContain('Le debemos en efectivo');
    expect(caja.textContent).toContain('De tus ganancias al saldo para comisiones');
    expect(caja.textContent).not.toMatch(/promoción/i);
    expect(caja.textContent).toMatch(/6[.,]11/);
    expect(caja.textContent).toContain('no se le debe en efectivo');
    expect(caja.textContent).not.toMatch(/\bAjuste\b(?!»)/);
  });

  it('en inglés, y con dinero por cobrar, dice el monto que se le debe', () => {
    render(
      <DineroConductorLinea
        idioma="en"
        dinero={{ moneda: 'USD', debemosEfectivo: 153, conPromocion: 611, pasadoASaldo: 458 }}
      />,
    );
    expect(screen.getByTestId('debemos-efectivo').textContent).toMatch(/1[.,]53/);
    expect(screen.getByTestId('dinero-conductor').textContent).toContain('We owe them in cash');
    expect(screen.getByTestId('dinero-conductor').textContent).toContain(
      'From earnings to your balance for commissions',
    );
    expect(screen.getByTestId('dinero-conductor').textContent).not.toMatch(/promotion/i);
  });

  it('en la tarjeta del equipo, quien no tiene nada no lleva renglón', () => {
    const { container } = render(
      <DineroConductorLinea
        idioma="es"
        compacto
        dinero={{ moneda: 'USD', debemosEfectivo: 0, conPromocion: 0, pasadoASaldo: 0 }}
      />,
    );
    expect(container.textContent).toBe('');
  });
});

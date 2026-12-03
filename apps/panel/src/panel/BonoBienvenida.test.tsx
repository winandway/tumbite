import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BonoBienvenidaLinea } from './BonoBienvenida';

/**
 * C-BONO-VISIBLE (1 dic 2026): Richard aprobaba conductores sin ver si les llegaban los 5 USD. El bono
 * se ve en cada fila de Verificaciones y en la ficha única (la de aprobar y la del conductor).
 */
describe('C-BONO-VISIBLE en el panel', () => {
  it('entregado en verde con la fecha; pendiente en ámbar con el motivo', () => {
    const { unmount } = render(
      <BonoBienvenidaLinea
        bono={{
          estado: 'entregado',
          monto: 500,
          moneda: 'USD',
          fecha: '2026-12-01 15:55:00',
          manual: false,
        }}
        idioma="es"
      />,
    );
    const b = screen.getByTestId('bono-bienvenida');
    expect(b.textContent).toBe('Bono de bienvenida: 5 USD entregado el 1 dic 2026');
    expect(b.querySelector('.insignia')?.getAttribute('data-tono')).toBe('hecho');
    unmount();
    render(
      <BonoBienvenidaLinea
        bono={{ estado: 'pendiente', motivo: 'falta_listo', monto: 500, moneda: 'USD' }}
        idioma="en"
      />,
    );
    const p = screen.getByTestId('bono-bienvenida');
    expect(p.textContent).toMatch(/^Welcome bonus: 5 USD pending It arrives on its own/);
    expect(p.querySelector('.insignia')?.getAttribute('data-tono')).toBe('pendiente');
  });

  it('en la ficha de Verificaciones sale UNA vez: en la cabecera (la ficha única no la repite)', () => {
    const ficha = readFileSync(join(__dirname, 'SuperKycFicha.tsx'), 'utf8');
    expect(ficha).toMatch(/<SaldoCabecera\b/);
    expect(ficha).toMatch(/<FichaKycSimple[\s\S]{0,400}\bsinBono\b/);
  });

  it('va en la fila de Verificaciones y en la ficha única', () => {
    for (const a of ['SuperKyc.tsx', 'KycSimple.tsx'])
      expect(readFileSync(join(__dirname, a), 'utf8'), a).toContain('<BonoBienvenidaLinea');
  });

  it('C-BONO-UNA-VEZ: quien quedó sin bono por el tope del día está «pendiente», nunca «no le toca»', () => {
    render(
      <BonoBienvenidaLinea
        bono={{ estado: 'pendiente', motivo: 'tope_ciudad', monto: 500, moneda: 'USD' }}
        idioma="es"
      />,
    );
    const b = screen.getByTestId('bono-bienvenida');
    expect(b.textContent).toContain('Bono de bienvenida: 5 USD pendiente');
    expect(b.textContent).not.toMatch(/no le toca/);
    expect(b.querySelector('.insignia')?.getAttribute('data-tono')).toBe('pendiente');
  });
});

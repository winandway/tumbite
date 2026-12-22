import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { muestraRecarga } from './recargaVisible';

/**
 * C-PAGO-MOVIL-QUIEN-ATIENDE (22 dic 2026) — Venezuela. Sin ningún pago móvil a la vista, la tarjeta de
 * Driver no podía quedar callada: ahora muestra la pieza de la recarga, que dice el motivo
 * («Tu Gerente todavía no cargó su pago móvil…»). Fuera de un país con pago móvil, nada cambia.
 */
const fuente = readFileSync(new URL('./TuGerente.tsx', import.meta.url), 'utf8');

describe('C-PAGO-MOVIL-QUIEN-ATIENDE en Driver', () => {
  it('con pago móvil a la vista se muestra «Ya pagué»', () => {
    expect(muestraRecarga({ pais: 'VE', esUsted: false, pagoMovil: { banco: '0102' } }, true)).toBe(
      true,
    );
  });

  it('en Venezuela sin pago móvil también se muestra, para que el conductor vea el motivo', () => {
    expect(muestraRecarga({ pais: 'VE', esUsted: false, pagoMovil: null }, true)).toBe(true);
  });

  it('nunca al propio Gerente, sin conexión ni fuera de un país con pago móvil', () => {
    expect(muestraRecarga({ pais: 'VE', esUsted: true, pagoMovil: null }, true)).toBe(false);
    expect(muestraRecarga({ pais: 'VE', esUsted: false, pagoMovil: null }, false)).toBe(false);
    expect(muestraRecarga({ pais: 'US', esUsted: false, pagoMovil: null }, true)).toBe(false);
  });

  it('la tarjeta de Driver usa esa decisión', () => {
    expect(fuente).toContain('muestraRecarga(g, Boolean(api))');
  });
});

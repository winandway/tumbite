import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-TIENDA-SIN-ALERGIAS (9 dic 2026) — todos los países. Un mercado, una farmacia o una recargadora
 * de agua no cocina: el carrito de una tienda no pide alergias ni manda las de un borrador viejo.
 */
const CART = readFileSync(join(__dirname, 'app', 'cart.tsx'), 'utf8').replace(/\s+/g, ' ');

describe('C-TIENDA-SIN-ALERGIAS', () => {
  it('la casilla solo sale en la comida', () => {
    expect(CART).toContain('{carrito.esTienda ? null : ( <Campo etiqueta={t.alergias}');
  });
  it('un borrador viejo no manda alergias a una tienda', () => {
    expect(CART).toContain("carrito.esTienda ? { ...b.valores, alergias: '' } : b.valores");
  });
});

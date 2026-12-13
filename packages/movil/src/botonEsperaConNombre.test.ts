import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-ACCESIBILIDAD-WEB (13 dic 2026) — todos los países · las tres apps y la web. El botón compartido,
 * mientras trabaja, cambia su texto por un círculo de espera. Ese círculo salía sin nombre: un lector
 * de pantalla decía «barra de progreso» a secas, y la revisión automática del carrito lo marcaba como
 * infracción seria cuando la medición caía justo en esa espera. Ahora lleva el nombre del botón.
 */
describe('C-ACCESIBILIDAD-WEB · el botón que espera', () => {
  it('el círculo de espera del botón compartido lleva el nombre del botón', () => {
    const ui = readFileSync(join(__dirname, 'ui.tsx'), 'utf8');
    const circulos = ui.match(/<ActivityIndicator\b[^>]*>/g) ?? [];
    expect(circulos.length).toBeGreaterThan(0);
    for (const c of circulos) expect(c).toMatch(/accessibilityLabel=\{texto\}/);
  });
});

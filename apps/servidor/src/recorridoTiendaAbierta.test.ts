import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * C-RECORRIDO-TIENDA-ABIERTA (16 dic 2026) — todos los países. En el recorrido completo, el toque en la
 * tarjeta del restaurante se perdía si el inicio todavía estaba cargando, y la prueba esperaba el menú
 * hasta agotar sus 10 minutos: sacaba del verify a una rama que no tocaba nada de eso. Toda entrada a
 * la tienda pasa por una sola ayuda que comprueba que el menú abrió y, si no, toca otra vez.
 */
const spec = readFileSync(
  fileURLToPath(new URL('../../../e2e/recorrido/recorrido.spec.ts', import.meta.url).href),
  'utf8',
);

describe('C-RECORRIDO-TIENDA-ABIERTA', () => {
  it('EN ROJO: la tarjeta del restaurante se toca en un solo lugar, la ayuda entrarATienda', () => {
    const toques =
      spec.split(".getByRole('button', { name: restaurante, exact: true })").length - 1;
    expect(toques).toBe(1);
    expect(spec.split('await entrarATienda(').length - 1).toBeGreaterThanOrEqual(4);
  });

  it('la ayuda comprueba que el menú abrió y vuelve a tocar solo si sigue en el inicio', () => {
    const ayuda = spec.slice(spec.indexOf('const entrarATienda'), spec.indexOf('}).toPass(') + 60);
    expect(ayuda).toContain("if (!cli.url().includes('/restaurant/'))");
    expect(ayuda).toContain(
      'if (platoDeLaTienda) await expect(plato).toBeVisible({ timeout: 10_000 })',
    );
    // Un pago sin plato nuevo (pedirYPagar([])) no busca «Agregar undefined»: mira la dirección.
    expect(ayuda).toContain('else await expect(cli).toHaveURL(/\\/restaurant\\//');
    expect(ayuda).toContain('toPass({ timeout: 90_000');
  });
});

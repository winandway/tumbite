import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-VISUAL-DATOS-FIJOS (9 dic 2026) — todos los países. El candado visual y el recorrido compilan la
 * web con los datos FIJOS del repositorio. Con los de producción, abrir una ciudad (Maracay sumó su
 * enlace de precios a /docs) cambiaba las capturas y dejaba main sin publicar.
 */
describe('C-VISUAL-DATOS-FIJOS · la web de las pruebas no lee producción', () => {
  it('preparar.mjs compila el panel sin red (DIVOOX_ESTADO_SIN_RED)', () => {
    const guion = readFileSync(
      join(__dirname, '../../../../scripts/recorrido/preparar.mjs'),
      'utf8',
    );
    const linea = guion.split('\n').find((l) => l.includes("'npm run build -w @tumbite/panel'"));
    expect(linea, 'falta la compilación del panel').toBeDefined();
    expect(linea).toMatch(/DIVOOX_ESTADO_SIN_RED:\s*'1'/);
  });
});

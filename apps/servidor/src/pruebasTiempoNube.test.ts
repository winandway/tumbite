import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-PRUEBAS-TIEMPO-NUBE (9 dic 2026): las pruebas del servidor arman bases enteras en memoria. En la
 * Mac tardan uno o dos segundos, pero en una máquina lenta de la nube pasaron de los 5 s que trae vitest
 * por defecto y dejaron main en rojo sin publicar (codigoCanales en 772da32a96, whatsappFalta en la rama
 * fase-codigo-canales-tiempo). El bloque «servidor» lleva su propio límite, holgado. Todos los países.
 */
const RAIZ = join(__dirname, '..', '..', '..');

describe('las pruebas del servidor no se caen por una máquina lenta', () => {
  it('el bloque «servidor» de vitest.config.mts tiene testTimeout de al menos 20 s', () => {
    const config = readFileSync(join(RAIZ, 'vitest.config.mts'), 'utf8');
    const bloque = config.slice(
      config.indexOf("name: 'servidor'"),
      config.indexOf("name: 'tiempo-real'"),
    );
    const limite = /testTimeout:\s*([\d_]+)/.exec(bloque)?.[1];
    expect(limite, 'falta testTimeout en el bloque servidor').toBeDefined();
    expect(Number(limite!.replaceAll('_', ''))).toBeGreaterThanOrEqual(20_000);
  });
});

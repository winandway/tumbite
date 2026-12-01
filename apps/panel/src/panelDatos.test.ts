import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-PANEL-DATOS (30 nov 2026) — todos los países. Todo lo que el panel le pide al servidor va bajo
 * /datos. «Asignar al equipo de…» pedía /admin/… sin /datos: el sitio contestaba con su página, la
 * tarjeta de la ficha nunca aparecía en vivo y nadie se enteró. Este candado lee el código del panel y
 * se pone en ROJO si un pedido (pedir, crear o useCargar) apunta a otra dirección.
 */
const RAIZ = join(import.meta.dirname);

function archivos(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const ruta = join(dir, e.name);
    if (e.isDirectory()) return archivos(ruta);
    return /\.(ts|tsx)$/.test(e.name) && !/\.test\.(ts|tsx)$/.test(e.name) ? [ruta] : [];
  });
}

// El tipo genérico (pedir<{ a: B }>) se salta con un largo máximo: sin repeticiones anidadas.
const PEDIDO =
  // eslint-disable-next-line security/detect-unsafe-regex -- corre solo sobre el código propio del panel, en las pruebas, con un largo máximo
  /\b(?:pedir|crear|useCargar)(?:<[^(]{0,300}?>)?\(\s*(?:'(?:GET|POST|PUT|PATCH|DELETE)',\s*)?[`'](\/[^`'$]*)/g;

describe('C-PANEL-DATOS', () => {
  it('ningún pedido del panel apunta fuera de /datos', () => {
    const malos: string[] = [];
    for (const f of archivos(RAIZ)) {
      const texto = readFileSync(f, 'utf8');
      for (const m of texto.matchAll(PEDIDO)) {
        const ruta = m[1] ?? '';
        if (!ruta.startsWith('/datos/')) malos.push(`${f.slice(RAIZ.length)}: ${ruta}`);
      }
    }
    expect(malos).toEqual([]);
  });
});

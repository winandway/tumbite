import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-CSS-ENTERO (2 dic 2026): al unir ramas se perdió una llave de cierre en estilos.css y todo lo que
 * venía después quedó dentro de otro bloque: las tarjetas nuevas salían sin borde, sin avisar. Cada
 * hoja de estilos del panel cierra todas sus llaves y no tiene marcas de una unión a medias.
 */
const HOJAS = ['estilos.css', 'panel/kycSimple.css'];

describe('las hojas de estilo están enteras (C-CSS-ENTERO)', () => {
  for (const hoja of HOJAS)
    it(`${hoja}: cada llave abierta se cierra, nunca de más, y sin marcas de unión`, () => {
      const texto = readFileSync(join(__dirname, hoja), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      let nivel = 0;
      for (const c of texto) {
        if (c === '{') nivel++;
        if (c === '}') nivel--;
        expect(nivel).toBeGreaterThanOrEqual(0);
      }
      expect(nivel).toBe(0);
      expect(texto).not.toMatch(/^(<<<<<<<|=======|>>>>>>>)/m);
    });
});

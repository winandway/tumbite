import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-GRUPOS-POR-PUBLICO (14 dic 2026, orden de Richard) — todos los países · Divoox Merchant. Merchant
 * solo pide y muestra el grupo de RESTAURANTES Y COMERCIOS de su zona (`rol="restaurante"`); el servidor
 * nunca le da el de conductores ni el de clientes.
 */
describe('C-GRUPOS-POR-PUBLICO en Merchant', () => {
  it('la bienvenida y la fila del grupo van con el público de comercios', () => {
    const usos: string[] = [];
    const recorrer = (d: string) => {
      for (const n of readdirSync(d)) {
        const r = join(d, n);
        if (statSync(r).isDirectory()) recorrer(r);
        else if (/\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n))
          for (const m of readFileSync(r, 'utf8').matchAll(
            /<(BienvenidaGrupoZona|FilaGrupoZona)\b[^>]*>/g,
          ))
            usos.push(m[0]);
      }
    };
    recorrer(__dirname);
    expect(usos.sort()).toEqual([
      '<BienvenidaGrupoZona rol="restaurante" />',
      '<FilaGrupoZona rol="restaurante" />',
    ]);
  });
});

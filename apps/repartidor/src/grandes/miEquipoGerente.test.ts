import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-EQUIPO-GERENTE-DIRECTO (30 nov 2026, orden de Richard por Gerencia): en «Mi equipo» de Divoox
 * Driver (app y web) y en lo que le llega al conductor o al Gerente se dice «Gerente de Zona» y «tu
 * equipo», nunca «líder» ni «leader». Se mira el texto visible, no los nombres internos del código.
 */
const raiz = join(import.meta.dirname, '..', '..', '..', '..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');
/** Solo lo que va entre comillas (lo que se ve), sin comentarios. */
const visible = (s: string) =>
  [...s.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '').matchAll(/(['`])((?:\\.|(?!\1).)*)\1/g)]
    .map((m) => m[2] ?? '')
    // Las rutas de importación (./EquipoDelLider) son nombres internos, no texto.
    .filter((t) => !/^[.@]/.test(t))
    .join('\n');

describe('C-EQUIPO-GERENTE-DIRECTO · «Gerente de Zona», nunca «líder»', () => {
  for (const archivo of [
    'apps/repartidor/src/grandes/MiEquipo.tsx',
    'apps/repartidor/src/grandes/EquipoDelLider.tsx',
    'apps/repartidor/src/grandes/equipoLiderTextos.ts',
  ])
    it(`${archivo} no dice «líder» ni «leader» en su texto`, () => {
      expect(visible(leer(archivo))).not.toMatch(/l[ií]der|leader/i);
    });

  it('«Mi equipo» nombra al Gerente de Zona en español y en inglés', () => {
    const s = leer('apps/repartidor/src/grandes/MiEquipo.tsx');
    expect(s).toContain('Gerente de Zona: ${n}');
    expect(s).toContain('Zone Manager: ${n}');
  });

  it('el error del código de cliente y la respuesta de Camila hablan del Gerente de Zona', () => {
    for (const r of [
      'apps/servidor/src/programaReferidos.ts',
      'apps/servidor/src/mensajesEnRegalos.ts',
      'apps/servidor/src/camila/herramientas.ts',
    ]) {
      const t = visible(leer(r));
      expect(t, r).not.toMatch(/tu líder o a otro|team leader|ser líder de equipo/);
    }
  });
});

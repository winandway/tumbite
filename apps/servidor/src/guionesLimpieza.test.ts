import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * C-GUIONES-LIMPIEZA-DICE (26 dic 2026) — todos los países. Una limpieza final fallida quedaba como un
 * texto más dentro de un resultado con «ok: true» y el paso salía en verde: el guion del regalo la
 * tenía rota en cada corrida (quería borrar el libro, que es inmutable) y nadie lo vio.
 */
const carpeta = fileURLToPath(new URL('../../../scripts/staging', import.meta.url).href);
const guiones = readdirSync(carpeta)
  .filter((f) => f.startsWith('probar-') && f.endsWith('.mjs'))
  .map((f) => ({ f, t: readFileSync(`${carpeta}/${f}`, 'utf8') }));

describe('C-GUIONES-LIMPIEZA-DICE', () => {
  it('la limpieza fallida nunca se anota entre los casos buenos', () => {
    expect(guiones.length).toBeGreaterThanOrEqual(12);
    for (const { f, t } of guiones) expect(t, f).not.toMatch(/: '(LA LIMPIEZA FALLÓ|NO SE PU)/);
  });

  it('quien avisa de una limpieza fallida sale en rojo y no dice «ok: true»', () => {
    const avisan = guiones.filter(({ t }) => t.includes('LA LIMPIEZA FALLÓ'));
    expect(avisan.length).toBeGreaterThanOrEqual(9);
    for (const { f, t } of avisan) {
      expect(t, f).toContain('process.exitCode = 1');
      expect(t, f).not.toMatch(/\{ ok: true,/);
    }
  });

  it('ningún guion intenta borrar el libro: es inmutable', () => {
    for (const { f, t } of guiones) expect(t, f).not.toMatch(/DELETE FROM libro\b/);
  });
});

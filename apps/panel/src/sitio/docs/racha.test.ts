import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOCS } from './guias';
import { GUIAS_RACHA } from './racha';

/**
 * C-RACHA-DIVOOX y C-BARRA-RANGOS (14 dic 2026) — las guías públicas para conductores de la Racha
 * Divoox y de los Premios de rango: completas en los dos idiomas, con capturas reales de su idioma, sin
 * nada interno ni ciudades, y publicadas en la sección de conductores. La racha nunca dice «puntos».
 */
const PUBLICO = join(__dirname, '..', '..', '..', 'public');

describe('C-RACHA-DIVOOX: las guías públicas de la racha y los rangos', () => {
  it('están completas en español e inglés, con capturas reales y sin nada prohibido', () => {
    for (const quien of ['racha', 'rangos'] as const) {
      const es = GUIAS_RACHA.es[quien];
      const en = GUIAS_RACHA.en[quien];
      expect(en.id).toBe(es.id);
      expect(en.pasos.length).toBe(es.pasos.length);
      for (const [idioma, g] of [
        ['es', es],
        ['en', en],
      ] as const) {
        expect(g.capturas?.length).toBeGreaterThan(0);
        for (const c of g.capturas ?? []) {
          expect(c.src).toContain(`-${idioma}.webp`);
          expect(existsSync(join(PUBLICO, c.src)), c.src).toBe(true);
        }
        for (const q of g.preguntas ?? []) expect(q).toMatch(/\?$/);
        const texto = JSON.stringify(g).toLowerCase();
        for (const p of [
          'pronto',
          'coming soon',
          'tumbite',
          '/datos',
          'superadmin',
          'el vigía',
          'novi',
          'asistente virtual',
        ])
          expect(texto, `${idioma}/${quien}: ${p}`).not.toContain(p);
      }
    }
  });

  it('la racha habla de centavos de descuento en la comisión, nunca de puntos ni de efectivo a cobrar', () => {
    const es = JSON.stringify(GUIAS_RACHA.es.racha.explicacion).toLowerCase();
    const en = JSON.stringify(GUIAS_RACHA.en.racha.explicacion).toLowerCase();
    expect(es).not.toMatch(/\bpuntos?\b/);
    expect(en).not.toMatch(/\bpoints?\b/);
    expect(es).toContain('no es efectivo, no se retira');
    expect(en).toContain('it isn’t cash, it can’t be withdrawn');
    expect(es).toContain('hasta el 50 % de la comisión');
    expect(en).toContain('up to 50% of the divoox fee');
  });

  it('están en la sección de conductores de Docs, en los dos idiomas', () => {
    for (const idioma of ['es', 'en'] as const) {
      const ids = DOCS[idioma].flatMap((s) => s.guias).map((g) => g.id);
      expect(ids).toContain('divoox-streak');
      expect(ids).toContain('rank-rewards');
    }
  });
});

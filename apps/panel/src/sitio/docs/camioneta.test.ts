import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOCS } from './guias';
import { CAMIONETA_PUBLICADA, CAPTURAS_CAMIONETA, GUIAS_CAMIONETA } from './camioneta';

/**
 * C-CAMIONETA (6 dic 2026) — todos los países. Las guías del pasajero y del conductor están completas
 * en los dos idiomas, cada captura en su idioma, sin nada interno, y se publican en Docs exactamente
 * cuando sus capturas reales existen (ninguna guía sin capturas).
 */
const PUBLICO = join(__dirname, '..', '..', '..', 'public');

describe('C-CAMIONETA: las guías públicas', () => {
  for (const quien of ['pasajero', 'conductor'] as const)
    it(`la del ${quien} está completa en español e inglés`, () => {
      const es = GUIAS_CAMIONETA.es[quien];
      const en = GUIAS_CAMIONETA.en[quien];
      expect(en.id).toBe(es.id);
      expect(en.pasos.length).toBe(es.pasos.length);
      expect(en.explicacion?.length).toBe(es.explicacion?.length);
      expect(es.capturas?.length).toBe(CAPTURAS_CAMIONETA[quien].length);
      expect(en.capturas?.length).toBe(CAPTURAS_CAMIONETA[quien].length);
      for (const [idioma, g] of [
        ['es', es],
        ['en', en],
      ] as const) {
        for (const q of g.preguntas ?? []) expect(q).toMatch(/\?$/);
        for (const c of g.capturas ?? []) expect(c.src).toContain(`-${idioma}.webp`);
        const texto = JSON.stringify(g).toLowerCase();
        for (const p of [
          'pronto',
          'coming soon',
          'tumbite',
          '/datos',
          'superadmin',
          'xl',
          'el vigía',
          'bolívar',
        ])
          expect(texto).not.toContain(p);
      }
      // En inglés, el viaje grande se llama SUV; en español, Camioneta.
      expect(JSON.stringify(en)).toContain('SUV');
      expect(JSON.stringify(es)).toContain('Camioneta');
    });

  it('se publican en Docs si y solo si sus capturas existen', () => {
    const existen = (['es', 'en'] as const).every((i) =>
      [GUIAS_CAMIONETA[i].pasajero, GUIAS_CAMIONETA[i].conductor].every((g) =>
        (g.capturas ?? []).every((c) => existsSync(join(PUBLICO, c.src))),
      ),
    );
    expect(CAMIONETA_PUBLICADA, 'cambia CAMIONETA_PUBLICADA al tomar las capturas').toBe(existen);
    for (const idioma of ['es', 'en'] as const) {
      const ids = DOCS[idioma].flatMap((s) => s.guias.map((g) => g.id));
      expect(ids.includes('ride-suv')).toBe(CAMIONETA_PUBLICADA);
      expect(ids.includes('drive-suv-van-truck')).toBe(CAMIONETA_PUBLICADA);
    }
  });
});

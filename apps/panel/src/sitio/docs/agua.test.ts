import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOCS } from './guias';
import { AGUA_PUBLICADA, CAPTURAS_AGUA, GUIAS_AGUA } from './agua';

/**
 * C-AGUA-RECARGA (9 dic 2026) — todos los países. Las guías del agua en botellón (cliente, comercio y
 * Driver) están en los dos idiomas con las mismas ids, cada captura en su idioma y sin nada interno.
 * C-CAPTURAS-POR-IDIOMA: en inglés, ejemplos de Estados Unidos (galones, sin pago móvil ni bolívares).
 * Se publican en Docs exactamente cuando sus capturas reales existen.
 */
const PUBLICO = join(__dirname, '..', '..', '..', 'public');
const QUIENES = ['cliente', 'comercio', 'driver'] as const;

describe('C-AGUA-RECARGA: las guías públicas', () => {
  for (const quien of QUIENES)
    it(`la del ${quien} está completa en español e inglés`, () => {
      const es = GUIAS_AGUA.es[quien];
      const en = GUIAS_AGUA.en[quien];
      expect(en.id).toBe(es.id);
      for (const [idioma, g] of [
        ['es', es],
        ['en', en],
      ] as const) {
        expect(g.capturas?.map((c) => c.src)).toEqual(
          CAPTURAS_AGUA[idioma][quien].map((n) => `/docs/recorrido-agua-${n}-${idioma}.webp`),
        );
        expect(g.pasos.length).toBeGreaterThanOrEqual(3);
        for (const q of g.preguntas ?? []) expect(q).toMatch(/\?$/);
        const texto = JSON.stringify(g).toLowerCase();
        for (const p of ['pronto', 'coming soon', 'tumbite', '/datos', 'superadmin', 'el vigía'])
          expect(texto).not.toContain(p);
      }
      // En inglés, nada de Venezuela: galones, sin pago móvil ni bolívares.
      const ingles = JSON.stringify(en).toLowerCase();
      for (const p of ['pago móvil', 'bolívar', 'bs.', 'litros', 'liters'])
        expect(ingles).not.toContain(p);
    });

  it('se publican en Docs si y solo si sus capturas existen', () => {
    const existen = (['es', 'en'] as const).every((i) =>
      QUIENES.every((q) =>
        (GUIAS_AGUA[i][q].capturas ?? []).every((c) => existsSync(join(PUBLICO, c.src))),
      ),
    );
    expect(AGUA_PUBLICADA, 'cambia AGUA_PUBLICADA al tomar las capturas').toBe(existen);
    for (const idioma of ['es', 'en'] as const) {
      const ids = DOCS[idioma].flatMap((s) => s.guias.map((g) => g.id));
      for (const id of ['water-jug-refill', 'sell-bottled-water', 'driver-water-refill'])
        expect(ids.includes(id)).toBe(AGUA_PUBLICADA);
    }
  });
});

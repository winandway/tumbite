import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CAPTURAS_EN_ALMACEN } from './capturasAlmacenPruebas';
import { DOCS } from './guias';
import { GUIA_RANGO_FUNDADOR } from './rangoFundador';

/**
 * C-RANGO-FUNDADOR (14 dic 2026) — todos los países. La guía pública del rango de «Conductor
 * fundador» está completa en los dos idiomas, con sus capturas reales, sin topes ni nada interno, y
 * publicada en «Para conductores».
 */
const PUBLICO = join(__dirname, '..', '..', '..', 'public');

describe('C-RANGO-FUNDADOR: la guía pública del Conductor fundador', () => {
  it('está completa en español e inglés, con capturas reales y sin nada interno', () => {
    const { es, en } = GUIA_RANGO_FUNDADOR;
    expect(en.id).toBe(es.id);
    expect(en.pasos.length).toBe(es.pasos.length);
    expect(en.explicacion?.length).toBe(es.explicacion?.length);
    for (const [idioma, g] of [
      ['es', es],
      ['en', en],
    ] as const) {
      expect(g.capturas?.length).toBeGreaterThanOrEqual(2);
      for (const c of g.capturas ?? []) {
        expect(c.src).toContain(`-${idioma}.webp`);
        // C-CAPTURAS-ALMACEN: viven en el almacén, fuera del paquete del sitio.
        expect(CAPTURAS_EN_ALMACEN.has(c.src) || existsSync(join(PUBLICO, c.src)), c.src).toBe(
          true,
        );
      }
      for (const q of g.preguntas ?? []) expect(q).toMatch(/\?$/);
      const texto = JSON.stringify(g).toLowerCase();
      for (const p of [
        'pronto',
        'coming soon',
        'tumbite',
        '/datos',
        'superadmin',
        'tope',
        ' cap ',
        '500',
        '300',
      ])
        expect(texto, `${idioma}: ${p}`).not.toContain(p);
    }
    // C-DOCS-SIN-DATOS-REALES: los ejemplos públicos van en una ciudad de ejemplo, sin lugar real.
    for (const g of [es, en])
      expect(JSON.stringify(g)).not.toMatch(/Valencia|El Vigía|Maracay|Caracas|Novi|Detroit|Miami/);
  });

  it('está publicada en las guías de conductores de los dos idiomas', () => {
    for (const idioma of ['es', 'en'] as const) {
      const ids = DOCS[idioma].flatMap((s) => s.guias.map((g) => g.id));
      expect(ids, idioma).toContain('founding-driver-rank');
    }
  });
});

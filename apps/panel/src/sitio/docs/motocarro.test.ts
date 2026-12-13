import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOCS } from './guias';
import { CAPTURAS_MOTOCARRO, GUIAS_MOTOCARRO, MOTOCARRO_PUBLICADA } from './motocarro';

/**
 * C-MOTOCARRO (13 dic 2026) — Venezuela. Las dos guías (pedir un Motocarro y registrarlo en Driver)
 * están completas en los dos idiomas, cada captura en su idioma, sin nada interno, y se publican en
 * Docs exactamente cuando sus capturas reales existen (ninguna guía sin capturas).
 */
const PUBLICO = join(__dirname, '..', '..', '..', 'public');
const PARTES = ['cliente', 'conductor'] as const;

describe('C-MOTOCARRO: las guías públicas', () => {
  it('están completas en español e inglés, con sus capturas en su idioma', () => {
    for (const parte of PARTES) {
      const es = GUIAS_MOTOCARRO.es[parte];
      const en = GUIAS_MOTOCARRO.en[parte];
      expect(en.id).toBe(es.id);
      expect(en.pasos.length).toBe(es.pasos.length);
      for (const [idioma, g] of [
        ['es', es],
        ['en', en],
      ] as const) {
        expect(g.capturas?.length).toBeGreaterThanOrEqual(1);
        for (const q of g.preguntas ?? []) expect(q).toMatch(/\?$/);
        for (const c of g.capturas ?? []) expect(c.src).toContain(`-${idioma}.webp`);
        const texto = JSON.stringify(g).toLowerCase();
        for (const p of [
          'pronto',
          'coming soon',
          'tumbite',
          '/datos',
          'superadmin',
          'el vigía',
          'bolívar',
          'asistente virtual',
          'motorrat',
        ])
          expect(texto).not.toContain(p);
      }
      expect(JSON.stringify(es)).toContain('Motocarro');
      expect(JSON.stringify(en)).toContain('Covered trike');
    }
  });

  it('se publican en Docs si y solo si sus capturas existen', () => {
    const existen = (['es', 'en'] as const).every((i) =>
      PARTES.every((p) =>
        (GUIAS_MOTOCARRO[i][p].capturas ?? []).every((c) => existsSync(join(PUBLICO, c.src))),
      ),
    );
    expect(CAPTURAS_MOTOCARRO.length).toBeGreaterThan(0);
    expect(MOTOCARRO_PUBLICADA, 'cambia MOTOCARRO_PUBLICADA al tomar las capturas').toBe(existen);
    for (const idioma of ['es', 'en'] as const) {
      const ids = DOCS[idioma].flatMap((s) => s.guias.map((g) => g.id));
      expect(ids.includes('order-covered-trike')).toBe(MOTOCARRO_PUBLICADA);
      expect(ids.includes('drive-covered-trike')).toBe(MOTOCARRO_PUBLICADA);
    }
  });
});

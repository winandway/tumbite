import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOCS } from './guias';
import { CAPTURAS_MOTOCARGA, GUIAS_MOTOCARGA, MOTOCARGA_PUBLICADA } from './motocarga';

/**
 * C-MOTOCARGA (13 dic 2026) — Venezuela. Las dos guías (pedir una Motocarga y registrarla en Driver)
 * están completas en los dos idiomas, cada captura en su idioma, sin nada interno, y se publican en
 * Docs exactamente cuando sus capturas reales existen (ninguna guía sin capturas).
 */
const PUBLICO = join(__dirname, '..', '..', '..', 'public');
const PARTES = ['cliente', 'conductor'] as const;

describe('C-MOTOCARGA: las guías públicas', () => {
  it('están completas en español e inglés, con sus capturas en su idioma', () => {
    for (const parte of PARTES) {
      const es = GUIAS_MOTOCARGA.es[parte];
      const en = GUIAS_MOTOCARGA.en[parte];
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
          'motocargo',
        ])
          expect(texto).not.toContain(p);
      }
      expect(JSON.stringify(es)).toContain('Motocarga');
      expect(JSON.stringify(en)).toContain('Cargo trike');
    }
  });

  it('se publican en Docs si y solo si sus capturas existen', () => {
    const existen = (['es', 'en'] as const).every((i) =>
      PARTES.every((p) =>
        (GUIAS_MOTOCARGA[i][p].capturas ?? []).every((c) => existsSync(join(PUBLICO, c.src))),
      ),
    );
    expect(CAPTURAS_MOTOCARGA.length).toBeGreaterThan(0);
    expect(MOTOCARGA_PUBLICADA, 'cambia MOTOCARGA_PUBLICADA al tomar las capturas').toBe(existen);
    for (const idioma of ['es', 'en'] as const) {
      const ids = DOCS[idioma].flatMap((s) => s.guias.map((g) => g.id));
      expect(ids.includes('order-cargo-trike')).toBe(MOTOCARGA_PUBLICADA);
      expect(ids.includes('drive-cargo-trike')).toBe(MOTOCARGA_PUBLICADA);
    }
  });
});

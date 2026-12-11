import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOCS } from './guias';
import { CAPTURAS_MOTORRATON, GUIA_MOTORRATON, MOTORRATON_PUBLICADA } from './motorraton';

/**
 * C-MOTORRATON (9 dic 2026) — Venezuela. La guía del conductor está completa en los dos idiomas, cada
 * captura en su idioma, sin nada interno, y se publica en Docs exactamente cuando sus capturas reales
 * existen (ninguna guía sin capturas).
 */
const PUBLICO = join(__dirname, '..', '..', '..', 'public');

describe('C-MOTORRATON: la guía pública', () => {
  it('está completa en español e inglés, con sus capturas en su idioma', () => {
    const es = GUIA_MOTORRATON.es;
    const en = GUIA_MOTORRATON.en;
    expect(en.id).toBe(es.id);
    expect(en.pasos.length).toBe(es.pasos.length);
    expect(en.explicacion?.length).toBe(es.explicacion?.length);
    for (const [idioma, g] of [
      ['es', es],
      ['en', en],
    ] as const) {
      expect(g.capturas?.length).toBe(CAPTURAS_MOTORRATON.length);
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
      ])
        expect(texto).not.toContain(p);
    }
    expect(JSON.stringify(es)).toContain('Motorratón');
    expect(JSON.stringify(en)).toContain('Scooter / small motorcycle');
    // El modelo se escribe a mano: la guía lo dice en los dos idiomas.
    expect(JSON.stringify(es)).toContain('No hay una lista cerrada');
    expect(JSON.stringify(en)).toContain('There is no closed list');
  });

  it('se publica en Docs si y solo si sus capturas existen', () => {
    const existen = (['es', 'en'] as const).every((i) =>
      (GUIA_MOTORRATON[i].capturas ?? []).every((c) => existsSync(join(PUBLICO, c.src))),
    );
    expect(MOTORRATON_PUBLICADA, 'cambia MOTORRATON_PUBLICADA al tomar las capturas').toBe(existen);
    for (const idioma of ['es', 'en'] as const) {
      const ids = DOCS[idioma].flatMap((s) => s.guias.map((g) => g.id));
      expect(ids.includes('drive-small-motorcycle')).toBe(MOTORRATON_PUBLICADA);
    }
  });
});

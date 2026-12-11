import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOCS } from './guias';
import {
  PIN_MATA_MAPA_PUBLICADA,
  CAPTURAS_PIN_MATA_MAPA,
  GUIAS_PIN_MATA_MAPA,
} from './pinMataMapa';

/**
 * C-PIN-MATA-MAPA (8 dic 2026) — todos los países. Las guías del pasajero y del conductor están
 * completas en los dos idiomas, sin nada interno, y se publican en Docs exactamente cuando sus
 * capturas existen (ninguna guía sin capturas).
 */
const PUBLICO = join(__dirname, '..', '..', '..', 'public');

describe('C-CAMBIAR-DESTINO: las guías públicas', () => {
  for (const quien of ['pasajero', 'conductor'] as const)
    it(`la del ${quien} está completa en español e inglés`, () => {
      const es = GUIAS_PIN_MATA_MAPA.es[quien];
      const en = GUIAS_PIN_MATA_MAPA.en[quien];
      expect(en.id).toBe(es.id);
      expect(en.pasos.length).toBe(es.pasos.length);
      expect(en.explicacion?.length).toBe(es.explicacion?.length);
      expect(es.capturas?.length).toBe(CAPTURAS_PIN_MATA_MAPA[quien].length);
      expect(en.capturas?.length).toBe(CAPTURAS_PIN_MATA_MAPA[quien].length);
      for (const [idioma, g] of [
        ['es', es],
        ['en', en],
      ] as const) {
        for (const q of g.preguntas ?? []) expect(q).toMatch(/\?$/);
        for (const c of g.capturas ?? []) expect(c.src).toContain(`-${idioma}.webp`);
        const texto = JSON.stringify(g).toLowerCase();
        for (const p of ['pronto', 'coming soon', 'tumbite', '/datos', 'superadmin', 'stripe'])
          expect(texto).not.toContain(p);
      }
    });

  it('se publican en Docs si y solo si sus capturas existen', () => {
    const existen = (['es', 'en'] as const).every((i) =>
      [GUIAS_PIN_MATA_MAPA[i].pasajero, GUIAS_PIN_MATA_MAPA[i].conductor].every((g) =>
        (g.capturas ?? []).every((c) => existsSync(join(PUBLICO, c.src))),
      ),
    );
    expect(PIN_MATA_MAPA_PUBLICADA, 'cambia PIN_MATA_MAPA_PUBLICADA al tomar las capturas').toBe(
      existen,
    );
    for (const idioma of ['es', 'en'] as const) {
      const seccion = (id: string) => DOCS[idioma].find((s) => s.id === id)?.guias ?? [];
      expect(seccion('ordering').some((g) => g.id === 'ride-pin-at-the-entrance')).toBe(
        PIN_MATA_MAPA_PUBLICADA,
      );
      expect(seccion('drivers').some((g) => g.id === 'drive-start-with-pin')).toBe(
        PIN_MATA_MAPA_PUBLICADA,
      );
    }
  });
});

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOCS } from './guias';
import {
  ANUNCIO_FLOTA_PUBLICADA,
  CAPTURAS_ANUNCIO_FLOTA,
  GUIA_ANUNCIO_FLOTA,
} from './anuncioFlota';

/**
 * C-ANUNCIO-FLOTA-PESADA (9 dic 2026) — todos los países. La guía del conductor está completa en los dos
 * idiomas, cada captura en su idioma, sin nada interno ni «pronto», y entra en Docs exactamente cuando
 * sus capturas reales existen (ninguna guía sin capturas).
 */
const PUBLICO = join(__dirname, '..', '..', '..', 'public');

describe('C-ANUNCIO-FLOTA-PESADA: la guía pública', () => {
  it('está completa en español e inglés', () => {
    const { es, en } = GUIA_ANUNCIO_FLOTA;
    expect(en.id).toBe(es.id);
    expect(en.pasos.length).toBe(es.pasos.length);
    expect(en.explicacion?.length).toBe(es.explicacion?.length);
    for (const [idioma, g] of [
      ['es', es],
      ['en', en],
    ] as const) {
      expect(g.capturas?.map((c) => c.src)).toEqual(
        CAPTURAS_ANUNCIO_FLOTA.map((n) => `/docs/recorrido-${n}-${idioma}.webp`),
      );
      for (const q of g.preguntas ?? []) expect(q).toMatch(/\?$/);
      const texto = JSON.stringify(g).toLowerCase();
      for (const p of [
        'pronto',
        'próximamente',
        'beta',
        'soon',
        'tumbite',
        '/datos',
        'superadmin',
        'el vigía',
        'miami',
        'bolívar',
      ])
        expect(texto).not.toContain(p);
    }
    // Sin fecha de arranque (Richard, 9 dic).
    expect(JSON.stringify(GUIA_ANUNCIO_FLOTA)).not.toMatch(/15 de enero|January 15/);
  });

  it('C-ANUNCIOS-CON-TOPE (Richard, 16 dic 2026): el aviso del camión se apagó y su guía ya no está en Docs', () => {
    expect(ANUNCIO_FLOTA_PUBLICADA).toBe(false);
    for (const idioma of ['es', 'en'] as const) {
      const ids = DOCS[idioma].flatMap((s) => s.guias.map((g) => g.id));
      expect(ids).not.toContain('drive-register-truck');
    }
  });

  it('sus capturas reales siguen guardadas por si vuelve (ninguna guía sin capturas)', () => {
    for (const i of ['es', 'en'] as const)
      for (const c of GUIA_ANUNCIO_FLOTA[i].capturas ?? [])
        expect(existsSync(join(PUBLICO, c.src)), c.src).toBe(true);
  });
});

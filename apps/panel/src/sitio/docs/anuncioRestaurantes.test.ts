import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOCS } from './guias';
import {
  ANUNCIO_RESTAURANTES_PUBLICADA,
  CAPTURAS_ANUNCIO_RESTAURANTES,
  GUIA_ANUNCIO_RESTAURANTES,
} from './anuncioRestaurantes';

/**
 * C-ANUNCIO-RESTAURANTES (14 dic 2026) — todos los países. La guía del comercio está completa en los dos
 * idiomas, cada captura en su idioma, sin nada interno ni «pronto», y entra en Docs exactamente cuando
 * sus capturas reales existen (ninguna guía sin capturas).
 */
const PUBLICO = join(__dirname, '..', '..', '..', 'public');

describe('C-ANUNCIO-RESTAURANTES: la guía pública', () => {
  it('está completa en español e inglés', () => {
    const { es, en } = GUIA_ANUNCIO_RESTAURANTES;
    expect(en.id).toBe(es.id);
    expect(en.pasos.length).toBe(es.pasos.length);
    expect(en.explicacion?.length).toBe(es.explicacion?.length);
    for (const [idioma, g] of [
      ['es', es],
      ['en', en],
    ] as const) {
      expect(g.capturas?.map((c) => c.src)).toEqual(
        CAPTURAS_ANUNCIO_RESTAURANTES.map((n) => `/docs/recorrido-${n}-${idioma}.webp`),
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
    // El texto que ordenó Richard y el botón, en los dos idiomas.
    expect(JSON.stringify(es)).toContain('¿Tienes un restaurante o un negocio de comida?');
    expect(JSON.stringify(es)).toContain('Registrar mi restaurante');
    expect(JSON.stringify(en)).toContain('Do you have a restaurant or a food business?');
    expect(JSON.stringify(en)).toContain('Register my restaurant');
  });

  it('se publica en Docs si y solo si sus capturas existen', () => {
    const existen = (['es', 'en'] as const).every((i) =>
      (GUIA_ANUNCIO_RESTAURANTES[i].capturas ?? []).every((c) => existsSync(join(PUBLICO, c.src))),
    );
    expect(
      ANUNCIO_RESTAURANTES_PUBLICADA,
      'cambia ANUNCIO_RESTAURANTES_PUBLICADA al tomar las capturas',
    ).toBe(existen);
    for (const idioma of ['es', 'en'] as const) {
      const ids = DOCS[idioma].flatMap((s) => s.guias.map((g) => g.id));
      expect(ids.includes('restaurant-signup-notice')).toBe(ANUNCIO_RESTAURANTES_PUBLICADA);
    }
  });
});

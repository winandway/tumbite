import { describe, expect, it } from 'vitest';
import { REDES_SOCIALES, VIDEOS_PUBLICADOS } from '@tumbite/compartido';
import { DOCS_PUBLICOS } from './docsPublicos';

/**
 * C-CATALOGO-VIDEOS (30 nov 2026): el catálogo único de videos publicados está sano. Cada video tiene
 * su YouTube (Short de 11 letras), sus otras redes en sus dominios oficiales, una guía de Docs que
 * existe en su idioma y un id que no se repite. Si alguien agrega un video con un enlace mal pegado
 * o una guía que no existe, esto se pone en rojo.
 */
describe('C-CATALOGO-VIDEOS: el catálogo de videos publicados', () => {
  it('cada video tiene enlaces válidos de las redes oficiales y una guía que existe', () => {
    expect(VIDEOS_PUBLICADOS.length).toBeGreaterThanOrEqual(5);
    const ids = new Set<string>();
    for (const v of VIDEOS_PUBLICADOS) {
      expect(ids.has(v.id), v.id).toBe(false);
      ids.add(v.id);
      expect(v.fecha, v.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(v.para.length, v.id).toBeGreaterThan(0);
      expect(v.enlaces.youtube, v.id).toMatch(
        /^https:\/\/www\.youtube\.com\/shorts\/[A-Za-z0-9_-]{11}$/,
      );
      if (v.enlaces.facebook)
        expect(v.enlaces.facebook).toMatch(/^https:\/\/www\.facebook\.com\/reel\/\d+$/);
      if (v.enlaces.instagram)
        expect(v.enlaces.instagram).toMatch(
          /^https:\/\/www\.instagram\.com\/reel\/[A-Za-z0-9_-]+\/$/,
        );
      if (v.enlaces.tiktok)
        expect(v.enlaces.tiktok).toMatch(/^https:\/\/www\.tiktok\.com\/@divooxapp\/video\/\d+$/);
      if (v.guia)
        expect(
          DOCS_PUBLICOS.some((g) => g.idioma === 'es' && g.ruta === v.guia) &&
            DOCS_PUBLICOS.some((g) => g.idioma === 'en' && g.ruta === v.guia),
          `${v.id}: ${v.guia}`,
        ).toBe(true);
    }
    // Ordenados del más nuevo al más viejo.
    const fechas = VIDEOS_PUBLICADOS.map((v) => v.fecha);
    expect([...fechas].sort().reverse()).toEqual(fechas);
  });

  it('el canal de YouTube del catálogo es el de la lista de redes', () => {
    const canal = REDES_SOCIALES.find((r) => r.id === 'youtube')?.url ?? '';
    expect(canal).toBe('https://www.youtube.com/@divooxapp');
  });
});

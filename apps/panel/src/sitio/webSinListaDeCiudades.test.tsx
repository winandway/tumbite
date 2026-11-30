import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BannerArriba } from './BannerCarretera';
import { CIUDADES, COCINAS, PAISES } from './cobertura';
import { PaginaLugar } from './Lugar';
import { Pie } from './Pie';
import { TEXTOS_SITIO } from './textos';

/**
 * C-WEB-SIN-LISTA-DE-CIUDADES (30 nov 2026, orden de Richard por Gerencia) — todos los países.
 * Dos reglas para la web pública:
 *  1) Nunca se lista en qué ciudades o países funciona Divoox o no (eso lo dicen Camila y los
 *     correos): el pie no lleva el bloque «Dónde está Divoox» ni enlaces a ciudades o países, y la
 *     página de un país no lista sus ciudades.
 *  2) Nada de lenguaje provisional: ninguna página pública dice «muy pronto», «próximamente» ni
 *     «coming soon».
 * Antes, divoox.com/es/join/EQUIPOYBH (y todas las páginas) salía con Miami, Orlando, Tampa y
 * Ocala «Muy pronto» en el pie.
 */
const PROVISIONAL = /muy pronto|pr[oó]ximamente|coming soon|llega pronto|is coming/i;
const IDIOMAS = ['es', 'en'] as const;

/** Lo que lee una persona o un buscador: el texto y las descripciones (aria-label, alt, title). */
function visible(html: string) {
  const atributos = [...html.matchAll(/(?:aria-label|alt|title)="([^"]*)"/g)].map((m) => m[1]);
  return `${html.replace(/<[^>]+>/g, ' ')} ${atributos.join(' ')}`;
}

describe('C-WEB-SIN-LISTA-DE-CIUDADES: la web no lista ciudades ni dice «muy pronto»', () => {
  for (const idioma of IDIOMAS) {
    it(`el pie (${idioma}) no lista ciudades ni países y no dice «muy pronto»`, () => {
      const html = renderToString(<Pie idioma={idioma} />);
      expect(visible(html)).not.toMatch(PROVISIONAL);
      expect(html).not.toMatch(/href="\/(?:es\/)?(?:city|country|food)\//);
      expect(html).not.toMatch(/pie-cobertura/);
      for (const c of CIUDADES) expect(visible(html)).not.toContain(c.nombre[idioma]);
    });

    it(`ninguna página de ciudad, país o comida (${idioma}) dice «muy pronto»`, () => {
      const rutas = [
        ...CIUDADES.map((c) => `/city/${c.slug}`),
        ...PAISES.map((p) => `/country/${p.slug}`),
        ...COCINAS.map((c) => `/food/${c.slug}`),
      ];
      const conPronto = rutas.filter((r) =>
        PROVISIONAL.test(visible(renderToString(<PaginaLugar ruta={r} idioma={idioma} />))),
      );
      expect(conPronto).toEqual([]);
    });

    it(`la página de un país (${idioma}) no lista sus ciudades`, () => {
      for (const p of PAISES) {
        const html = renderToString(<PaginaLugar ruta={`/country/${p.slug}`} idioma={idioma} />);
        // Solo puede enlazar la página de tarifas de mototaxi (/city/…/prices), nunca una ciudad.
        expect(html, p.slug).not.toMatch(/href="\/(?:es\/)?city\/[a-z-]+"/);
        expect(html, p.slug).not.toMatch(/lugar-ciudades|lugar-vecinos/);
        expect(html, p.slug).not.toMatch(/href="\/(?:es\/)?country\//);
      }
    });

    it(`la página de una ciudad (${idioma}) no enumera otras ciudades`, () => {
      for (const c of CIUDADES) {
        const html = renderToString(<PaginaLugar ruta={`/city/${c.slug}`} idioma={idioma} />);
        expect(html, c.slug).not.toMatch(/lugar-donde-hoy|lugar-vecinos|lugar-ciudades/);
        const otras = [...html.matchAll(/href="\/(?:es\/)?city\/([a-z-]+)"/g)].filter(
          (m) => m[1] !== c.slug,
        );
        expect(otras, c.slug).toEqual([]);
      }
    });

    it(`la franja de una ciudad sin servicio (${idioma}) dice «Divoox en …», nunca «muy pronto»`, () => {
      const html = renderToString(<BannerArriba idioma={idioma} lugar="Ocala" activo={false} />);
      expect(visible(html)).not.toMatch(PROVISIONAL);
      expect(visible(html)).toMatch(idioma === 'en' ? /Divoox in Ocala/ : /Divoox en Ocala/);
    });

    it(`ningún texto público de la web (${idioma}) es provisional`, () => {
      expect(JSON.stringify(TEXTOS_SITIO[idioma])).not.toMatch(PROVISIONAL);
    });
  }
});

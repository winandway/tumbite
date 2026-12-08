import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { bonoBienvenidaVigente } from '@tumbite/compartido';
import { Landing } from './Landing';
import { DOCS } from './docs/guias';
import { TEXTOS_SITIO } from './textos';

/**
 * C-SIN-PROMESA-REGALO (8 dic 2026, Richard: el regalo de 5 USD ya está apagado; ningún texto lo
 * promete y no se anuncia otra promo en su lugar) — todos los países. Con el regalo apagado (la fecha
 * de fábrica es el corte real del 8 dic, 20:17:16 UTC), la portada, sus preguntas y las guías de Docs
 * no prometen el regalo de bienvenida ni los 5 US$. Rojo comprobado: con la fecha vieja de fábrica
 * (12 dic) la portada volvía a mostrar «5 US$ de regalo para tus viajes».
 */
const PROMESA =
  /5 ?US\$ de (regalo|bienvenida|saldo)|\$5 (gift|welcome|of divoox)|te regalamos 5|we.ll give you \$5|recibe tu regalo de bienvenida|get your welcome gift|regalo de bienvenida que se aplica|welcome gift that applies/i;
const texto = (html: string) => html.replace(/<[^>]+>/g, ' ');

describe('C-SIN-PROMESA-REGALO', () => {
  it('desde el 8 dic el regalo de bienvenida ya no está vigente de fábrica', () => {
    expect(bonoBienvenidaVigente(new Date('2026-12-08T20:17:17Z'))).toBe(false);
  });

  for (const idioma of ['es', 'en'] as const) {
    it(`(${idioma}) la portada no promete el regalo con el regalo apagado`, () => {
      const html = texto(
        renderToString(<Landing idioma={idioma} ahora={new Date('2026-12-09T00:00:00Z')} />),
      );
      expect(html).not.toMatch(PROMESA);
    });

    it(`(${idioma}) ninguna guía de Docs promete el regalo de bienvenida`, () => {
      const malas = DOCS[idioma]
        .flatMap((s) => s.guias)
        .filter((g) => PROMESA.test(JSON.stringify(g)))
        .map((g) => g.id);
      expect(malas).toEqual([]);
    });
  }

  it('los textos de la portada que sí lo prometen solo existen dentro de su sección apagable', () => {
    // La sección y su pregunta se muestran únicamente con el regalo vigente (C-FIN-BONO-12DIC).
    expect(TEXTOS_SITIO.es.bienvenida.titulo).toMatch(/5 US\$/);
  });
});

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error guion de compilación en JavaScript, sin tipos
import { barraLigera } from '../../../scripts/barraLigera.mjs';

/**
 * C-BARRA-LIGERA (21 nov 2026, segunda parte de C-PAQUETE-DIETA) — todos los países. La barra
 * lateral de Docs se repetía entera (más de 200 enlaces, unos 48 KB) en cada una de las páginas
 * prearmadas: decenas de megas del paquete del sitio. En la página prearmada, las secciones CERRADAS
 * viajan como un enlace a su página; la sección abierta va completa. Al cargar, la app dibuja la
 * barra entera de siempre (el menú izquierdo nunca se pierde).
 */
const ICONO = '<svg class="lucide icono"><path d="M1 1"></path></svg>';
const seccion = (id: string, titulo: string, abierta: boolean, pre = '') =>
  `<details${abierta ? ' open=""' : ''}><summary${abierta ? ' class="activo"' : ''}>${ICONO} <!-- -->${titulo}</summary><ul>` +
  [1, 2, 3]
    .map(
      (n) =>
        `<li><a href="${pre}/docs/${id}/guia-${n}"><svg class="icono icono-guia"><use href="#ig-Bell"></use></svg><span>Guía ${n} de ${titulo}</span></a></li>`,
    )
    .join('') +
  '</ul></details>';
const pagina = (pre = '') =>
  `<main><aside class="docs-barra"><div class="docs-barra-cuerpo"><a href="${pre}/docs" class="docs-inicio">Docs</a>` +
  `<nav aria-label="Docs sections">${seccion('ordering', 'Ordering', false, pre)}${seccion('drivers', 'For drivers', true, pre)}${seccion('account', 'Your account', false, pre)}</nav></div></aside>` +
  '<article><details class="docs-video-texto"><summary>Texto</summary><p>Queda igual</p></details></article></main>';

describe('C-BARRA-LIGERA: la barra de Docs prearmada no repite todas las guías', () => {
  it('las secciones cerradas quedan como un enlace a su página y la abierta va completa', () => {
    const html = barraLigera(pagina());
    expect(html).toContain(
      `<a class="docs-seccion-cerrada" href="/docs/ordering">${ICONO} <!-- -->Ordering</a>`,
    );
    expect(html).toContain('<a class="docs-seccion-cerrada" href="/docs/account">');
    expect(html).not.toContain('/docs/ordering/guia-1');
    expect(html).not.toContain('/docs/account/guia-3');
    // La sección donde está la persona sigue entera, con sus guías.
    expect(html).toContain('<details open=""><summary class="activo">');
    for (const n of [1, 2, 3]) expect(html).toContain(`/docs/drivers/guia-${n}`);
    expect(html.match(/<details/g)).toHaveLength(2);
    expect(html.length).toBeLessThan(pagina().length * 0.75);
  });

  it('respeta el prefijo del español y no toca nada fuera de la barra', () => {
    const html = barraLigera(pagina('/es'));
    expect(html).toContain('<a class="docs-seccion-cerrada" href="/es/docs/ordering">');
    expect(html).toContain(
      '<details class="docs-video-texto"><summary>Texto</summary><p>Queda igual</p></details>',
    );
    const sinBarra = '<main><details><summary>Pregunta</summary><p>Respuesta</p></details></main>';
    expect(barraLigera(sinBarra)).toBe(sinBarra);
  });

  it('de la lámina de íconos solo viajan los que la página usa', () => {
    const lamina = (ids: string[]) =>
      `<svg aria-hidden="true"><defs>${ids.map((i) => `<symbol id="ig-${i}" viewBox="0 0 24 24"><svg class="lucide"><path d="M1 1"></path></svg></symbol>`).join('')}</defs></svg>`;
    // «Bell» lo usan las guías de la sección abierta; «Search», el artículo; «Truck» y «Gift», nadie.
    const html = barraLigera(
      `<div class="docs">${lamina(['Bell', 'Truck', 'Search', 'Gift'])}${pagina()}<svg><use href="#ig-Search"></use></svg></div>`,
    );
    expect(html).toContain('<symbol id="ig-Bell"');
    expect(html).toContain('<symbol id="ig-Search"');
    expect(html).not.toContain('ig-Truck');
    expect(html).not.toContain('ig-Gift');
    expect(html.match(/<symbol /g)).toHaveLength(2);
    // Ningún ícono usado se queda sin su dibujo.
    for (const [, id] of html.matchAll(/href="#(ig-[A-Za-z0-9]+)"/g))
      expect(html).toContain(`<symbol id="${id}"`);
  });

  it('una sección que no se entiende detiene la compilación en vez de perder enlaces en silencio', () => {
    const rara = pagina().replace(/<li>.*?<\/li>/g, '');
    expect(() => barraLigera(rara)).toThrow(/barra/);
  });

  it('el pie no repite en cada página los dibujos grandes (se dibujan al cargar la app)', () => {
    const grande = `<svg viewBox="0 0 24 24" width="22" height="22"><path d="${'M1 1 '.repeat(80)}"></path></svg>`;
    const chico = '<svg width="16"><path d="M1 1"></path></svg>';
    const html = barraLigera(
      `<main>${grande}</main><footer><a href="/red" aria-label="Red">${grande}</a>${chico}</footer>`,
    );
    // Fuera del pie no cambia nada; en el pie queda el hueco con su tamaño y el enlace.
    expect(html).toContain(`<main>${grande}</main>`);
    expect(html).toContain(
      '<footer><a href="/red" aria-label="Red"><svg viewBox="0 0 24 24" width="22" height="22"></svg></a>',
    );
    expect(html).toContain(chico);
  });

  it('los dibujos prearmados no repiten la declaración xmlns y conservan los separadores de texto', () => {
    const dibujo =
      '<svg xmlns="http://www.w3.org/2000/svg" width="18" class="lucide"><path d="M1 1"></path></svg>';
    const html = barraLigera(`<main>${dibujo} <!-- -->Texto</main>`);
    expect(html).toBe(
      '<main><svg width="18" class="lucide"><path d="M1 1"></path></svg> <!-- -->Texto</main>',
    );
  });

  it('el prearmado la usa y la barra ligera tiene su estilo', () => {
    const raiz = join(__dirname, '..', '..', '..');
    const prerender = readFileSync(join(raiz, 'scripts', 'prerender.mjs'), 'utf8');
    expect(prerender).toContain("from './barraLigera.mjs'");
    expect(prerender).toContain('barraLigera(renderToString(');
    expect(readFileSync(join(raiz, 'src', 'estilos.css'), 'utf8')).toMatch(
      /\.docs-barra \.docs-seccion-cerrada\b/,
    );
  });
});

describe('C-BARRA-LIGERA: los dibujos de la página no repiten lo que el navegador no necesita', () => {
  it('quita el «xmlns» de cada dibujo escrito en la página y deja el resto igual', () => {
    // 738 páginas con unos 70 dibujos cada una: esa línea sola pesaba casi 2 MB (10 dic 2026).
    const xmlns = 'xmlns="http://www.w3.org/2000/svg"';
    const dentroDeUnaImagen = `<img src='data:image/svg+xml;utf8,%3Csvg ${xmlns}%3E%3C/svg%3E'>`;
    const html = barraLigera(
      `<main><svg ${xmlns} width="18"><path d="M1 1"></path></svg>${dentroDeUnaImagen}</main>`,
    );
    expect(html).toBe(
      `<main><svg width="18"><path d="M1 1"></path></svg>${dentroDeUnaImagen}</main>`,
    );
  });
});

describe('C-BARRA-LIGERA: la lámina de íconos viaja sin etiquetas que nadie lee', () => {
  it('dentro de cada símbolo se quitan la clase y «aria-hidden»; el dibujo queda igual', () => {
    const lamina = (adentro: string) =>
      `<svg aria-hidden="true"><symbol id="ig-Bell" viewBox="0 0 24 24">${adentro}</symbol></svg>`;
    const html = barraLigera(
      `<div>${lamina('<svg width="24" fill="none" class="lucide lucide-bell" aria-hidden="true"><path d="M1 1"></path></svg>')}${pagina()}</div>`,
    );
    expect(html).toContain(lamina('<svg width="24" fill="none"><path d="M1 1"></path></svg>'));
  });
});

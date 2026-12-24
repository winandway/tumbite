import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { VIDEOS_PUBLICADOS, redesDePieza, textoPieza } from '@tumbite/compartido';
import { Docs } from './Docs';
import { PaginaMarketing } from './Marketing';
import { rutasMarketing, datosMarketing } from './datosMarketing';

/**
 * C-MARKETING-TUTORIALES (30 nov 2026, ampliación de Richard): la sección pública de Docs «Marketing
 * y tutoriales» sale del archivo único de piezas publicadas: una página por pieza, en los dos
 * idiomas, con sus redes, sus datos estructurados y en el mapa del sitio.
 */
describe('C-MARKETING-TUTORIALES: la sección de Docs', () => {
  // C-FIN-BONO-12DIC: varias piezas prometen el regalo de bienvenida y dejan de ofrecerse el 12 dic
  // 2026; este bloque prueba el catálogo con el reloj ANTES del corte.
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-06T12:00:00Z'));
  });
  afterAll(() => vi.useRealTimers());

  it('la lista muestra cada pieza publicada con su título en el idioma de la página', () => {
    for (const idioma of ['es', 'en'] as const) {
      const { unmount } = render(<Docs ruta="/docs/marketing" idioma={idioma} videos={[]} />);
      const lista = screen.getByTestId('docs-marketing');
      for (const v of VIDEOS_PUBLICADOS)
        expect(lista).toHaveTextContent(textoPieza(v, idioma).titulo);
      // C-DOCS-SIN-BUSCAR-ENLACES: el enlace del menú se toma directo; buscarlo por su rol calcula el
      // nombre de los cientos de enlaces de la página y pasaba de 5 s en la nube.
      const enMenu = document.querySelector('a.docs-inicio.activo');
      expect(enMenu).toHaveAttribute('href', '/docs/marketing');
      expect(enMenu).toHaveTextContent(/Marketing (y|and) tutori/);
      unmount();
    }
  });

  it('cada pieza tiene su página con para quién es, fecha y el enlace de cada red', () => {
    for (const v of VIDEOS_PUBLICADOS) {
      // La pieza sola, sin el resto de Docs: así el costo no crece con cada guía nueva. Que Docs
      // la abre en su dirección lo cubre la prueba en inglés de abajo.
      const { unmount } = render(<PaginaMarketing idioma="es" piezaId={v.id} />);
      const pieza = screen.getByTestId('docs-pieza');
      expect(pieza.querySelector('h1')).toHaveTextContent(v.es.titulo);
      for (const r of redesDePieza(v))
        expect(pieza.querySelector(`a[href="${r.url}"]`), `${v.id} ${r.nombre}`).not.toBeNull();
      for (const p of v.dice) expect(pieza).toHaveTextContent(p);
      unmount();
    }
  });

  it('en inglés la pieza en español se presenta en inglés y no copia el texto en español', () => {
    const v = VIDEOS_PUBLICADOS.find((x) => x.idioma === 'es')!;
    render(<Docs ruta={`/docs/marketing/${v.id}`} idioma="en" videos={[]} />);
    const pieza = screen.getByTestId('docs-pieza');
    expect(pieza.querySelector('h1')).toHaveTextContent(v.en.titulo);
    expect(pieza).toHaveTextContent('This piece is in Spanish.');
    expect(pieza).not.toHaveTextContent(v.dice[0]!);
  });

  it('una pieza que no existe lo dice', () => {
    render(<Docs ruta="/docs/marketing/no-existe" idioma="es" videos={[]} />);
    expect(screen.getByRole('alert')).toHaveTextContent('no existe');
  });

  it('datos estructurados: VideoObject con miniatura, transcripción y redes; la lista como ItemList', () => {
    const v = VIDEOS_PUBLICADOS[0]!;
    const [d] = datosMarketing(`/docs/marketing/${v.id}`, 'es', 'https://divoox.com') as Record<
      string,
      unknown
    >[];
    expect(d).toMatchObject({
      '@type': 'VideoObject',
      name: v.es.titulo,
      uploadDate: `${v.fecha}T12:00:00Z`,
      url: `https://divoox.com/es/docs/marketing/${v.id}`,
      embedUrl: v.enlaces.youtube,
      transcript: v.dice.join(' '),
    });
    expect(String((d!.thumbnailUrl as string[])[0])).toMatch(
      /^https:\/\/i\.ytimg\.com\/vi\/[\w-]{11}\/hqdefault\.jpg$/,
    );
    const [lista] = datosMarketing('/docs/marketing', 'en', 'https://divoox.com') as Record<
      string,
      unknown
    >[];
    expect(lista!['@type']).toBe('ItemList');
    expect((lista!.itemListElement as unknown[]).length).toBe(VIDEOS_PUBLICADOS.length);
  });

  it('todas las páginas de la sección entran al prerender (y con él, al mapa del sitio)', () => {
    expect(rutasMarketing()).toEqual([
      '/docs/marketing',
      ...VIDEOS_PUBLICADOS.map((v) => `/docs/marketing/${v.id}`),
    ]);
    const prerender = readFileSync(
      join(__dirname, '..', '..', '..', 'scripts', 'prerender.mjs'),
      'utf8',
    );
    expect(prerender).toContain('...RUTAS_MARKETING,');
    expect(prerender).toContain('...datosMarketing(ruta, lengua, DOMINIO),');
  });

  it('C-DOCS-SIN-BUSCAR-ENLACES: ninguna prueba que pinta Docs busca un enlace por su rol', () => {
    const carpetas = [__dirname, join(__dirname, '..')];
    const culpables = carpetas.flatMap((c) =>
      readdirSync(c)
        .filter((f) => f.endsWith('.test.tsx'))
        .filter((f) => {
          const codigo = readFileSync(join(c, f), 'utf8');
          return /<Docs[\s/>]/.test(codigo) && /ByRole\(\s*['"]link['"]/.test(codigo);
        }),
    );
    expect(culpables).toEqual([]);
  });
});

it('excluye los anuncios vencidos de la lista estructurada y su ficha', () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(new Date('2026-12-24T12:00:00Z'));
    for (const pieza of VIDEOS_PUBLICADOS.filter((v) => v.anunciaBono)) {
      const ruta = '/docs/marketing/' + pieza.id;
      expect(rutasMarketing()).not.toContain(ruta);
      expect(datosMarketing(ruta, 'es', 'https://divoox.com')).toEqual([]);
      expect(
        JSON.stringify(datosMarketing('/docs/marketing', 'en', 'https://divoox.com')),
      ).not.toContain(ruta + '"');
    }
  } finally {
    vi.useRealTimers();
  }
});

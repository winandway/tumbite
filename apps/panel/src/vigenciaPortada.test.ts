import { expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Lanzamientos } from './sitio/Lanzamientos';
import { LANZAMIENTOS } from './sitio/datosLanzamientos';
import { vigenciaPortada } from '../../servidor/src/vigenciaPortada';

it.each(['es', 'en'] as const)(
  'retira tarjetas de un HTML de ayer sin JavaScript en %s',
  (idioma) => {
    const base = LANZAMIENTOS[0];
    if (!base) throw new Error('Sin historial');
    const lista = ['2026-12-12', '2026-12-13', '2026-12-14'].map((fecha, i) => ({
      ...base,
      id: 'dia-' + i,
      fecha,
    }));
    const html = renderToStaticMarkup(
      createElement(Lanzamientos, { idioma, hoy: '2026-12-11', lista }),
    );
    const antes = vigenciaPortada(html, new Date('2026-12-13T03:59:59Z'));
    expect(antes).toContain('lanzamiento-dia-0');
    const hoy = vigenciaPortada(html, new Date('2026-12-13T04:00:00Z'));
    expect(hoy).not.toContain('lanzamiento-dia-0');
    expect(hoy).toContain('lanzamiento-dia-1');
    expect(hoy).toContain('lanzamiento-dia-2');
    const fin = vigenciaPortada(html, new Date('2026-12-15T04:00:00Z'));
    expect(fin).not.toContain('lz-lista');
    expect(fin).toContain('<h3 id="lanzamientos-titulo">');
    expect(fin).toContain(idioma === 'es' ? 'href="/es/zone-managers"' : 'href="/zone-managers"');
    expect(vigenciaPortada(fin)).toBe(fin);
  },
);

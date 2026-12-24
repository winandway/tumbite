import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { renderToString } from 'react-dom/server';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { presentacionDivoox, VIDEOS_PUBLICADOS, idYoutube, textoPieza } from '@tumbite/compartido';
import { Landing, PANTALLAS_PORTADA, pantallaPortada } from './Landing';
import { Lanzamientos } from './Lanzamientos';
import { CarruselShorts, videosPortada } from './CarruselShorts';
import { LANZAMIENTOS } from './datosLanzamientos';

/**
 * C-PORTADA-CAMPANA (30 nov 2026, orden de Richard por Gerencia, entramos en campaña) — todos los
 * países. La portada cuenta el producto de hoy: Moto, Carro, Envíos y Comida, los 5 US$ de
 * bienvenida, Divoox Driver con su Gerente de Zona y Divoox Merchant, con capturas REALES y livianas;
 * el módulo Lanzamientos (C-PORTADA-LANZAMIENTOS) y los shorts del catálogo único (C-PORTADA-SHORTS).
 */
const PUBLICO = join(__dirname, '..', '..', 'public');
const IDIOMAS = ['es', 'en'] as const;
const texto = (html: string) => html.replace(/<[^>]+>/g, ' ');
/** C-FIN-BONO-12DIC: la portada de la campaña, antes del fin del regalo (la del día de hoy cambia sola). */
const ANTES_DEL_CORTE = new Date('2026-12-06T12:00:00Z');

describe('C-PORTADA-CAMPANA: la portada de la campaña', () => {
  for (const idioma of IDIOMAS) {
    const html = renderToString(<Landing idioma={idioma} ahora={ANTES_DEL_CORTE} />);

    it(`(${idioma}) cada pantalla de la portada existe, es WebP y pesa poco`, () => {
      for (const p of PANTALLAS_PORTADA) {
        const ruta = join(PUBLICO, pantallaPortada(p, idioma));
        const b = readFileSync(ruta);
        expect(b.subarray(8, 12).toString(), p).toBe('WEBP');
        // Un celular de Venezuela con datos caros: ninguna pantalla pasa de 60 KB.
        expect(statSync(ruta).size, p).toBeLessThan(60_000);
        expect(html, p).toContain(pantallaPortada(p, idioma));
      }
    });

    it(`(${idioma}) solo la pantalla de arriba se carga de entrada; las demás, perezosas`, () => {
      const imgs = [...html.matchAll(/<img[^>]*src="\/portada\/[^"]+"[^>]*>/g)].map((m) => m[0]);
      const ansiosas = imgs.filter((i) => !/loading="lazy"/.test(i));
      expect(ansiosas).toHaveLength(2); // las dos del teléfono de arriba
      expect(imgs.every((i) => /width="\d+"/.test(i) && /height="\d+"/.test(i))).toBe(true);
    });

    it(`(${idioma}) habla del producto de hoy, con su presentación autorizada y sin «primer viaje gratis»`, () => {
      const t = texto(html);
      expect(t).toContain(presentacionDivoox(idioma));
      expect(t.replace(presentacionDivoox(idioma), '')).not.toMatch(
        /startup|primer viaje (gratis|de regalo)|first ride (free|on us)/i,
      );
      expect(t).not.toMatch(/muy pronto|pr[oó]ximamente|coming soon/i);
      expect(t).toMatch(idioma === 'es' ? /5 US\$/ : /\$5/);
      expect(t).toMatch(idioma === 'es' ? /Gerente de Zona/ : /Zone Manager/);
      expect(t).toMatch(/Divoox Merchant/);
      expect(html).toContain(`href="${idioma === 'es' ? '/es' : ''}/promo-terms"`);
    });
  }

  it('los cuatro servicios llevan su pantalla real', () => {
    const { container } = render(<Landing idioma="es" ahora={ANTES_DEL_CORTE} />);
    for (const s of ['moto', 'carro', 'envios', 'comida'])
      expect(
        container.querySelector(`[data-testid="servicio-${s}"] img`)?.getAttribute('src'),
      ).toBe(`/portada/${s}-es.webp`);
  });
});

describe('C-PORTADA-LANZAMIENTOS: el módulo de lanzamientos', () => {
  it('anuncia Ciudad Guayana con su fecha y el botón al formulario de Gerente de Zona (es)', () => {
    render(<Lanzamientos idioma="es" hoy="2026-11-30" />);
    const m = screen.getByTestId('lanzamientos');
    expect(within(m).getByRole('heading', { name: 'Ciudad Guayana' })).toBeInTheDocument();
    expect(m).toHaveTextContent('Puerto Ordaz y San Félix');
    expect(m).toHaveTextContent('Llegamos el 12 de diciembre');
    expect(within(m).getByTestId('boton-gerente')).toHaveAttribute('href', '/es/zone-managers');
    expect(m).toHaveTextContent('¿Quieres ser el próximo Gerente de Zona de tu ciudad?');
  });

  it('en inglés lleva a /zone-managers y desde el día del lanzamiento dice «Now live»', () => {
    render(<Lanzamientos idioma="en" hoy="2026-12-12" />);
    const m = screen.getByTestId('lanzamientos');
    expect(m).toHaveTextContent('Now live');
    expect(m).not.toHaveTextContent(/coming soon/i);
    expect(within(m).getByTestId('boton-gerente')).toHaveAttribute('href', '/zone-managers');
  });

  it('sin lanzamientos vigentes queda solo la invitación a Gerente de Zona', () => {
    render(<Lanzamientos idioma="es" hoy="2027-06-01" lista={LANZAMIENTOS} />);
    const m = screen.getByTestId('lanzamientos');
    expect(within(m).queryByRole('list')).toBeNull();
    expect(within(m).getByTestId('boton-gerente')).toBeInTheDocument();
  });
});

describe('C-PORTADA-SHORTS: el carrusel de shorts', () => {
  // C-FIN-BONO-12DIC: varias piezas prometen el regalo de bienvenida y dejan de ofrecerse el 12 dic
  // 2026; este bloque prueba el catálogo con el reloj ANTES del corte.
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-06T12:00:00Z'));
  });
  afterAll(() => vi.useRealTimers());

  it('muestra TODOS los videos del catálogo único, con miniatura perezosa y sin cargar videos', () => {
    const { container } = render(<CarruselShorts idioma="es" />);
    const tarjetas = screen.getAllByRole('button', { name: /^Ver el video: / });
    const videos = videosPortada();
    expect(videos.length).toBeGreaterThan(0);
    expect(tarjetas).toHaveLength(videos.length);
    for (const v of videos)
      expect(
        screen.getByRole('button', { name: `Ver el video: ${textoPieza(v, 'es').titulo}` }),
      ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ver todos los videos/ })).toHaveAttribute(
      'href',
      '/es/docs/marketing',
    );
    const imgs = [...container.querySelectorAll('.sh-tarjeta img')];
    expect(imgs.every((i) => i.getAttribute('loading') === 'lazy')).toBe(true);
    expect(container.querySelector('iframe')).toBeNull();
  });

  it('un video nuevo en el catálogo aparece solo', () => {
    const base = VIDEOS_PUBLICADOS[0];
    if (!base) throw new Error('sin videos');
    const nuevo = {
      ...base,
      id: 'video-nuevo-prueba',
      es: { titulo: 'Video nuevo de prueba', resumen: 'x' },
      enlaces: { youtube: 'https://www.youtube.com/shorts/AbCdEfGhIjK' },
    };
    render(<CarruselShorts idioma="es" lista={[nuevo, ...VIDEOS_PUBLICADOS]} />);
    expect(
      screen.getByRole('button', { name: 'Ver el video: Video nuevo de prueba' }),
    ).toBeInTheDocument();
  });

  it('al tocar, abre el video de YouTube sin cookies y se cierra con Escape', () => {
    const { container } = render(<CarruselShorts idioma="es" />);
    const v = videosPortada()[0];
    if (!v) throw new Error('sin videos');
    fireEvent.click(
      screen.getByRole('button', { name: `Ver el video: ${textoPieza(v, 'es').titulo}` }),
    );
    const marco = container.querySelector('iframe');
    expect(
      marco
        ?.getAttribute('src')
        ?.startsWith(`https://www.youtube-nocookie.com/embed/${idYoutube(v) ?? ''}`),
    ).toBe(true);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(container.querySelector('iframe')).toBeNull();
  });

  it('tiene pausa y flechas accesibles, y en inglés marca los videos en español', () => {
    render(<CarruselShorts idioma="en" />);
    expect(screen.getByRole('button', { name: 'Pause scrolling' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'More videos' })).toBeInTheDocument();
    if (!VIDEOS_PUBLICADOS.some((v) => v.idioma === 'en'))
      expect(screen.getAllByText('In Spanish').length).toBeGreaterThan(0);
  });

  it('cada video del catálogo con YouTube entra en el carrusel', () => {
    const conYoutube = VIDEOS_PUBLICADOS.filter((v) => v.tipo === 'video' && v.enlaces.youtube);
    expect(videosPortada().map((v) => v.id)).toEqual(conYoutube.map((v) => v.id));
  });
});

describe('C-FIN-BONO-12DIC: la portada deja de anunciar los 5 US$ sola', () => {
  for (const idioma of IDIOMAS)
    it(`(${idioma}) desde el 12 dic a las 00:00 de Venezuela, sin la sección del regalo ni su pregunta`, () => {
      const antes = texto(
        renderToString(<Landing idioma={idioma} ahora={new Date('2026-12-08T20:17:15Z')} />),
      );
      const despues = renderToString(
        <Landing idioma={idioma} ahora={new Date('2026-12-08T20:17:17Z')} />,
      );
      expect(antes).toMatch(idioma === 'es' ? /5 US\$/ : /\$5/);
      expect(despues).not.toContain('data-testid="bienvenida"');
      expect(texto(despues)).not.toMatch(
        /5 US\$|\$5 |welcome gift|regalo de bienvenida|bienvenida\?/i,
      );
    });
});

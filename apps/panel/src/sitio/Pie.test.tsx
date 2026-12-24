import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { App } from '../App';
import { CIUDADES, COCINAS, PAISES } from './cobertura';
import { DOCS } from './docs/guias';
import { olvidarCiudadesEnVivo } from './ciudadesEnVivo';
import { REDES_SOCIALES } from '@tumbite/compartido';

describe('pie de página y páginas por lugar', () => {
  beforeEach(() => {
    localStorage.clear();
    olvidarCiudadesEnVivo();
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 404 }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('C-WEB-SIN-LISTA-DE-CIUDADES: el pie no lista países, ciudades ni comidas, y lleva el crédito de Windoce', () => {
    window.history.pushState(null, '', '/');
    render(<App />);
    const pie = screen.getByRole('contentinfo');
    expect(
      pie.querySelector('a[href^="/country/"], a[href^="/city/"], a[href^="/food/"]'),
    ).toBeNull();
    expect(pie).not.toHaveTextContent(/Muy pronto|Coming soon/);
    expect(pie.querySelector('a[href="https://windoce.com"]')).not.toBeNull();
  });

  it('C-REDES-SOCIALES: el pie trae «Síguenos» con las cuatro redes y la portada su franja de videos', () => {
    window.history.pushState(null, '', '/es');
    render(<App />);
    const pie = screen.getByRole('navigation', { name: 'Síguenos' });
    const franja = screen.getByRole('region', { name: 'Mira nuestros videos' });
    for (const zona of [pie, franja]) {
      for (const red of REDES_SOCIALES) {
        const enlace = zona.querySelector(`a.red-${red.id}`);
        expect(enlace, `falta ${red.nombre}`).not.toBeNull();
        expect(enlace).toHaveAttribute('href', red.url);
        expect(enlace).toHaveAttribute('target', '_blank');
        expect(enlace?.getAttribute('rel')).toContain('noopener');
        expect(enlace).toHaveAttribute(
          'aria-label',
          `Divoox en ${red.nombre} (se abre en una pestaña nueva)`,
        );
        expect(enlace?.querySelector('svg path')?.getAttribute('d')).toBe(red.trazo);
      }
    }
  });

  it('C-CIUDADES-WEB: si el superadmin anuncia Miami, la página de Miami dice «Ya estamos»', async () => {
    vi.stubGlobal('fetch', async (url: string) =>
      String(url).includes('/datos/web/ciudades')
        ? new Response(JSON.stringify({ ciudades: { miami: 'activo' } }), { status: 200 })
        : new Response('{}', { status: 404 }),
    );
    window.history.pushState(null, '', '/es/city/miami');
    render(<App />);
    expect(await screen.findByRole('img', { name: /Ya estamos en Miami/ })).toBeInTheDocument();
  });

  // C-SIN-FRANQUICIAS (30 nov 2026): Divoox no vende franquicias; el país enlaza a Gerente de Zona.
  it('cada país tiene su propia página con los tres formularios de lista de espera y el enlace a Gerente de Zona', async () => {
    window.history.pushState(null, '', '/country/colombia');
    render(<App />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Colombia/);
    expect(screen.getAllByRole('form')).toHaveLength(3);
    expect(screen.queryByRole('form', { name: /franquicia|franchise/i })).toBeNull();
    expect(
      within(screen.getByRole('main'))
        .getByRole('link', { name: /Gerente de Zona|Zone Manager/i })
        .getAttribute('href'),
    ).toMatch(/\/zone-managers$/);
    expect(document.body.textContent).not.toMatch(/franquicia|franchise/i);
    expect(screen.getByRole('main').textContent).not.toMatch(/inversionista|investor/i);
    for (const a of screen.getAllByRole('link', { name: /inversionista|investor/i }))
      expect(a).toHaveAttribute('href', '/investor-relations');
    window.history.pushState(null, '', '/city/miami');
  });

  it('una ciudad activa dice que está activa y de qué país es', () => {
    window.history.pushState(null, '', '/city/miami');
    render(<App />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Miami/);
    expect(screen.getAllByText(/Estados Unidos|United States/).length).toBeGreaterThan(0);
  });

  it('un lugar que no existe lo dice y no rompe', () => {
    window.history.pushState(null, '', '/country/atlantida');
    render(<App />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/no existe|doesn’t exist/);
  });

  it('ningún enlace del pie lleva a una página que no existe (C-PIE-ENLACES)', () => {
    window.history.pushState(null, '', '/');
    render(<App />);
    const pie = screen.getByRole('contentinfo');
    const existen = new Set([
      '/',
      '/how-it-works',
      '/privacy',
      '/terms',
      '/restaurant-terms',
      '/driver-terms',
      '/promo-terms',
      '/delete-account',
      '/support',
      // C-SMS-CONSENTIMIENTO (9 nov 2026): cómo se aceptan los SMS.
      '/sms-consent',
      '/contact',
      '/calculator',
      // Divoox Flex (28 oct 2026): la página del servicio y el rastreo por número de guía.
      '/flex',
      '/investor-relations',
      '/track',
      // C-POSTULACION-GERENTE: el cargo de Gerente de Zona.
      '/zone-managers',
      // C-CENTRO-MARCA: el centro de marca.
      '/brand',
      // C-DESCARGAS (4 nov 2026): la zona de descarga de las tres apps.
      '/download',
      // C-PAGINA-ESTADO (15 dic 2026): la página pública de estado.
      '/status',
      '/docs',
      '/docs/marketing',
      '/panel',
      '/app/',
      '/driver/',
      ...DOCS.es.flatMap((sec) => [
        `/docs/${sec.id}`,
        ...sec.guias.map((g) => `/docs/${sec.id}/${g.id}`),
      ]),
      ...PAISES.map((p) => `/country/${p.slug}`),
      ...CIUDADES.map((c) => `/city/${c.slug}`),
      ...COCINAS.map((c) => `/food/${c.slug}`),
    ]);
    const internos = [...pie.querySelectorAll('a[href^="/"]')].map(
      (a) => (a.getAttribute('href') ?? '').split('#')[0],
    );
    expect(internos.length).toBeGreaterThan(20);
    const rotos = internos.filter((h) => !existen.has(h || '/'));
    expect(rotos).toEqual([]);
  });

  it('cada país tiene texto propio: sus primeras ciudades, idioma y moneda', () => {
    for (const p of PAISES) {
      expect(p.primerasCiudades?.length).toBeGreaterThanOrEqual(2);
      expect(p.idioma?.es).toBeTruthy();
      expect(p.moneda?.en).toBeTruthy();
      expect(p.region).toBeTruthy();
    }
    expect(PAISES.length).toBeGreaterThanOrEqual(30);
    // Todos los de habla hispana, Brasil y España.
    for (const s of [
      'spain',
      'brazil',
      'argentina',
      'chile',
      'peru',
      'dominican-republic',
      'equatorial-guinea',
    ])
      expect(PAISES.some((p) => p.slug === s)).toBe(true);
  });
});

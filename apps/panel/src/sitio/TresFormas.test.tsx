import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { APP_STORE, APP_WEB, GOOGLE_PLAY } from '@tumbite/compartido';
import { App } from '../App';
import { TresFormas, aparatoDe, ordenFormas } from './TresFormas';
import { olvidarCiudadesEnVivo } from './ciudadesEnVivo';

/**
 * C-DESCARGAS-TRES-FORMAS (9 dic 2026, Richard: que en la página de descargas se vea clara la forma
 * de tener Divoox en el iPhone). Todos los países · web. Las formas de tener cada app: Google Play,
 * la app web en el iPhone (divoox.com/app, divoox.com/driver) y el App Store SOLO con enlace real.
 * Nunca «Pronto», «Coming soon» ni «En revisión». En un iPhone va primero lo del iPhone.
 */
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 16; Pixel 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15';

const formasEn = (el: HTMLElement) =>
  [...el.querySelectorAll<HTMLElement>('[data-forma]')].map((a) => a.dataset.forma);

describe('C-DESCARGAS-TRES-FORMAS', () => {
  beforeEach(() => {
    localStorage.clear();
    olvidarCiudadesEnVivo();
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 404 }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('reconoce el aparato: iPhone, iPad (Macintosh táctil), Android y la computadora', () => {
    expect(aparatoDe(IPHONE)).toBe('iphone');
    expect(aparatoDe(IPAD, 5)).toBe('iphone');
    expect(aparatoDe(IPAD, 0)).toBe('otro');
    expect(aparatoDe(ANDROID)).toBe('android');
    expect(aparatoDe('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('otro');
  });

  it('en el iPhone va primero lo del iPhone; en lo demás, primero Google Play', () => {
    expect(ordenFormas('iphone', false)).toEqual(['web', 'android']);
    expect(ordenFormas('iphone', true)).toEqual(['appstore', 'web', 'android']);
    expect(ordenFormas('android', false)).toEqual(['android', 'web']);
    expect(ordenFormas('otro', true)).toEqual(['android', 'appstore', 'web']);
  });

  it('las direcciones de la app web son /app/ y /driver/, en un solo lugar', () => {
    expect(APP_WEB.cliente.ruta).toBe('/app/');
    expect(APP_WEB.driver.ruta).toBe('/driver/');
  });

  it('sin enlace del App Store no hay botón ni «Pronto»: Google Play y la app web', () => {
    expect(APP_STORE.cliente).toBeUndefined();
    const { container } = render(<TresFormas app="cliente" idioma="es" />);
    expect(container.querySelector('[data-forma="appstore"]')).toBeNull();
    expect(container.querySelector('[data-forma="android"]')).toHaveAttribute(
      'href',
      GOOGLE_PLAY.cliente,
    );
    expect(container.querySelector('[data-forma="web"]')).toHaveAttribute('href', '/app/');
    expect(container.textContent).not.toMatch(/Pronto|Coming soon|En revisión|In review/i);
  });

  it('con enlace del App Store aparece su botón', () => {
    const url = 'https://apps.apple.com/app/id0000000000';
    render(<TresFormas app="driver" idioma="en" appStore={url} />);
    expect(screen.getByRole('link', { name: /Download on the App Store/ })).toHaveAttribute(
      'href',
      url,
    );
  });

  it('en un iPhone la app web va antes que Google Play; en Android, al revés', () => {
    vi.stubGlobal('navigator', { ...navigator, userAgent: IPHONE, maxTouchPoints: 5 });
    const iphone = render(<TresFormas app="driver" idioma="es" />);
    expect(formasEn(iphone.container)).toEqual(['web', 'android']);
    expect(iphone.container.querySelector('[data-forma="web"]')).toHaveAttribute(
      'href',
      '/driver/',
    );
    iphone.unmount();
    vi.stubGlobal('navigator', { ...navigator, userAgent: ANDROID, maxTouchPoints: 5 });
    const android = render(<TresFormas app="driver" idioma="es" />);
    expect(formasEn(android.container)).toEqual(['android', 'web']);
  });

  it('la portada ofrece las formas al que pide y al que maneja', () => {
    window.history.pushState(null, '', '/es');
    render(<App />);
    for (const [app, ruta] of [
      ['cliente', '/app/'],
      ['driver', '/driver/'],
    ] as const) {
      const bloque = screen.getByTestId(`tres-formas-${app}`);
      expect(bloque.querySelector('[data-forma="web"]'), app).toHaveAttribute('href', ruta);
      expect(bloque.querySelector('[data-forma="android"]'), app).toHaveAttribute(
        'href',
        GOOGLE_PLAY[app],
      );
      expect(
        within(bloque).getByRole('link', { name: 'Cómo agregarla a tu iPhone' }),
      ).toHaveAttribute('href', '/es/download#iphone');
    }
  });

  it('la página de descargas trae los cinco pasos del iPhone con sus fotos en cada idioma', () => {
    for (const [ruta, idioma] of [
      ['/download', 'en'],
      ['/es/download', 'es'],
    ] as const) {
      window.history.pushState(null, '', ruta);
      const { unmount } = render(<App />);
      const pasos = screen.getByTestId('descargas-navegador');
      const fotos = [...pasos.querySelectorAll('img')].map((i) => i.getAttribute('src'));
      expect(fotos).toEqual(
        ['abrir', 'menu', 'vermas', 'agregar', 'inicio'].map(
          (n) => `/docs/iphone-web-${n}-${idioma}.webp`,
        ),
      );
      expect(document.body.textContent).not.toMatch(/Pronto|Coming soon|En revisión de Apple/);
      unmount();
    }
  });

  it('ningún enlace del App Store va suelto en la web: solo APP_STORE, en compartido', async () => {
    // Las invitaciones de Driver tenían un enlace de App Store escrito a mano que daba «no encontrado».
    const { readdirSync, readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    // C-DOMINIO-DIVISIONES: también el panel de empresas de Divoox Flex, que vive aparte.
    const carpetas = [
      join(import.meta.dirname, '..'),
      join(import.meta.dirname, '..', '..', '..', 'flex', 'src'),
    ];
    const archivos = carpetas.flatMap((carpeta) =>
      readdirSync(carpeta, { recursive: true, encoding: 'utf8' })
        .filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f))
        .map((f) => join(carpeta, f)),
    );
    const sueltos = archivos.filter((f) =>
      /https:\/\/apps\.apple\.com/.test(readFileSync(f, 'utf8')),
    );
    expect(sueltos).toEqual([]);
  });
});

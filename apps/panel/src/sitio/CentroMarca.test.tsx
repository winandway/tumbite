import { RUTAS_FIJAS } from './docs/paginasBuscador';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MARCA, direccionNueva, enIdiomaDireccion } from '@tumbite/compartido';
import { App } from '../App';
import ARCHIVOS from './centroMarcaArchivos.json';
import { CentroMarca } from './CentroMarca';

/**
 * C-CENTRO-MARCA (30 nov 2026, orden de Richard por Gerencia, roadmap 0.49): el centro de marca en
 * /brand y /es/brand, enlazado en el pie, con el logotipo, el isotipo y los emblemas en SVG, PNG y
 * PDF, los colores con sus códigos, las tipografías, qué sí y qué no, los paquetes de publicidad y
 * «Descargar todo» en .zip. Todo archivo que ofrece la página está en el kit.
 */
const KIT = new Set(Object.keys(ARCHIVOS));
const PIEZAS = [
  'divoox-logo',
  'divoox-logo-fondo-oscuro',
  'divoox-logo-blanco',
  'divoox-logotipo',
  'divoox-logotipo-fondo-oscuro',
  'divoox-isotipo',
  'divoox-isotipo-fondo-oscuro',
  'divoox-isotipo-fondo-rojo',
  'divoox-emblema-app',
  'divoox-emblema-driver',
  'divoox-emblema-merchant',
];

describe('C-CENTRO-MARCA', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('el kit trae cada pieza en SVG, PNG y PDF, la publicidad en los dos idiomas y los .zip', () => {
    for (const p of PIEZAS)
      for (const ext of ['svg', 'png', 'pdf']) expect(KIT, `${p}.${ext}`).toContain(`${p}.${ext}`);
    for (const z of ['divoox-marca.zip', 'divoox-publicidad-es.zip', 'divoox-publicidad-en.zip'])
      expect(KIT).toContain(z);
    for (const i of ['es', 'en'])
      for (const m of ['cuadrado', 'historia', 'banner'])
        for (const f of ['rojo', 'negro'])
          expect(KIT).toContain(`divoox-publicidad-${i}-${m}-${f}.png`);
  });

  it('en español: «Descargar todo», cada pieza con sus tres formatos, los colores y las tipografías', () => {
    render(<CentroMarca idioma="es" />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('La marca Divoox');
    expect(screen.getByTestId('marca-todo')).toHaveAttribute(
      'href',
      '/media/marca/divoox-marca.zip',
    );
    const enlaces = [...document.querySelectorAll('a[download]')].map(
      (a) => a.getAttribute('href') ?? '',
    );
    for (const p of PIEZAS)
      for (const ext of ['svg', 'png', 'pdf'])
        expect(enlaces).toContain(`/media/marca/${p}.${ext}`);
    // Ningún enlace de descarga apunta a un archivo que el kit no trae.
    for (const e of enlaces) expect(KIT).toContain(e.replace('/media/marca/', ''));
    expect(enlaces).toContain('/media/marca/divoox-publicidad-es.zip');
    expect(enlaces).toContain('/media/marca/divoox-publicidad-en.zip');
    for (const c of [
      MARCA.colores.primario,
      MARCA.colores.secundario,
      MARCA.colores.gris,
      MARCA.colores.logistica,
    ])
      expect(screen.getByText(c)).toBeInTheDocument();
    expect(screen.getByText('Poppins')).toBeInTheDocument();
    expect(screen.getByText('Montserrat')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Qué sí y qué no' })).toBeInTheDocument();
    expect(screen.getByText('Poner el logo con la X roja sobre fondo rojo.')).toBeInTheDocument();
  });

  it('en inglés, en /brand, con el enlace en el pie; /es/marca, /marca y /en/brand llevan ahí', () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 404 }));
    window.history.pushState(null, '', '/brand');
    render(<App />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('The Divoox brand');
    expect(screen.getByTestId('marca-todo')).toHaveTextContent('Download all (.zip)');
    expect(screen.getByRole('contentinfo').querySelector('a[href="/brand"]')).toHaveTextContent(
      'Brand center',
    );
    expect(enIdiomaDireccion(direccionNueva('/marca')!, 'es')).toBe('/es/brand');
  });

  it('C-QR-APPS: los QR de las tres apps, en los dos idiomas, con sus descargas y su vista previa', () => {
    const qrs = { app: 'Descarga Divoox', driver: 'Divoox Driver', merchant: 'Divoox Merchant' };
    for (const idioma of ['es', 'en'] as const) {
      const { unmount } = render(<CentroMarca idioma={idioma} />);
      const seccion = screen.getByTestId('marca-qr');
      expect(seccion).toHaveTextContent(
        idioma === 'es' ? 'Códigos QR de las apps' : 'App QR codes',
      );
      const enlaces = [...seccion.querySelectorAll('a[download]')].map(
        (a) => a.getAttribute('href') ?? '',
      );
      for (const app of Object.keys(qrs)) {
        const id = idioma === 'en' && app === 'app' ? 'app-en' : app;
        for (const v of ['claro', 'oscuro'])
          for (const f of ['.svg', '.png', '-transparente.png'])
            expect(enlaces).toContain(`/media/marca/divoox-qr-${id}-${v}${f}`);
        // La vista previa es el mismo SVG del almacén: nada de QR en el paquete (C-PAQUETE-DIETA).
        expect(
          seccion.querySelector(`img[src="/media/marca/divoox-qr-${id}-claro.svg"]`),
        ).not.toBeNull();
      }
      expect(enlaces).toContain('/media/marca/divoox-qr-apps.zip');
      for (const e of enlaces) expect(KIT).toContain(e.replace('/media/marca/', ''));
      expect(seccion).toHaveTextContent(idioma === 'es' ? 'Descarga Divoox' : 'Download Divoox');
      unmount();
    }
  });

  it('la vista previa usa los vectores del sitio y la página entra al mapa del sitio', () => {
    const raiz = join(__dirname, '..', '..');
    for (const v of ['divoox-logo-blanco.svg', 'divoox-isotipo-blanco.svg', 'divoox-palabra.svg'])
      expect(readFileSync(join(raiz, 'public', 'marca', v), 'utf8')).toMatch(/^<svg/);
    // C-BUSCADOR-TODO-EL-SITIO: la lista de páginas fijas vive en una sola pieza y el prearmado la usa.
    expect(RUTAS_FIJAS).toContain('/brand');
    expect(readFileSync(join(raiz, 'scripts', 'prerender.mjs'), 'utf8')).toContain(
      '...RUTAS_FIJAS,',
    );
  });
});

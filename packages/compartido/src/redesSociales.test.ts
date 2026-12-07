import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { REDES_SOCIALES, TEXTOS_REDES } from './redesSociales';

/**
 * C-REDES-SOCIALES (29 nov 2026, orden de Richard): las cuatro redes de Divoox (Facebook,
 * Instagram, TikTok y YouTube) en una sola lista, en el pie de la web, la franja de la portada y la
 * fila «Síguenos en redes» de las tres apps, en el mismo lugar (antes de «Cerrar sesión»).
 */
const RAIZ = join(__dirname, '..', '..', '..');
const leer = (...p: string[]) => readFileSync(join(RAIZ, ...p), 'utf8');

describe('C-REDES-SOCIALES: redes sociales de Divoox', () => {
  // C-FIN-BONO-12DIC: varias piezas prometen el regalo de bienvenida y dejan de ofrecerse el 12 dic
  // 2026; este bloque prueba el catálogo con el reloj ANTES del corte.
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-06T12:00:00Z'));
  });
  afterAll(() => vi.useRealTimers());

  it('están las cuatro redes, cada una con su dirección https de su propio dominio', () => {
    expect(REDES_SOCIALES.map((r) => r.id)).toEqual(['facebook', 'instagram', 'tiktok', 'youtube']);
    for (const red of REDES_SOCIALES) {
      expect(red.url, `falta la dirección de ${red.nombre}`).toMatch(/^https:\/\//);
      const url = new URL(red.url);
      expect(red.dominios, `${red.url} no es de ${red.nombre}`).toContain(url.hostname);
      expect(url.pathname.length, `${red.nombre} apunta a la portada de la red`).toBeGreaterThan(1);
      expect(red.trazo.length).toBeGreaterThan(100);
      expect(red.color).toMatch(/^#[0-9A-F]{6}$/i);
    }
  });

  it('los textos van en español e inglés', () => {
    expect(TEXTOS_REDES.es.siguenos).toBe('Síguenos');
    expect(TEXTOS_REDES.en.siguenos).toBe('Follow us');
    expect(TEXTOS_REDES.es.abrir('Instagram')).toMatch(/pestaña nueva/);
    expect(TEXTOS_REDES.en.abrir('Instagram')).toMatch(/new tab/);
  });

  it('la web: «Síguenos» en el pie de todas las páginas y la franja de videos en la portada', () => {
    const pieza = leer('apps', 'panel', 'src', 'sitio', 'RedesSociales.tsx');
    expect(pieza).toContain('REDES_SOCIALES');
    expect(pieza).toContain('target="_blank"');
    expect(pieza).toContain('rel="noopener noreferrer"');
    expect(pieza).toContain('aria-label={t.abrir(red.nombre)}');
    expect(leer('apps', 'panel', 'src', 'sitio', 'Pie.tsx')).toContain(
      '<SiguenosPie idioma={idioma} />',
    );
    expect(leer('apps', 'panel', 'src', 'sitio', 'Landing.tsx')).toContain(
      '<FranjaVideos idioma={idioma} ahora={ahora} />',
    );
    const css = leer('apps', 'panel', 'src', 'estilos.css');
    expect(css).toMatch(/\.redes \.red \{[^}]*width: 44px;[^}]*height: 44px;/);
  });

  it('las tres apps: la fila va antes de «Cerrar sesión», con los cuatro dibujos', () => {
    const fila = leer('packages', 'movil', 'src', 'RedesSociales.tsx');
    expect(fila).toContain('REDES_SOCIALES');
    expect(fila).toContain('Linking.openURL(red.url)');
    expect(fila).toMatch(/width: 48,\s*height: 48/);
    for (const red of REDES_SOCIALES) {
      expect(existsSync(join(RAIZ, 'packages', 'movil', 'assets', 'redes', `${red.id}.png`))).toBe(
        true,
      );
      expect(fila).toContain(`import ${red.id} from '../assets/redes/${red.id}.png';`);
    }
    // Driver y restaurante: la pieza compartida de la cuenta.
    const cuenta = leer('packages', 'movil', 'src', 'OpcionesCuenta.tsx');
    expect(cuenta.indexOf('<RedesSociales />')).toBeGreaterThan(0);
    expect(cuenta.indexOf('<RedesSociales />')).toBeLessThan(cuenta.indexOf('texto={t.salir}'));
    expect(leer('apps', 'repartidor', 'src', 'Inicio.tsx')).toContain('<OpcionesCuenta />');
    expect(leer('apps', 'restaurante', 'src', 'Mas.tsx')).toContain('<OpcionesCuenta />');
    // Cliente: Mi cuenta.
    const cliente = leer('apps', 'cliente', 'src', 'app', 'account.tsx');
    expect(cliente.indexOf('<RedesSociales />')).toBeGreaterThan(0);
    expect(cliente.indexOf('<RedesSociales />')).toBeLessThan(cliente.indexOf('texto={tm.salir}'));
  });

  it('ninguna dirección de las redes de Divoox se escribe a mano fuera de la lista única', () => {
    const archivos = [
      ['apps', 'panel', 'src', 'sitio', 'Pie.tsx'],
      ['apps', 'panel', 'src', 'sitio', 'Landing.tsx'],
      ['apps', 'panel', 'src', 'sitio', 'RedesSociales.tsx'],
      ['packages', 'movil', 'src', 'RedesSociales.tsx'],
      ['packages', 'movil', 'src', 'OpcionesCuenta.tsx'],
      ['apps', 'cliente', 'src', 'app', 'account.tsx'],
    ];
    for (const a of archivos)
      expect(leer(...a)).not.toMatch(/(facebook|instagram|tiktok|youtube)\.com\//);
  });
});

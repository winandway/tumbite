import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { mostrarBajarApp } from './bajarAppLogica';

/**
 * C-INSTALADOR-VIEJO (6 dic 2026, Gerencia): Driver en el navegador de Android no recibe avisos.
 * Sale el aviso para bajar la app de Google Play; se puede cerrar y vuelve al día siguiente. Ni en
 * iPhone ni en la app instalada.
 */
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A145M) AppleWebKit/537.36 Chrome/131 Mobile';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15';
const AHORA = Date.parse('2026-12-07T12:00:00Z');

describe('C-INSTALADOR-VIEJO: bajar la app desde Driver web', () => {
  it('sale en el navegador de Android', () => {
    expect(
      mostrarBajarApp({ plataforma: 'web', agente: ANDROID, cerradoEn: null, ahora: AHORA }),
    ).toBe(true);
  });
  it('no sale en iPhone ni en la app instalada', () => {
    expect(
      mostrarBajarApp({ plataforma: 'web', agente: IPHONE, cerradoEn: null, ahora: AHORA }),
    ).toBe(false);
    expect(
      mostrarBajarApp({ plataforma: 'android', agente: ANDROID, cerradoEn: null, ahora: AHORA }),
    ).toBe(false);
  });
  it('cerrado, vuelve al día siguiente', () => {
    const hace = (h: number) => String(AHORA - h * 3_600_000);
    expect(
      mostrarBajarApp({ plataforma: 'web', agente: ANDROID, cerradoEn: hace(2), ahora: AHORA }),
    ).toBe(false);
    expect(
      mostrarBajarApp({ plataforma: 'web', agente: ANDROID, cerradoEn: hace(25), ahora: AHORA }),
    ).toBe(true);
  });
  it('el inicio de Driver lo pinta en todas sus pestañas', () => {
    const inicio = readFileSync(join(__dirname, '..', 'Inicio.tsx'), 'utf8');
    expect(inicio).toMatch(/<BajarApp idioma=\{idioma\} \/>/);
  });
});

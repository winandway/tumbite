import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EDAD_LECTURA_WEB_MS,
  conVentanaPrecision,
  olvidarVentanaPrecision,
} from './ventanaPrecision';

/**
 * C-VENTANA-PRECISION-UNA-VEZ (23 dic 2026) — todos los países, Android. Con la «precisión de
 * ubicación» de Google apagada, decir «No, gracias» hacía volver la ventana sin fin: al cerrarse, la app
 * vuelve al frente, pide la ubicación otra vez y expo-location la abre de nuevo. Visto en el emulador.
 */
describe('C-VENTANA-PRECISION-UNA-VEZ', () => {
  beforeEach(olvidarVentanaPrecision);

  it('la primera lectura puede preguntar; las automáticas que siguen, no', () => {
    expect(conVentanaPrecision({ accuracy: 4 })).toEqual({
      accuracy: 4,
      mayShowUserSettingsDialog: true,
    });
    expect(conVentanaPrecision({ accuracy: 4 }).mayShowUserSettingsDialog).toBe(false);
    expect(conVentanaPrecision({ accuracy: 3 }).mayShowUserSettingsDialog).toBe(false);
  });

  it('si la persona toca «Conectarme» se le puede preguntar otra vez, y lo automático sigue callado', () => {
    conVentanaPrecision({});
    expect(conVentanaPrecision({}, true).mayShowUserSettingsDialog).toBe(true);
    expect(conVentanaPrecision({}).mayShowUserSettingsDialog).toBe(false);
  });

  it('ninguna lectura de las apps va suelta: todas pasan por la pieza', () => {
    const raiz = join(import.meta.dirname, '..', '..', '..');
    const archivos = execFileSync(
      'git',
      [
        'ls-files',
        '--',
        'apps/cliente/src',
        'apps/repartidor/src',
        'apps/restaurante/src',
        'packages/movil/src',
      ],
      { cwd: raiz, encoding: 'utf8' },
    )
      .split('\n')
      .filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.'));
    const sueltas: string[] = [];
    let vistas = 0;
    for (const f of archivos) {
      const texto = readFileSync(join(raiz, f), 'utf8');
      for (const m of texto.matchAll(/\b(?:getCurrentPositionAsync|watchPositionAsync)\(\s*/g)) {
        vistas++;
        const sigue = texto.slice(m.index + m[0].length);
        if (!sigue.startsWith('conVentanaPrecision('))
          sueltas.push(`${f}: ${sigue.slice(0, 60).replace(/\s+/g, ' ')}`);
      }
    }
    expect(vistas).toBeGreaterThan(8);
    expect(sueltas).toEqual([]);
  });
});

/**
 * C-FLEX-UBICACION-FRESCA (26 dic 2026) — todos los países, la web de Driver y del cliente. El navegador
 * repetía la primera lectura de la página porque expo-location le acepta una de cualquier edad.
 */
describe('C-FLEX-UBICACION-FRESCA · la edad de la lectura en la web', () => {
  beforeEach(olvidarVentanaPrecision);
  afterEach(() => vi.unstubAllGlobals());

  it('web: lo que pide la persona se mide de nuevo; lo automático, de 3 s como mucho', () => {
    vi.stubGlobal('document', {});
    expect(conVentanaPrecision({ accuracy: 4 }, true).maximumAge).toBe(0);
    expect(conVentanaPrecision({ accuracy: 4 }).maximumAge).toBe(EDAD_LECTURA_WEB_MS);
    // Menos que la relectura de Puntos por medir: si no, quieto en el punto repetiría la anterior.
    expect(EDAD_LECTURA_WEB_MS).toBeLessThan(5_000);
  });

  it('Android y iPhone: las opciones son exactamente las de siempre, sin edad', () => {
    vi.stubGlobal('document', undefined);
    expect(conVentanaPrecision({ accuracy: 4 }, true)).toStrictEqual({
      accuracy: 4,
      mayShowUserSettingsDialog: true,
    });
    expect(conVentanaPrecision({ accuracy: 4 })).toStrictEqual({
      accuracy: 4,
      mayShowUserSettingsDialog: false,
    });
  });

  it('expo-location en la web sigue dejando que nuestras opciones manden sobre las suyas', () => {
    const raiz = join(import.meta.dirname, '..', '..', '..');
    const web = readFileSync(
      join(raiz, 'node_modules/expo-location/build/ExpoLocation.web.js'),
      'utf8',
    );
    const lectura = web.slice(web.indexOf('async getCurrentPositionAsync(options)'));
    expect(lectura).toMatch(/maximumAge: Infinity,[\s\S]{0,200}\.\.\.options,\s*\}\);/);
  });
});

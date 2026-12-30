import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { conVentanaPrecision, olvidarVentanaPrecision } from './ventanaPrecision';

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
      ['ls-files', '--', 'apps/cliente/src', 'apps/repartidor/src', 'apps/restaurante/src'],
      { cwd: raiz, encoding: 'utf8' },
    )
      .split('\n')
      .filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.'));
    const sueltas: string[] = [];
    let vistas = 0;
    for (const f of archivos) {
      const texto = readFileSync(join(raiz, f), 'utf8');
      for (const m of texto.matchAll(/\.(?:getCurrentPositionAsync|watchPositionAsync)\(\s*/g)) {
        vistas++;
        const sigue = texto.slice(m.index + m[0].length);
        if (!/^(?:con|sin)VentanaPrecision\(/.test(sigue))
          sueltas.push(`${f}: ${sigue.slice(0, 60).replace(/\s+/g, ' ')}`);
      }
    }
    expect(vistas).toBeGreaterThan(8);
    expect(sueltas).toEqual([]);
  });
});

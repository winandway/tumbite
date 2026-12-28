import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PRECISION_MAX_M, PREFIJO_SERVICIO_NEGADO } from '@tumbite/compartido';
import { SATURACION, componenteDeRuta } from './estadoPublico';

/** C-SERVICIO-NO-TUMBA (28 dic 2026): la constancia que manda Driver y la página pública de estado. */
describe('C-SERVICIO-NO-TUMBA: la constancia en el registro de errores', () => {
  it('no cuenta como fallo del GPS ni como base ocupada', () => {
    const driver = readFileSync(
      join(__dirname, '../../repartidor/src/servicioUbicacion.ts'),
      'utf8',
    );
    const pantalla = /pantalla: '([^']+)'/.exec(driver)?.[1];
    expect(pantalla).toBeTruthy();
    expect(componenteDeRuta(`repartidor:${pantalla}`)).toBe('web');
    expect(SATURACION.test(PREFIJO_SERVICIO_NEGADO)).toBe(false);
  });

  it('Driver aparta las lecturas con el mismo tope de precisión que exige el servidor', () => {
    const operacion = readFileSync(join(__dirname, 'rutas/operacion.ts'), 'utf8');
    const tope = /precision: z\.number\(\)\.min\(0\)\.max\(([\d_]+)\)/.exec(operacion)?.[1];
    expect(Number(tope?.replaceAll('_', ''))).toBe(PRECISION_MAX_M);
  });
});

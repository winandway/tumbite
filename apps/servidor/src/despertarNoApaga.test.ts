import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { versionMenor } from '@tumbite/compartido';
import { VERSION_DESPERTAR, versionPuedeDespertar } from './despertarSinSenal';

/**
 * C-DESPERTAR-NO-APAGA (24 dic 2026, emergencia) — todos los países · Driver Android.
 * El aviso silencioso que debía revivir el rastreo lo apagaba: Driver detenía el servicio y no podía
 * arrancarlo otra vez con la app detrás. En rojo antes: el servidor lo mandaba y la app detenía.
 * El interruptor, las versiones y el tope: despertarSinSenal.test.ts.
 */
describe('C-DESPERTAR-NO-APAGA', () => {
  it('la versión que lo recibe es la primera que ya no detiene el servicio, o más nueva', () => {
    expect(versionMenor(VERSION_DESPERTAR, '0.1.232')).toBe(false);
    for (const v of ['0.1.192', '0.1.200', '0.1.231', null, undefined, '', '0.1'])
      expect(versionPuedeDespertar(v), String(v)).toBe(false);
  });

  it('Driver, al despertar desde atrás, nunca detiene la tarea de ubicación', () => {
    const src = readFileSync(join(__dirname, '../../repartidor/src/ubicacionFondo.ts'), 'utf8');
    const desde = src.indexOf('export async function rearmarDesdeFondo');
    const hasta = src.indexOf("if (Platform.OS === 'android') {", desde);
    const cuerpo = src.slice(desde, hasta);
    expect(cuerpo.length).toBeGreaterThan(200);
    expect(cuerpo).not.toContain('stopLocationUpdatesAsync');
    expect(cuerpo).not.toContain('detenerUbicacionFondo');
  });
});

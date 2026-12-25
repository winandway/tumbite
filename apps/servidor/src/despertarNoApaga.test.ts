import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DESPERTAR_ENCENDIDO, despertarSinSenal } from './despertarSinSenal';

/**
 * C-DESPERTAR-NO-APAGA (24 dic 2026, emergencia) — todos los países · Driver Android.
 * El aviso silencioso que debía revivir el rastreo lo apagaba: Driver detenía el servicio y no podía
 * arrancarlo otra vez con la app detrás. En rojo antes: el servidor lo mandaba y la app detenía.
 */
describe('C-DESPERTAR-NO-APAGA', () => {
  it('el servidor no manda el aviso de despertar mientras esté apagado', async () => {
    expect(DESPERTAR_ENCENDIDO).toBe(false);
    const db = {
      prepare: () => {
        throw new Error('no debe leer la base');
      },
    } as unknown as D1Database;
    expect(await despertarSinSenal({} as never, db)).toEqual({ telefonos: 0, enviados: 0 });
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

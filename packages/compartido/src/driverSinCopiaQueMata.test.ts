import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const raiz = join(__dirname, '../../..');

/**
 * C-RASTREO-NO-SE-APAGA (24 dic 2026) — todos los países · Driver Android. Prueba en teléfono real
 * (Xiaomi, Android 13): a los 19 minutos de pantalla apagada, cargando y con wifi, la copia de
 * seguridad automática de Android empezó y mató el proceso de Driver («backup start» y «Process is
 * going to kill itself» en el registro). El conductor quedó conectado y sin ubicación. Android cierra
 * la app que copia; sin copia, no la cierra. En rojo antes: Driver dejaba la copia encendida.
 */
describe('C-RASTREO-NO-SE-APAGA: la copia de seguridad de Android no mata a Driver', () => {
  it('Driver se publica con la copia automática apagada', () => {
    const app = JSON.parse(readFileSync(join(raiz, 'apps/repartidor/app.json'), 'utf8')).expo;
    expect(app.android.allowBackup).toBe(false);
  });
});

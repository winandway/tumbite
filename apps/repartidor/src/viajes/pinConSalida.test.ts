import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-PIN-CON-SALIDA (20 dic 2026, orden de Richard) — todos los países. Caso de El Vigía del 20 dic: cinco
 * códigos errados y la app lo dejó trabado. Cuando el pasajero confirma en su app, Driver lo dice en
 * verde y deja deslizar para iniciar sin código.
 */
const pantalla = readFileSync(join(__dirname, 'ViajeActivo.tsx'), 'utf8');
const textos = readFileSync(join(__dirname, 'textos.ts'), 'utf8');

describe('C-PIN-CON-SALIDA en Driver', () => {
  it('con la confirmación del pasajero no se pide el código y se inicia sin mandarlo', () => {
    expect(pantalla).toContain('viaje.abordaje_confirmado === true && !esEnvio');
    expect(pantalla).toContain('const pidePin = (conCodigo || pinLejos) && !abordaje;');
    expect(pantalla).toContain('testID="viaje-abordaje-confirmado"');
    expect(pantalla).toContain('...(abordaje ? {} : { pin })');
  });

  it('sin intentos ya no dice «No te quedan intentos»: dice qué hacer', () => {
    expect(textos).not.toContain('No te quedan intentos.');
    expect(textos).not.toContain('No attempts left.');
    expect(textos.match(/abordajeConfirmado:/g)).toHaveLength(2);
  });
});

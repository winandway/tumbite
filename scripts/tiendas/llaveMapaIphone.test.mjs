import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { llaveMapaIphone } from './guardia-nube.mjs';

/** C-MAPA-GOOGLE-EN-IPHONE (26 dic 2026) — todos los países. */
describe('C-MAPA-GOOGLE-EN-IPHONE · la llave de iPhone es opcional al compilar', () => {
  it('sin el archivo no se pone ninguna variable: el iPhone sale como hoy', () => {
    expect(llaveMapaIphone(mkdtempSync(join(tmpdir(), 'sin-llave-')))).toEqual({});
  });

  it('con el archivo, la compilación recibe GOOGLE_MAPS_IOS_KEY', () => {
    const dir = mkdtempSync(join(tmpdir(), 'con-llave-'));
    writeFileSync(join(dir, 'google-maps-ios-key'), ' AIzaEjemplo \n');
    expect(llaveMapaIphone(dir)).toEqual({ GOOGLE_MAPS_IOS_KEY: 'AIzaEjemplo' });
  });

  it('un archivo vacío cuenta como no tenerla', () => {
    const dir = mkdtempSync(join(tmpdir(), 'vacia-'));
    writeFileSync(join(dir, 'google-maps-ios-key'), '\n');
    expect(llaveMapaIphone(dir)).toEqual({});
  });
});

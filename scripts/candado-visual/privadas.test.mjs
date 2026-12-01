import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { cifrar, cifrarCambiadas, claveDe, descifrar, descifrarTodas } from './privadas.mjs';

// C-CANDADO-VISUAL-PRIVADO: las referencias del superadmin van cifradas y solo cambian si cambió la captura.
describe('C-CANDADO-VISUAL-PRIVADO', () => {
  const clave = randomBytes(32);

  it('cifra y descifra igual; con otra clave no se puede leer', () => {
    const datos = Buffer.from('captura de ejemplo');
    const sobre = cifrar(clave, datos);
    expect(sobre.includes(datos)).toBe(false);
    expect(descifrar(clave, sobre).equals(datos)).toBe(true);
    expect(() => descifrar(randomBytes(32), sobre)).toThrow();
  });

  it('la clave del secreto debe ser de 32 bytes en base64', () => {
    expect(claveDe(undefined)).toBeNull();
    expect(claveDe(clave.toString('base64'))?.equals(clave)).toBe(true);
    expect(() => claveDe('corta')).toThrow();
  });

  it('solo reescribe la cifrada de la captura que cambió, y descifra todas', () => {
    const claras = mkdtempSync(join(tmpdir(), 'claras-'));
    const cifradas = mkdtempSync(join(tmpdir(), 'cifradas-'));
    writeFileSync(join(claras, 'a.png'), 'A');
    writeFileSync(join(claras, 'b.png'), 'B');
    expect(cifrarCambiadas(clave, claras, cifradas).sort()).toEqual(['a.png', 'b.png']);
    const antes = readFileSync(join(cifradas, 'a.png.cifrada'));
    expect(cifrarCambiadas(clave, claras, cifradas)).toEqual([]);
    expect(readFileSync(join(cifradas, 'a.png.cifrada')).equals(antes)).toBe(true);
    writeFileSync(join(claras, 'b.png'), 'B2');
    expect(cifrarCambiadas(clave, claras, cifradas)).toEqual(['b.png']);

    const otra = mkdtempSync(join(tmpdir(), 'otra-'));
    expect(descifrarTodas(clave, cifradas, otra)).toBe(2);
    expect(readdirSync(otra).sort()).toEqual(['a.png', 'b.png']);
    expect(readFileSync(join(otra, 'b.png'), 'utf8')).toBe('B2');
  });
});

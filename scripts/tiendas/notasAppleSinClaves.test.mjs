import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { clavesEnTexto, leerCuentasRevision } from './notasApple.mjs';

/**
 * C-NOTAS-APPLE-SIN-CLAVES (22 dic 2026, auditor de tiendas): las notas de Merchant en la 1.0
 * llevaban la clave de la cuenta de revisión escrita en el texto libre, porque el guion armaba cada
 * cuenta como «correo / clave». La clave va SOLO en los campos de acceso de Apple (demoAccountName y
 * demoAccountPassword); el texto lleva a lo sumo el correo, y el guion no escribe una nota con clave.
 */
const ARCHIVO = [
  '# correo\tclave\trol',
  'cocina@ejemplo.com\tClaveDePrueba-1\trestaurante',
  'mercado@ejemplo.com\tOtraClave-22\ttienda',
  '',
].join('\n');

describe('C-NOTAS-APPLE-SIN-CLAVES: ninguna clave en el texto de las notas para Apple', () => {
  it('lee cada cuenta con su correo y su clave por separado', () => {
    const cuentas = leerCuentasRevision(ARCHIVO);
    expect(cuentas.get('restaurante')).toEqual({
      correo: 'cocina@ejemplo.com',
      clave: 'ClaveDePrueba-1',
    });
    expect([...cuentas.keys()]).toEqual(['restaurante', 'tienda']);
  });

  it('encuentra la clave escrita en una nota, aunque sea de otra cuenta', () => {
    const cuentas = leerCuentasRevision(ARCHIVO);
    expect(clavesEnTexto('Sign in: cocina@ejemplo.com / ClaveDePrueba-1', cuentas)).toEqual([
      'restaurante',
    ]);
    expect(clavesEnTexto('Second account password: OtraClave-22', cuentas)).toEqual(['tienda']);
  });

  it('una nota con solo el correo pasa', () => {
    const cuentas = leerCuentasRevision(ARCHIVO);
    expect(
      clavesEnTexto('Demo account: cocina@ejemplo.com (password in Sign-In Information)', cuentas),
    ).toEqual([]);
  });

  it('el guion de notas nunca pega la clave en el texto y la pone en los campos de acceso de Apple', () => {
    const guion = readFileSync('scripts/tiendas/notas-revision-apple.mjs', 'utf8');
    expect(guion).not.toMatch(/\$\{correo\} \/ \$\{clave\}/);
    expect(guion).toContain('clavesEnTexto(');
    expect(guion).toContain('demoAccountPassword');
  });
});

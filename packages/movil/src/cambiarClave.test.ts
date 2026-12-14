import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-CAMBIAR-CLAVE-APPS (14 dic 2026, orden de Richard por Gerencia: «Divoox Driver no tiene “Cambiar
 * contraseña” en Cuenta») — todos los países. Las tres apps cambian la contraseña desde la cuenta, con
 * la MISMA pieza (`CambiarClave.tsx`): la actual y la nueva con su ojito (`CampoClave`), contra
 * `POST /datos/cuentas/clave`, en español e inglés. Si una app pierde la fila o vuelve a una copia
 * suelta, esta prueba se pone en rojo.
 */
const RAIZ = join(import.meta.dirname, '..', '..', '..');
const leer = (r: string) => readFileSync(join(RAIZ, r), 'utf8');

describe('C-CAMBIAR-CLAVE-APPS · la pieza común', () => {
  const pieza = leer('packages/movil/src/CambiarClave.tsx');

  it('pide la actual y la nueva, las dos con el ojito, contra la ruta de la cuenta', () => {
    expect(pieza.match(/<CampoClave\b/g)?.length).toBe(2);
    expect(pieza).toContain("'/datos/cuentas/clave'");
    expect(pieza).toContain('{ actual, nueva }');
    // Ventana común (C-NUNCA-EN-BLANCO) como hoja (C-HOJAS-AREA-SEGURA).
    expect(pieza).toContain("import { Modal } from './Hoja'");
    expect(pieza).toContain('presentationStyle="pageSheet"');
  });

  it('español e inglés con las mismas llaves y sin textos vacíos', () => {
    const bloque = (idioma: 'es' | 'en') => {
      const i = pieza.indexOf(`  ${idioma}: {`);
      return pieza.slice(i, pieza.indexOf('\n  },', i));
    };
    const llaves = (b: string) => [...b.matchAll(/^ {4}(\w+):/gm)].map((m) => m[1]).sort();
    expect(llaves(bloque('es'))).toEqual(llaves(bloque('en')));
    expect(llaves(bloque('es')).length).toBeGreaterThanOrEqual(8);
    expect(bloque('es')).toContain("titulo: 'Cambiar contraseña'");
    expect(bloque('en')).toContain("titulo: 'Change password'");
  });

  it('se exporta desde el paquete', () => {
    expect(leer('packages/movil/src/index.ts')).toContain("export * from './CambiarClave';");
  });
});

describe('C-CAMBIAR-CLAVE-APPS · está en las tres apps', () => {
  it('Divoox Driver: la fila «Cambiar contraseña» en Cuenta abre la hoja', () => {
    const s = leer('apps/repartidor/src/rediseno/CuentaDriver.tsx');
    expect(s).toContain('testID="cuenta-cambiar-clave"');
    expect(s).toContain('alTocar={() => setClave(true)}');
    expect(s).toMatch(/<HojaCambiarClave visible=\{clave\}/);
    expect(s).toContain("clave: 'Cambiar contraseña'");
    expect(s).toContain("clave: 'Change password'");
  });

  it('la app de Divoox: en Cuenta y en la cuenta de solo viajes', () => {
    for (const r of [
      'apps/cliente/src/app/account.tsx',
      'apps/cliente/src/soloViajes/CuentaViajes.tsx',
    ])
      expect(leer(r), r).toContain('<FilaCambiarClave />');
  });

  it('Divoox Merchant: la misma pieza, sin una copia suelta', () => {
    const s = leer('apps/restaurante/src/MasPantallas.tsx');
    expect(s).toContain('<FormularioCambiarClave />');
    expect(s).not.toContain("'/datos/cuentas/clave'");
  });
});

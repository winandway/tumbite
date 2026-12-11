import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-UN-SOLO-NOMBRE (Richard, 30 nov 2026): en Divoox Driver quien paga en efectivo y vende saldo es
 * el «Gerente de Zona» («Zone Manager»). Ningún texto de estas pantallas dice «Agente»/«Agent»
 * (los nombres de piezas, rutas y testID siguen diciendo agente por dentro). Comprobado en ROJO.
 */
const PALABRA = /\bagent(e|es|s)?\b/i;
const ARCHIVOS = ['AgentesCerca.tsx', 'CobrarEfectivo.tsx', 'textos.ts', 'GerenteZonaDriver.tsx'];

/** Los textos entre comillas que llevan un espacio (frases, no nombres de piezas ni rutas). */
function frases(codigo: string): string[] {
  return (
    [...codigo.matchAll(/'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)]
      // Lo que va dentro de ${…} es código (el nombre de una variable), no texto.
      .map((m) => (m[1] ?? m[2] ?? '').replace(/\$\{[^}]*\}/g, ''))
      .filter((t) => /\s/.test(t) && !/^\s*(SELECT|import)\b/.test(t))
  );
}

describe('C-UN-SOLO-NOMBRE · Divoox Driver no dice «Agente»', () => {
  for (const archivo of ARCHIVOS)
    it(archivo, () => {
      const codigo = readFileSync(join(__dirname, archivo), 'utf8');
      expect(frases(codigo).filter((t) => PALABRA.test(t))).toEqual([]);
    });
  it('el candado ve la palabra', () => {
    expect(
      frases("const a = 'Cobra con un Agente Divoox';").filter((t) => PALABRA.test(t)),
    ).toHaveLength(1);
  });
});

import { describe, expect, it } from 'vitest';
import { LIMITES_D1 } from './limitesD1';
import { crearBasePruebas } from './pruebas/d1';
import { conSeparador, pegarEnArbol } from './sqlEnArbol';

/**
 * C-LIMITE-PROFUNDIDAD (16 dic 2026) — todos los países · servidor.
 *
 * D1 rechaza una expresión de más de cien niveles («Expression tree is too large (maximum depth
 * 100)»). La base de pruebas aceptaba mil: la pregunta corta pasó todas sus pruebas y en producción
 * fallaba en cada llamada de Driver y del restaurante. Ahora la base de pruebas tiene el límite de D1
 * y las piezas largas se pegan en árbol (`pegarEnArbol`), que da el mismo texto con pocos niveles.
 */
describe('C-LIMITE-PROFUNDIDAD · la base de pruebas tiene el límite de D1', () => {
  const piezas = (n: number) => Array.from({ length: n }, (_, i) => `'${i % 10}'`);

  it('ciento veinte piezas pegadas en fila: la base las rechaza, como D1; en árbol entran con el mismo texto', async () => {
    const db = crearBasePruebas();
    const partes = piezas(120);
    await expect(db.prepare(`SELECT ${partes.join(' || ')} AS t`).first()).rejects.toThrow(
      `Expression tree is too large (maximum depth ${LIMITES_D1.exprDepth})`,
    );
    const f = await db.prepare(`SELECT ${pegarEnArbol(partes)} AS t`).first<{ t: string }>();
    expect(f?.t).toBe(partes.map((p) => p.slice(1, -1)).join(''));
  });

  it('en árbol sale el mismo texto que en fila, con números, textos vacíos y NULL', async () => {
    const db = crearBasePruebas();
    for (const partes of [
      ["'a'"],
      ["'a'", "'b'"],
      ["'a'", '1', '2.5', "''", "'z'", '-3'],
      ["'a'", 'NULL', "'b'"],
      conSeparador(["'x'", "IFNULL(NULL, '')", '7'], "':'"),
    ]) {
      const f = await db
        .prepare(`SELECT ${partes.join(' || ')} AS fila, ${pegarEnArbol(partes)} AS arbol`)
        .first<{ fila: string | null; arbol: string | null }>();
      expect(f?.arbol, partes.join(' ')).toBe(f?.fila);
    }
  });

  it('conSeparador pone el separador entre cada dos piezas, y sin piezas pegarEnArbol avisa', () => {
    expect(conSeparador(['a', 'b', 'c'], "':'")).toEqual(['a', "':'", 'b', "':'", 'c']);
    expect(conSeparador(['a'], "':'")).toEqual(['a']);
    expect(() => pegarEnArbol([])).toThrow('no hay piezas');
  });
});

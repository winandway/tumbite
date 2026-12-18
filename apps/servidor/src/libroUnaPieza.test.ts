import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { escribirEnLibro } from './internacional/libro';
import { crearBasePruebas } from './pruebas/d1';

/**
 * C-LIBRO-UNA-PIEZA (18 dic 2026, Gerencia) — todos los países. El libro es la única fuente de verdad del
 * dinero de cada cuenta, y una sola puerta escribe en él: `escribirEnLibro` (internacional/libro.ts). Esta
 * prueba recorre todo el servidor y falla si aparece una escritura suelta (`INSERT INTO libro` por
 * `.prepare`, o cualquier UPDATE o DELETE del libro).
 */
const RAIZ = join(__dirname);

/** Donde la escritura la hace la base misma (disparadores), no el código. Cada una con su motivo. */
const PERMITIDOS: Record<string, string> = {
  'esquemaAgentes.ts':
    'Disparadores de la base: la venta y el cobro del agente se asientan en el mismo instante que su fila.',
};

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const r = join(dir, n);
    if (statSync(r).isDirectory()) return n === 'pruebas' ? [] : archivos(r);
    return n.endsWith('.ts') && !n.includes('.test.') ? [r] : [];
  });
}

const ESCRITURAS = [
  /\bINSERT\s+INTO\s+libro\b(?!_)/gi,
  /\bINSERT\s+OR\s+\w+\s+INTO\s+libro\b(?!_)/gi,
  /\bREPLACE\s+INTO\s+libro\b(?!_)/gi,
  /\bUPDATE\s+libro\b(?!_)/gi,
  /\bDELETE\s+FROM\s+libro\b(?!_)/gi,
];

/** Las escrituras sueltas de un texto: las que no son el primer argumento de `escribirEnLibro(`. */
export function escriturasSueltas(texto: string): string[] {
  const malas: string[] = [];
  for (const m of ESCRITURAS.flatMap((r) => [...texto.matchAll(r)])) {
    const i = m.index;
    const puerta = texto.lastIndexOf('escribirEnLibro(', i);
    const otra = Math.max(texto.lastIndexOf('.prepare(', i), texto.lastIndexOf('.exec(', i));
    const soloElLiteral =
      puerta >= 0 && /^\s*\w+\s*,\s*[`'"]\s*$/.test(texto.slice(puerta + 16, i));
    const esInsert = /^INSERT/i.test(m[0]);
    if (!(esInsert && puerta > otra && soloElLiteral))
      malas.push(texto.slice(Math.max(0, i - 40), i + 40).replace(/\s+/g, ' '));
  }
  return malas;
}

describe('C-LIBRO-UNA-PIEZA: el libro tiene una sola puerta', () => {
  it('ningún archivo del servidor escribe en el libro sin pasar por escribirEnLibro', () => {
    const sueltas: string[] = [];
    for (const f of archivos(RAIZ)) {
      const rel = relative(RAIZ, f);
      if (rel in PERMITIDOS) continue;
      for (const x of escriturasSueltas(readFileSync(f, 'utf8'))) sueltas.push(`${rel}: ${x}`);
    }
    expect(sueltas).toEqual([]);
  });

  it('el detector ve las escrituras sueltas y deja pasar las de la puerta', () => {
    expect(
      escriturasSueltas("db.prepare(`INSERT OR IGNORE INTO libro (id) VALUES (?)`).bind('x')"),
    ).toHaveLength(1);
    expect(escriturasSueltas("db.prepare('UPDATE libro SET monto = 0')")).toHaveLength(1);
    expect(escriturasSueltas('`DELETE FROM libro WHERE id = ?`')).toHaveLength(1);
    expect(
      escriturasSueltas('escribirEnLibro(db, `INSERT OR IGNORE INTO libro (id) VALUES (?)`)'),
    ).toEqual([]);
    // Una puerta lejana no tapa una escritura suelta que viene después.
    expect(
      escriturasSueltas(
        "escribirEnLibro(db, `INSERT INTO libro (id) VALUES (?)`); db.prepare(`INSERT INTO libro (id) VALUES ('y')`)",
      ),
    ).toHaveLength(1);
    // Las demás tablas con nombre parecido no cuentan.
    expect(escriturasSueltas("db.prepare('INSERT INTO libro_agente (id) VALUES (1)')")).toEqual([]);
  });

  it('la puerta solo agrega filas: nunca cambia, borra ni mete dos sentencias', async () => {
    const db = crearBasePruebas();
    expect(() => escribirEnLibro(db, 'UPDATE libro SET monto = 0')).toThrow(/solo se agregan/);
    expect(() => escribirEnLibro(db, 'DELETE FROM libro')).toThrow(/solo se agregan/);
    expect(() =>
      escribirEnLibro(db, 'INSERT INTO libro (id) VALUES (1); DELETE FROM libro'),
    ).toThrow(/solo se agregan/);
    expect(() => escribirEnLibro(db, 'INSERT INTO movimientos (id) VALUES (1)')).toThrow(
      /solo se agregan/,
    );
    expect(
      escribirEnLibro(
        db,
        'INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ),
    ).toBeTruthy();
  });
});

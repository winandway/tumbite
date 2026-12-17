import { describe, expect, it } from 'vitest';
import { LIMITES_D1, LIKE_MAX_BYTES_D1, bytesUtf8, patronLike } from './limitesD1';
import { crearBasePruebas } from './pruebas/d1';

/**
 * C-LIMITES-D1 (16 dic 2026): la base de pruebas rechaza lo mismo que Cloudflare D1, con su mismo
 * mensaje. Cada tope se midió en producción con una lectura de constantes (sin tocar tablas): justo
 * en el tope pasa, uno más falla. Sin esto, una consulta que D1 rechaza pasa todas las pruebas.
 */
const lista = (n: number, pieza: (i: number) => string, junta: string) =>
  Array.from({ length: n }, (_, i) => pieza(i + 1)).join(junta);

describe('C-LIMITES-D1 · la base de pruebas tiene los topes de D1', () => {
  const casos: { tope: string; enElTope: string; pasado: string; mensaje: string | RegExp }[] = [
    {
      tope: 'partes de una unión',
      enElTope: lista(LIMITES_D1.compoundSelect, (i) => `SELECT ${i} AS n`, ' UNION ALL '),
      pasado: lista(LIMITES_D1.compoundSelect + 1, (i) => `SELECT ${i} AS n`, ' UNION ALL '),
      mensaje: 'too many terms in compound SELECT',
    },
    {
      tope: 'columnas de un resultado',
      enElTope: `SELECT ${lista(LIMITES_D1.column, (i) => `${i} AS c${i}`, ', ')}`,
      pasado: `SELECT ${lista(LIMITES_D1.column + 1, (i) => `${i} AS c${i}`, ', ')}`,
      mensaje: 'too many columns in result set',
    },
    {
      tope: 'argumentos de una función',
      enElTope: `SELECT max(${lista(LIMITES_D1.functionArg, String, ', ')}) AS m`,
      pasado: `SELECT max(${lista(LIMITES_D1.functionArg + 1, String, ', ')}) AS m`,
      mensaje: 'too many arguments on function max',
    },
    {
      tope: 'largo de un patrón LIKE',
      enElTope: `SELECT 'hola' LIKE '%${'a'.repeat(LIMITES_D1.likePatternLength - 2)}%' AS x`,
      pasado: `SELECT 'hola' LIKE '%${'a'.repeat(LIMITES_D1.likePatternLength - 1)}%' AS x`,
      mensaje: 'LIKE or GLOB pattern too complex',
    },
    {
      tope: 'largo de una sentencia',
      enElTope: `SELECT length('${'a'.repeat(LIMITES_D1.sqlLength - 30)}') AS n`,
      pasado: `SELECT length('${'a'.repeat(LIMITES_D1.sqlLength)}') AS n`,
      // D1 dice «statement too long» y el SQLite de Node «string or blob too big»: los dos son
      // SQLITE_TOOBIG, el mismo error con otro texto.
      mensaje: /statement too long|string or blob too big/,
    },
  ];

  for (const caso of casos)
    it(`${caso.tope}: en el tope pasa y uno más falla, como en producción`, async () => {
      const db = crearBasePruebas();
      await expect(db.prepare(caso.enElTope).first()).resolves.toBeTruthy();
      await expect(db.prepare(caso.pasado).first()).rejects.toThrow(caso.mensaje);
    });

  it('un patrón LIKE largo que llega como parámetro también falla (como el de una búsqueda)', async () => {
    const db = crearBasePruebas();
    const largo = `%${'b'.repeat(LIKE_MAX_BYTES_D1)}%`;
    await expect(db.prepare("SELECT 'x' LIKE ? AS x").bind(largo).first()).rejects.toThrow(
      'LIKE or GLOB pattern too complex',
    );
  });
});

describe('C-LIMITES-D1 · patronLike arma un patrón que siempre cabe', () => {
  it('un texto corto queda entero, con sus comodines escapados', () => {
    expect(patronLike('50% de_descuento', 'contiene')).toBe('%50\\% de\\_descuento%');
    expect(patronLike('pizza', 'empieza')).toBe('pizza%');
    expect(patronLike('4121234567', 'termina', { escapar: false })).toBe('%4121234567');
  });

  it('un texto largo se recorta a 50 bytes sin partir una letra con acento ni un escape', () => {
    const texto = `${'Pizza de jamón y piña '.repeat(5)}100%_`;
    for (const forma of ['contiene', 'empieza', 'termina'] as const) {
      const p = patronLike(texto, forma);
      expect(bytesUtf8(p)).toBeLessThanOrEqual(LIKE_MAX_BYTES_D1);
      expect(p).not.toContain('�');
      // Nunca queda una barra suelta al final de lo escrito (rompería el escape).
      const sinComodin = p.replace(/%$/, '');
      expect((sinComodin.length - sinComodin.replace(/\\+$/, '').length) % 2).toBe(0);
    }
    expect(patronLike(texto, 'contiene').startsWith('%Pizza de jamón')).toBe(true);
    // «termina» se queda con el final: es lo que tiene que coincidir.
    expect(patronLike(texto, 'termina').endsWith('100\\%\\_')).toBe(true);
  });

  it('en la base de pruebas un patrón recortado se usa sin error y sigue encontrando', async () => {
    const db = crearBasePruebas();
    const nombre = 'Pizza familiar de jamón, piña, tocineta, champiñones y doble queso';
    const buscado = 'Pizza familiar de jamón, piña, tocineta, champiñones y doble';
    const fila = await db
      .prepare("SELECT ? LIKE ? ESCAPE '\\' AS x")
      .bind(nombre, patronLike(buscado, 'contiene'))
      .first<{ x: number }>();
    expect(fila?.x).toBe(1);
  });
});

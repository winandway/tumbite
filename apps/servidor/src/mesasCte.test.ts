import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { pidioSoloPersonas } from './camila/atencionPersonas';
import { bandeja, encolar, vigente } from './consultaRevision';
import { LIMITES_D1, MESAS_CTE_MAX } from './limitesD1';
import { mundo } from './pruebas/ayuda';
import { crearBasePruebas } from './pruebas/d1';
import { mesasDeSql } from './pruebas/mesasCte';

/**
 * C-MESAS-CTE (26 dic 2026): el SQLite de la nube (3.54.1, Node 24.24) rechaza una consulta cuando lleva cien mesas
 * abiertas al resolver un nombre de su WITH; el de la Mac (3.51.3, Node 24.15) la acepta. Setenta y ocho errores en
 * la nube y ninguno aquí. La base de pruebas cuenta las mesas igual que ese SQLite y rechaza antes de llegar.
 */
const BASE = { vistas: new Map<string, string>(), indices: new Map<string, number>() };
/** Un WITH que se usa `veces`: cada uso abre su mesa y copia la de adentro (dos por uso). */
const repetida = (veces: number) =>
  `WITH a(x) AS (SELECT name FROM sqlite_master) SELECT ${Array.from({ length: veces }, () => '(SELECT COUNT(*) FROM a)').join(' + ')} AS n`;
/** La forma que falló: tres nombres que se usan varias veces entre sí. Con cuatro niveles pasa de cien. */
const COMO_ERA = `WITH filas(i, c) AS (SELECT key, value FROM json_each('[]')),
  base(i, id) AS (SELECT i, c FROM filas UNION SELECT f.i, s.id FROM filas f JOIN camila_personas s ON s.id = f.c
    UNION SELECT f.i, u.id FROM filas f JOIN usuarios u ON u.correo = f.c
    UNION SELECT f.i, u.id FROM filas f JOIN camila_personas s ON s.id = f.c JOIN usuarios u ON u.correo = s.correo),
  cuentas(i, id) AS (SELECT i, id FROM base UNION SELECT b.i, o.id FROM base b JOIN usuarios u ON u.id = b.id JOIN usuarios o ON o.id = u.id),
  fichas(i, id) AS (SELECT i, c FROM filas UNION SELECT c.i, p.id FROM cuentas c JOIN camila_personas p ON p.usuario_id = c.id
    UNION SELECT f.i, p.id FROM filas f JOIN camila_personas p ON p.correo = f.c
    UNION SELECT c.i, p.id FROM cuentas c JOIN usuarios u ON u.id = c.id JOIN camila_personas p ON p.correo = u.correo
    UNION SELECT c.i, p.id FROM cuentas c JOIN usuarios u ON u.id = c.id JOIN camila_personas p ON p.telefono = u.telefono)
  SELECT id FROM fichas`;

describe('C-MESAS-CTE', () => {
  it('cuenta las mesas como SQLite 3.54.1: cada uso de un nombre copia las suyas', () => {
    const cuenta = (sql: string, base = BASE) => mesasDeSql(sql, base);
    expect(cuenta('SELECT * FROM a JOIN b ON b.x = a.x')).toBe(0);
    expect(cuenta('WITH a AS (SELECT 1 FROM t) SELECT * FROM a')).toBe(1);
    expect(cuenta('WITH a AS (SELECT 1 FROM t, u) SELECT * FROM a x, a y')).toBe(4);
    expect(cuenta(repetida(10))).toBe(19);
    // Un CTE recursivo no se copia a sí mismo sin fin; un texto o un comentario con «from» no cuentan.
    expect(
      cuenta(
        "WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM n) SELECT ' from n' FROM n -- from n",
      ),
    ).toBe(1);
    // Escribir abre además una mesa por índice, y una vista abre las suyas.
    const base = { vistas: new Map([['v', 'SELECT 1 FROM t, u']]), indices: new Map([['t', 5]]) };
    expect(cuenta('WITH a AS (SELECT 1 FROM z) SELECT * FROM v, a', base)).toBe(4);
    expect(
      cuenta('UPDATE t SET x = 1 WHERE id IN (WITH a AS (SELECT 1 FROM z) SELECT * FROM a)', base),
    ).toBe(7);
    expect(
      cuenta('DELETE FROM t WHERE id IN (WITH a AS (SELECT 1 FROM z) SELECT * FROM a)', base),
    ).toBe(7);
  });

  it('la consulta que falló en la nube falla también en la base de pruebas, con el mismo mensaje', () => {
    const DB = crearBasePruebas();
    const sql = `UPDATE camila_personas SET humano_id = NULL WHERE id IN (${COMO_ERA})`;
    expect(() => DB.prepare(sql)).toThrow('VIEWs and/or subqueries nested too deep');
  });

  it('las consultas que buscan todas las fichas de una persona quedan con aire', () => {
    for (const sql of [bandeja, encolar, vigente])
      expect(mesasDeSql(sql, BASE)).toBeLessThanOrEqual(MESAS_CTE_MAX);
  });

  // La marca de «solo personas» se encuentra por cada camino por separado, y nunca por un dato sin confirmar.
  it.each([
    [
      'de la cuenta a la ficha de su correo',
      { usuario_id: 'ana' },
      "correo = 'ana@ejemplo.com'",
      'correo_confirmado_en',
    ],
    [
      'de la cuenta a la ficha de su celular',
      { usuario_id: 'ana' },
      "telefono = '+13135550123'",
      'telefono_verificado_en',
    ],
    [
      'de una ficha, por su correo, a la cuenta',
      { id: 'otra', usuario_id: null },
      "usuario_id = 'ana'",
      'correo_confirmado_en',
    ],
    [
      'del correo de un ticket a la cuenta',
      { usuario_id: null, correo: 'ana@ejemplo.com' },
      "usuario_id = 'ana'",
      'correo_confirmado_en',
    ],
  ])('%s', async (_, quien, marcada, confirma) => {
    const m = mundo();
    const ana = await m.cuenta('cliente', 'Ana Marca');
    const correr = (sql: string) => m.DB.prepare(sql.replaceAll("'ana'", `'${ana.id}'`)).run();
    await correr(
      `UPDATE usuarios SET correo_canonico = 'ana@ejemplo.com', correo_confirmado_en = datetime('now'),
         telefono_canonico = '+13135550123', telefono_verificado_en = datetime('now') WHERE id = 'ana'`,
    );
    await correr('DELETE FROM camila_personas');
    await correr(
      "INSERT INTO camila_personas (id, humano_hasta) VALUES ('marcada', '9999-12-31 23:59:59')",
    );
    await correr(`UPDATE camila_personas SET ${marcada} WHERE id = 'marcada'`);
    if ('id' in quien)
      await correr("INSERT INTO camila_personas (id, correo) VALUES ('otra', 'ana@ejemplo.com')");
    const suya = { ...quien, usuario_id: quien.usuario_id ? ana.id : null };
    expect(await pidioSoloPersonas(m.DB, suya)).toBe(true);
    await correr(`UPDATE usuarios SET ${confirma} = NULL WHERE id = 'ana'`);
    expect(await pidioSoloPersonas(m.DB, suya)).toBe(false);
  });

  // Corre donde está ese SQLite (la nube): si el motor deja de contar así, la cuenta de arriba se corrige.
  const db = new DatabaseSync(':memory:');
  const { v } = db.prepare('SELECT sqlite_version() AS v').get() as { v: string };
  it.runIf(v.startsWith('3.54.'))('el SQLite 3.54 de verdad corta donde dice la cuenta', () => {
    db.limits.exprDepth = LIMITES_D1.exprDepth;
    const pasa = repetida(45);
    const corta = repetida(55);
    expect(mesasDeSql(pasa, BASE)).toBe(89);
    expect(mesasDeSql(corta, BASE)).toBe(109);
    expect(() => db.prepare(pasa).get()).not.toThrow();
    expect(() => db.prepare(corta).get()).toThrow('nested too deep');
  });
});

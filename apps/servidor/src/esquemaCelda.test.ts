import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { conSiNoExiste, copiarEsquemaDeLaCentral } from './esquemaCelda';
import { crearBasePruebas } from './pruebas/d1';

/**
 * C-ESQUEMA-POR-BASE: una base de estado recién creada llega vacía (la plataforma corre schema.sql
 * solo en la principal). Comprobado en ROJO: sin copiar la estructura, la base del estado tiene cero
 * tablas y la mudanza no tendría dónde escribir.
 */
const vacia = () => crearBasePruebas(join(mkdtempSync(join(tmpdir(), 'celda-')), 'vacia.db'));
const cuantas = async (db: D1Database) =>
  (
    await db
      .prepare(
        `SELECT type, count(*) AS n FROM sqlite_master
          WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' GROUP BY type ORDER BY type`,
      )
      .all<{ type: string; n: number }>()
  ).results;

describe('C-ESQUEMA-POR-BASE: la base del estado recibe la estructura exacta de la central', () => {
  it('de cero tablas a las mismas tablas, índices y disparadores; repetirlo no hace nada', async () => {
    const central = crearBasePruebas();
    const estado = vacia();
    expect(await cuantas(estado)).toEqual([]);
    const hecho = await copiarEsquemaDeLaCentral(central, estado);
    expect(hecho.tablas).toBeGreaterThan(100);
    expect(await cuantas(estado)).toEqual(await cuantas(central));
    // Se puede escribir en ella como en la central.
    await estado.prepare("INSERT INTO config (clave, valor) VALUES ('prueba', 'si')").run();
    expect(await copiarEsquemaDeLaCentral(central, estado)).toEqual({
      tablas: 0,
      indices: 0,
      disparadores: 0,
    });
    const fila = await estado
      .prepare("SELECT valor FROM config WHERE clave = 'prueba'")
      .first<{ valor: string }>();
    expect(fila?.valor).toBe('si');
  });

  it('agrega «IF NOT EXISTS» sin duplicarlo', () => {
    expect(conSiNoExiste('CREATE TABLE a (x)')).toBe('CREATE TABLE IF NOT EXISTS a (x)');
    expect(conSiNoExiste('create unique index b on a(x)')).toBe(
      'CREATE UNIQUE INDEX IF NOT EXISTS b on a(x)',
    );
    expect(conSiNoExiste('CREATE TABLE IF NOT EXISTS a (x)')).toBe(
      'CREATE TABLE IF NOT EXISTS a (x)',
    );
    expect(conSiNoExiste('CREATE TRIGGER t AFTER INSERT ON a BEGIN SELECT 1; END')).toBe(
      'CREATE TRIGGER IF NOT EXISTS t AFTER INSERT ON a BEGIN SELECT 1; END',
    );
  });
});

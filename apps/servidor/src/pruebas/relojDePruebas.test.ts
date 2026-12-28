import { describe, expect, it } from 'vitest';
import { crearBasePruebas, pararRelojDeLaBase } from './d1';

/** C-RELOJ-DE-PRUEBAS (27 dic 2026): una prueba con horas no depende de la hora a la que corre. */
describe('C-RELOJ-DE-PRUEBAS: la base de pruebas con la hora parada', () => {
  const uno = async (db: D1Database, expresion: string) =>
    (await db.prepare(`SELECT ${expresion} AS r`).first<{ r: unknown }>())?.r;

  it('«now» es el instante pedido, con sus modificadores, sin fecha y en los valores por defecto', async () => {
    const db = crearBasePruebas();
    pararRelojDeLaBase(db, new Date('2026-12-28T00:00:49.000Z'));
    expect(await uno(db, "datetime('now')")).toBe('2026-12-28 00:00:49');
    expect(await uno(db, "datetime('now', '-10 minutes')")).toBe('2026-12-27 23:50:49');
    expect(await uno(db, "date('now')")).toBe('2026-12-28');
    expect(await uno(db, 'date()')).toBe('2026-12-28');
    expect(await uno(db, "strftime('%H:%M', 'now')")).toBe('00:00');
    expect(await uno(db, "datetime('2026-01-01', '+1 day')")).toBe('2026-01-02 00:00:00');
    expect(await uno(db, 'datetime(NULL)')).toBeNull();
    // Entero, como en SQLite: la división entre enteros no da decimales.
    expect(await uno(db, "(unixepoch('now') - unixepoch('now', '-90 seconds')) / 60")).toBe(1);
    await db.exec("CREATE TABLE hora (id INTEGER, en TEXT DEFAULT (datetime('now')))");
    await db.prepare('INSERT INTO hora (id) VALUES (1)').run();
    expect(await db.prepare('SELECT en FROM hora').first('en')).toBe('2026-12-28 00:00:49');
  });

  it('por qué hace falta: en el primer minuto del día no existe un «hace diez minutos, pero hoy»', async () => {
    const db = crearBasePruebas();
    const recortado =
      "MAX(datetime('now', 'start of day'), datetime('now', '-10 minutes')) > datetime('now', '-60 seconds')";
    pararRelojDeLaBase(db, new Date('2026-12-28T00:00:49.000Z'));
    expect(await uno(db, recortado)).toBe(1);
    pararRelojDeLaBase(db, new Date('2026-12-28T12:00:00.000Z'));
    expect(await uno(db, recortado)).toBe(0);
  });

  it('una base que no salió de aquí se dice claro', () => {
    expect(() => pararRelojDeLaBase({} as D1Database, new Date())).toThrow(/crearBasePruebas/);
  });
});

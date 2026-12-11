/**
 * C-UBICACIONES-SIN-AUTOINCREMENTO (9 dic 2026, Gerencia; regla de costos «la nube tiene presupuesto de
 * escrituras») — todos los países. `ubicaciones_recientes` es el búfer de dos minutos del GPS del
 * conductor. Nació con `AUTOINCREMENT`: cada punto guardado escribía además la fila del contador interno
 * de SQLite (`sqlite_sequence`). El 8 dic fueron 6.896 puntos y 20.688 filas escritas: tres por punto
 * (la fila, su índice y el contador). Sin `AUTOINCREMENT` la tabla funciona igual (el id sigue subiendo:
 * nunca se borra la fila más nueva) y cada punto escribe dos. El GPS del despacho no cambia: ni cuántos
 * puntos se guardan ni cuáles.
 */
export const UBICACIONES_RECIENTES_DDL = `CREATE TABLE IF NOT EXISTS ubicaciones_recientes (
  id INTEGER PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  precision_m REAL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
)`;

const COLUMNAS = 'id, usuario_id, lat, lng, precision_m, creado_en';

/** ¿La tabla existe y todavía lleva AUTOINCREMENT? */
export function ubicacionesConAutoincremento(sql: string | null): boolean {
  return /AUTOINCREMENT/i.test(sql ?? '');
}

/** Rehace la tabla sin AUTOINCREMENT y sin perder filas (una sola vez; después ya no coincide). */
export async function rehacerUbicacionesRecientes(db: D1Database): Promise<boolean> {
  const f = await db
    .prepare(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'ubicaciones_recientes'",
    )
    .first<{ sql: string }>();
  if (!ubicacionesConAutoincremento(f?.sql ?? null)) return false;
  await db.batch([
    db.prepare('PRAGMA defer_foreign_keys = ON'),
    db.prepare('DROP TABLE IF EXISTS ubicaciones_recientes_nueva'),
    db.prepare(
      UBICACIONES_RECIENTES_DDL.replace(
        'IF NOT EXISTS ubicaciones_recientes',
        'ubicaciones_recientes_nueva',
      ),
    ),
    db.prepare(
      `INSERT INTO ubicaciones_recientes_nueva (${COLUMNAS}) SELECT ${COLUMNAS} FROM ubicaciones_recientes`,
    ),
    db.prepare('DROP TABLE ubicaciones_recientes'),
    db.prepare('ALTER TABLE ubicaciones_recientes_nueva RENAME TO ubicaciones_recientes'),
    db.prepare(
      'CREATE INDEX IF NOT EXISTS ubicaciones_recientes_idx ON ubicaciones_recientes(usuario_id, id)',
    ),
    db.prepare("DELETE FROM sqlite_sequence WHERE name = 'ubicaciones_recientes'"),
  ]);
  console.warn(
    'esquema: ubicaciones_recientes rehecha sin AUTOINCREMENT (C-UBICACIONES-SIN-AUTOINCREMENTO)',
  );
  return true;
}

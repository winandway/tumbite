/**
 * C-TUTORIALES-VIDEO (13 dic 2026) — todos los países. `banners` nació con una lista cerrada de
 * destinos (CHECK) sin video, pantalla ni guía, y sin la app a la que va (todos eran del cliente).
 * SQLite no cambia un CHECK: si la tabla es la vieja, se rehace con la lista nueva y la columna `app`
 * sin perder filas (una sola vez; después ya no coincide). Los banners de antes quedan en el cliente.
 */
export const DESTINOS_BANNER_SQL =
  "'servicio', 'restaurante', 'tienda', 'cupon', 'video', 'pantalla', 'guia'";

export const BANNERS_DDL = `CREATE TABLE IF NOT EXISTS banners (
  id TEXT PRIMARY KEY,
  app TEXT NOT NULL DEFAULT 'cliente' CHECK (app IN ('cliente', 'conductor')),
  lugar TEXT NOT NULL CHECK (lugar IN ('cabecera', 'promociones')),
  estado TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'publicado', 'pausado')),
  imagen TEXT NOT NULL DEFAULT '',
  titulo_es TEXT NOT NULL DEFAULT '',
  titulo_en TEXT NOT NULL DEFAULT '',
  texto_es TEXT NOT NULL DEFAULT '',
  texto_en TEXT NOT NULL DEFAULT '',
  destino_tipo TEXT NOT NULL DEFAULT 'servicio' CHECK (destino_tipo IN (${DESTINOS_BANNER_SQL})),
  destino_valor TEXT NOT NULL DEFAULT '',
  codigo TEXT NOT NULL DEFAULT '',
  zonas TEXT NOT NULL DEFAULT '[]',
  paises TEXT NOT NULL DEFAULT '[]',
  inicio TEXT,
  fin TEXT,
  peso INTEGER NOT NULL DEFAULT 1 CHECK (peso BETWEEN 1 AND 100),
  orden INTEGER NOT NULL DEFAULT 0,
  idea TEXT NOT NULL DEFAULT '',
  creado_por TEXT,
  aprobado_por TEXT,
  aprobado_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
)`;

/** Las columnas de la tabla vieja (todas siguen en la nueva). */
const COLUMNAS =
  'id, lugar, estado, imagen, titulo_es, titulo_en, texto_es, texto_en, destino_tipo, destino_valor, codigo, zonas, paises, inicio, fin, peso, orden, idea, creado_por, aprobado_por, aprobado_en, creado_en, actualizado_en';

/**
 * ¿La tabla existe y todavía no acepta video (la vieja)? La columna `app` pudo llegar antes por
 * COLUMNAS (ALTER): se copia si está, para no perder lo elegido.
 */
export function bannersViejos(sql: string | null): boolean {
  return Boolean(sql) && !String(sql).includes("'video'");
}

export async function rehacerBanners(db: D1Database): Promise<boolean> {
  const f = await db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'banners'")
    .first<{ sql: string }>();
  if (!bannersViejos(f?.sql ?? null)) return false;
  const cols =
    f?.sql.includes(' app ') || f?.sql.includes('\napp ') || /[\s,(]app\s/.test(f?.sql ?? '')
      ? `app, ${COLUMNAS}`
      : COLUMNAS;
  // Nadie apunta a `banners` por llave foránea: se guardan las filas, se rehace y se devuelven.
  await db.batch([
    db.prepare('DROP TABLE IF EXISTS banners_guardados'),
    db.prepare(`CREATE TABLE banners_guardados AS SELECT ${cols} FROM banners`),
    db.prepare('DROP TABLE banners'),
    db.prepare(BANNERS_DDL.replace('IF NOT EXISTS banners', 'banners')),
    db.prepare(`INSERT INTO banners (${cols}) SELECT ${cols} FROM banners_guardados`),
    db.prepare('DROP TABLE banners_guardados'),
  ]);
  console.warn('esquema: banners rehecha con video, pantalla, guía y app (C-TUTORIALES-VIDEO)');
  return true;
}

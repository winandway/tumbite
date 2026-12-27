/**
 * C-FLEX-MODERACION (22 dic 2026) — todos los países. `reportes_contenido` y `contenido_oculto`
 * nacieron con una lista cerrada de tipos (CHECK) que no conocía el chat del paquete de Flex, y la
 * política de contenido de usuarios de Google Play exige reportar y bloquear en todo chat entre dos
 * personas. SQLite no cambia un CHECK: si la tabla es la vieja, se rehace con la lista nueva sin perder
 * filas (una sola vez; después ya no coincide) y con sus mismos índices. Nadie las apunta por llave
 * foránea.
 * C-CAMIONES-CLASIFICADOS (26 dic 2026): lo mismo con el chat de Camiones (`mensaje_camion`, de una
 * carga) y con la nota y la foto del aviso de un camión (`ficha_camion`, de un vehículo).
 */
export const TIPOS_CONTENIDO_SQL =
  "'mensaje_pedido', 'mensaje_viaje', 'mensaje_flex', 'mensaje_camion', 'ficha_camion', 'resena', 'respuesta_resena'";
export const OBJETOS_REPORTE_SQL = "'pedido', 'viaje', 'paquete', 'carga', 'camion'";

export const REPORTES_CONTENIDO_DDL = `CREATE TABLE IF NOT EXISTS reportes_contenido (
  id TEXT PRIMARY KEY,
  tipo TEXT NOT NULL CHECK (tipo IN (${TIPOS_CONTENIDO_SQL})),
  ref TEXT NOT NULL,
  objeto TEXT NOT NULL CHECK (objeto IN (${OBJETOS_REPORTE_SQL})),
  objeto_id TEXT NOT NULL,
  autor_id TEXT,
  reporta_id TEXT,
  motivo TEXT NOT NULL CHECK (motivo IN ('ofensivo', 'acoso', 'spam', 'otro', 'filtro')),
  nota TEXT NOT NULL DEFAULT '',
  texto TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT 'abierto' CHECK (estado IN ('abierto', 'resuelto')),
  accion TEXT CHECK (accion IN ('ocultar', 'publicar', 'avisar', 'suspender', 'descartar')),
  resuelto_por TEXT,
  resuelto_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
)`;

export const CONTENIDO_OCULTO_DDL = `CREATE TABLE IF NOT EXISTS contenido_oculto (
  tipo TEXT NOT NULL CHECK (tipo IN (${TIPOS_CONTENIDO_SQL})),
  ref TEXT NOT NULL,
  motivo TEXT NOT NULL DEFAULT '',
  por TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (tipo, ref)
)`;

/** Los índices de `reportes_contenido` (los mismos de schema.sql): al rehacerla se vuelven a crear. */
export const INDICES_REPORTES = [
  "CREATE UNIQUE INDEX IF NOT EXISTS reportes_contenido_uno ON reportes_contenido(tipo, ref, COALESCE(reporta_id, ''))",
  'CREATE INDEX IF NOT EXISTS reportes_contenido_bandeja ON reportes_contenido(estado, creado_en)',
  'CREATE INDEX IF NOT EXISTS reportes_contenido_quien ON reportes_contenido(reporta_id, creado_en)',
];

const COLUMNAS_REPORTES =
  'id, tipo, ref, objeto, objeto_id, autor_id, reporta_id, motivo, nota, texto, estado, accion, resuelto_por, resuelto_en, creado_en';
const COLUMNAS_OCULTO = 'tipo, ref, motivo, por, creado_en';

/** ¿La tabla existe y todavía no conoce el último tipo agregado, el chat de Camiones (la vieja)? */
export function moderacionVieja(sql: string | null): boolean {
  return Boolean(sql) && !String(sql).includes("'mensaje_camion'");
}

async function rehacerUna(
  db: D1Database,
  tabla: 'reportes_contenido' | 'contenido_oculto',
  ddl: string,
  columnas: string,
  indices: string[],
): Promise<boolean> {
  const f = await db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?")
    .bind(tabla)
    .first<{ sql: string }>();
  if (!moderacionVieja(f?.sql ?? null)) return false;
  const guardadas = `${tabla}_guardadas`;
  await db.batch([
    db.prepare(`DROP TABLE IF EXISTS ${guardadas}`),
    db.prepare(`CREATE TABLE ${guardadas} AS SELECT ${columnas} FROM ${tabla}`),
    db.prepare(`DROP TABLE ${tabla}`),
    db.prepare(ddl.replace(`IF NOT EXISTS ${tabla}`, tabla)),
    db.prepare(`INSERT INTO ${tabla} (${columnas}) SELECT ${columnas} FROM ${guardadas}`),
    db.prepare(`DROP TABLE ${guardadas}`),
    ...indices.map((sql) => db.prepare(sql)),
  ]);
  console.warn(
    `esquema: ${tabla} rehecha con los tipos de contenido nuevos (C-CAMIONES-CLASIFICADOS)`,
  );
  return true;
}

export async function rehacerModeracion(
  db: D1Database,
): Promise<{ reportes: boolean; oculto: boolean }> {
  const reportes = await rehacerUna(
    db,
    'reportes_contenido',
    REPORTES_CONTENIDO_DDL,
    COLUMNAS_REPORTES,
    INDICES_REPORTES,
  );
  const oculto = await rehacerUna(
    db,
    'contenido_oculto',
    CONTENIDO_OCULTO_DDL,
    COLUMNAS_OCULTO,
    [],
  );
  return { reportes, oculto };
}

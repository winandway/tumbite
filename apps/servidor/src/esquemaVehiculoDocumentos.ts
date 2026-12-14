/**
 * C-CARGA-REFRIGERADA (13 dic 2026) — todos los países. `vehiculo_documentos` nació con una lista
 * cerrada de tipos (CHECK). El camión refrigerado sube además la foto de su equipo de frío y el
 * permiso sanitario del vehículo. SQLite no cambia un CHECK: si la tabla es la vieja, se rehace con la
 * lista nueva sin perder filas ni columnas (una sola vez; después ya no coincide).
 *
 * La tabla nueva sale del SQL que la base ya tiene (con todas las columnas que se le sumaron), solo con
 * la lista cambiada; sus índices y disparadores se leen antes y se vuelven a crear en la misma tanda.
 * NUNCA con «ALTER TABLE … RENAME»: el disparador `vehiculos_aprobar_exige_documentos` (de otra tabla)
 * lee esta, y SQLite rechaza el cambio de nombre mientras no exista («no such table», visto en rojo).
 * Por eso las filas se copian aparte, la tabla se crea con su nombre de siempre y vuelven.
 */
export const TIPOS_DOCUMENTO_VEHICULO = [
  'registro',
  'seguro',
  'seguro_pasajeros',
  'inspeccion',
  'foto_frente',
  'foto_lado',
  'foto_placa',
  'foto_interior',
  // C-CARGA-REFRIGERADA: la unidad de frío por fuera y el permiso sanitario del vehículo.
  'foto_equipo_frio',
  'permiso_sanitario',
] as const;

const LISTA = TIPOS_DOCUMENTO_VEHICULO.map((t) => `'${t}'`).join(', ');

/** ¿La tabla existe y todavía no acepta los papeles del refrigerado? */
export function vehiculoDocumentosViejos(sql: string | null): boolean {
  return Boolean(sql) && !String(sql).includes("'permiso_sanitario'");
}

/** El SQL de la tabla con la lista de tipos al día (el resto, igual). */
export function conListaNueva(sql: string, nombre: string): string {
  const conLista = sql.replace(
    /CHECK\s*\(\s*tipo\s+IN\s*\([^)]*\)\s*\)/,
    `CHECK (tipo IN (${LISTA}))`,
  );
  // La cabecera se arma de nuevo: todo lo que va desde el primer paréntesis (las columnas) se queda.
  return `CREATE TABLE ${nombre} ${conLista.slice(conLista.indexOf('('))}`;
}

export async function rehacerVehiculoDocumentos(db: D1Database): Promise<boolean> {
  const f = await db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'vehiculo_documentos'")
    .first<{ sql: string }>();
  if (!f || !vehiculoDocumentosViejos(f.sql)) return false;
  const nueva = conListaNueva(f.sql, 'vehiculo_documentos');
  if (!nueva.includes("'permiso_sanitario'")) {
    console.error('esquema: vehiculo_documentos sin lista de tipos reconocible; no se rehace');
    return false;
  }
  const { results: anexos } = await db
    .prepare(
      `SELECT sql FROM sqlite_master
        WHERE tbl_name = 'vehiculo_documentos' AND type IN ('index', 'trigger') AND sql IS NOT NULL`,
    )
    .all<{ sql: string }>();
  await db.batch([
    db.prepare('PRAGMA defer_foreign_keys = ON'),
    db.prepare('DROP TABLE IF EXISTS vehiculo_documentos_copia'),
    db.prepare('CREATE TABLE vehiculo_documentos_copia AS SELECT * FROM vehiculo_documentos'),
    db.prepare('DROP TABLE vehiculo_documentos'),
    db.prepare(nueva),
    db.prepare('INSERT INTO vehiculo_documentos SELECT * FROM vehiculo_documentos_copia'),
    db.prepare('DROP TABLE vehiculo_documentos_copia'),
    ...anexos.map((a) => db.prepare(a.sql)),
  ]);
  console.warn(
    'esquema: vehiculo_documentos rehecha con los papeles del camión refrigerado (C-CARGA-REFRIGERADA)',
  );
  return true;
}

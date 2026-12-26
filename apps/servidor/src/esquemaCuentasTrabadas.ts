import { MOTIVOS_TRABADA } from '@tumbite/compartido';

/**
 * C-VEHICULO-SIN-FOTOS (26 dic 2026) — todos los países. `cuentas_trabadas` nació con una lista
 * cerrada de motivos (CHECK). «Vehículo sin fotos» es un motivo nuevo y SQLite no cambia un CHECK: si
 * la tabla es la vieja, se rehace con la lista nueva sin perder filas ni columnas (una sola vez;
 * después ya no coincide).
 *
 * CUIDADO con `contactos_seguimiento_zona`: referencia a esta tabla con ON DELETE CASCADE, y al
 * soltar la tabla SQLite borra sus filas (los contactos que anotó cada Gerente de Zona). Por eso los
 * contactos se copian aparte ANTES y vuelven después, en la misma tanda: o pasa todo o no pasa nada.
 * Los ids de los incidentes no cambian, así que cada contacto vuelve a su incidente.
 *
 * Qué NO tocar: el orden de la tanda (copiar las dos, soltar, crear, devolver las dos) ni el
 * `INSERT OR IGNORE` de los contactos (si el motor no los borró, siguen ahí y no se duplican).
 */
const LISTA = MOTIVOS_TRABADA.map((m) => `'${m}'`).join(', ');

/** ¿La tabla existe y le falta algún motivo de la lista de hoy? (vale para el próximo motivo nuevo). */
export function cuentasTrabadasViejas(sql: string | null): boolean {
  return Boolean(sql) && !MOTIVOS_TRABADA.every((m) => String(sql).includes(`'${m}'`));
}

/** El SQL de la tabla con la lista de motivos al día (el resto, igual). */
export function conMotivosNuevos(sql: string): string {
  const conLista = sql.replace(
    /CHECK\s*\(\s*motivo\s+IN\s*\([^)]*\)\s*\)/,
    `CHECK (motivo IN (${LISTA}))`,
  );
  return `CREATE TABLE cuentas_trabadas ${conLista.slice(conLista.indexOf('('))}`;
}

export async function rehacerCuentasTrabadas(db: D1Database): Promise<boolean> {
  const f = await db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'cuentas_trabadas'")
    .first<{ sql: string }>();
  if (!f || !cuentasTrabadasViejas(f.sql)) return false;
  const nueva = conMotivosNuevos(f.sql);
  if (cuentasTrabadasViejas(nueva)) {
    console.error('esquema: cuentas_trabadas sin lista de motivos reconocible; no se rehace');
    return false;
  }
  const { results: anexos } = await db
    .prepare(
      `SELECT sql FROM sqlite_master
        WHERE tbl_name = 'cuentas_trabadas' AND type IN ('index', 'trigger') AND sql IS NOT NULL`,
    )
    .all<{ sql: string }>();
  const hayContactos = Boolean(
    await db
      .prepare(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'contactos_seguimiento_zona'",
      )
      .first(),
  );
  await db.batch([
    db.prepare('PRAGMA defer_foreign_keys = ON'),
    db.prepare('DROP TABLE IF EXISTS cuentas_trabadas_copia'),
    db.prepare('DROP TABLE IF EXISTS contactos_seguimiento_zona_copia'),
    db.prepare('CREATE TABLE cuentas_trabadas_copia AS SELECT * FROM cuentas_trabadas'),
    ...(hayContactos
      ? [
          db.prepare(
            'CREATE TABLE contactos_seguimiento_zona_copia AS SELECT * FROM contactos_seguimiento_zona',
          ),
        ]
      : []),
    db.prepare('DROP TABLE cuentas_trabadas'),
    db.prepare(nueva),
    db.prepare('INSERT INTO cuentas_trabadas SELECT * FROM cuentas_trabadas_copia'),
    ...(hayContactos
      ? [
          db.prepare(
            'INSERT OR IGNORE INTO contactos_seguimiento_zona SELECT * FROM contactos_seguimiento_zona_copia',
          ),
          db.prepare('DROP TABLE contactos_seguimiento_zona_copia'),
        ]
      : []),
    db.prepare('DROP TABLE cuentas_trabadas_copia'),
    ...anexos.map((a) => db.prepare(a.sql)),
  ]);
  console.warn(
    'esquema: cuentas_trabadas rehecha con el motivo «vehículo sin fotos» (C-VEHICULO-SIN-FOTOS)',
  );
  return true;
}

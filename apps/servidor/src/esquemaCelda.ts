/**
 * C-ESQUEMA-POR-BASE (16 dic 2026, plan territorial V4.1: «automatizar mantenimiento, esquema,
 * respaldos y supervisión de todas las bases») — todos los países · servidor.
 *
 * YaDominios Cloud corre `schema.sql` solo en la base principal. Una base de estado recién creada
 * (crear_base) llega VACÍA: cero tablas. Esta pieza le copia la estructura EXACTA de la central
 * (tablas, después índices, después disparadores), con «IF NOT EXISTS»: se puede repetir sin daño y
 * nunca borra ni cambia lo que ya existe. Las columnas que falten las pone después `asegurarEsquema`.
 * No copia datos: eso es la mudanza o la réplica de lo global.
 */
const TIPOS = ['table', 'index', 'trigger'] as const;
const POR_LOTE = 40;

/** «CREATE TABLE x» → «CREATE TABLE IF NOT EXISTS x» (lo mismo con índices y disparadores). */
export function conSiNoExiste(sql: string): string {
  return sql.replace(
    /^\s*CREATE\s+(UNIQUE\s+INDEX|INDEX|TABLE|TRIGGER)\s+(?!IF\s+NOT\s+EXISTS)/i,
    (_m, tipo: string) => `CREATE ${tipo.toUpperCase().replace(/\s+/g, ' ')} IF NOT EXISTS `,
  );
}

/** Copia a `destino` la estructura de `central` que le falte. Devuelve cuántas piezas se crearon. */
export async function copiarEsquemaDeLaCentral(
  central: D1Database,
  destino: D1Database,
  /**
   * Qué piezas. La mudanza copia primero las tablas, después pone las columnas que falten
   * (`asegurarEsquema`) y al final índices y disparadores, que pueden nombrar esas columnas.
   */
  tipos: readonly (typeof TIPOS)[number][] = TIPOS,
): Promise<{ tablas: number; indices: number; disparadores: number }> {
  const leer = async (db: D1Database) =>
    (
      await db
        .prepare(
          `SELECT type, name, sql FROM sqlite_master
            WHERE type IN ('table', 'index', 'trigger') AND sql IS NOT NULL
              AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name NOT LIKE 'd1_%'`,
        )
        .all<{ type: (typeof TIPOS)[number]; name: string; sql: string }>()
    ).results;
  const [deLaCentral, yaHay] = await Promise.all([leer(central), leer(destino)]);
  const existen = new Set(yaHay.map((x) => `${x.type}:${x.name}`));
  const cuenta = { tablas: 0, indices: 0, disparadores: 0 };
  for (const tipo of TIPOS) {
    if (!tipos.includes(tipo)) continue;
    const faltan = deLaCentral.filter(
      (x) => x.type === tipo && !existen.has(`${x.type}:${x.name}`),
    );
    for (let i = 0; i < faltan.length; i += POR_LOTE)
      await destino.batch(
        faltan.slice(i, i + POR_LOTE).map((x) => destino.prepare(conSiNoExiste(x.sql))),
      );
    if (tipo === 'table') cuenta.tablas = faltan.length;
    else if (tipo === 'index') cuenta.indices = faltan.length;
    else cuenta.disparadores = faltan.length;
  }
  return cuenta;
}

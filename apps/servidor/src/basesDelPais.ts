import type { Env } from './env';

/**
 * C-CASOS-DESDE-EL-ESTADO (1 ene 2027, antes de mudar Carabobo) — todos los países. Lo que lleva UN número
 * en toda la empresa (los casos de soporte, sus códigos) vive en la central, pero la cuenta, el cargo y
 * los viajes de esa persona viven en la base de SU estado. Estas dos piezas dicen qué base preguntar a
 * quien solo tiene una base en la mano. Con los estados apagados devuelven la misma base: producción
 * idéntica a hoy.
 */
const ENTORNO = new WeakMap<D1Database, Env>();

/** La entrada anota de qué entorno salió cada base que entrega a la app. */
export function anotarEntorno(db: D1Database | undefined, env: Env): void {
  if (db) ENTORNO.set(db, env);
}

async function piezas(db: D1Database) {
  const env = ENTORNO.get(db);
  if (!env?.CELDAS_ENCENDIDAS) return null;
  const c = await import('./celdas');
  const encendidas = c.listaEncendidas(env);
  return encendidas.length ? { ...c, env, encendidas, central: c.baseCentral(env) ?? db } : null;
}

/** La base donde viven las cuentas de una zona: la de su estado si está encendido; si no, la central. */
export async function baseDeLaZona(db: D1Database, zonaId: string | null): Promise<D1Database> {
  const p = await piezas(db);
  if (!p) return db;
  const env = { ...p.env, DB: p.central };
  const celda = zonaId ? await p.celdaDeZonaConCatalogo(env, zonaId) : null;
  return (celda && p.encendidas.includes(celda) && p.baseDeCelda(p.env, celda)) || p.central;
}

/** La central y cada estado encendido. Quien las recorre se salta los reflejos (`!reflejo`). */
export async function todasLasBases(db: D1Database): Promise<D1Database[]> {
  const p = await piezas(db);
  if (!p) return [db];
  return [p.central, ...p.encendidas.flatMap((c) => p.baseDeCelda(p.env, c) ?? [])];
}

/** La base central, desde cualquiera (un caso de soporte se lee y se escribe siempre allí). */
export async function baseDeLosCasos(db: D1Database): Promise<D1Database> {
  return (await piezas(db))?.central ?? db;
}

/**
 * La base donde vive una cuenta: la que tiene su fila de verdad, no un reflejo. Se mira primero la de
 * `zonaId`, si se sabe. Con los estados apagados no lee nada. Si no aparece, la de su zona.
 */
export async function baseDeLaCuenta(
  db: D1Database,
  usuarioId: string,
  zonaId: string | null = null,
): Promise<D1Database> {
  const bases = await todasLasBases(db);
  if (bases.length === 1) return db;
  const primera = await baseDeLaZona(db, zonaId);
  for (const b of new Set([primera, ...bases])) {
    const vive = await b
      .prepare("SELECT 1 AS si FROM usuarios WHERE id = ? AND clave_hash <> '!reflejo'")
      .bind(usuarioId)
      .first();
    if (vive) return b;
  }
  return primera;
}

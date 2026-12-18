import type { Env } from './env';

/**
 * C-TOPES-DE-ENVIO-GLOBALES (18 dic 2026, antes de mudar Carabobo) — todos los países. Lo que se envía a
 * una cuenta (SMS, códigos, avisos por WhatsApp) queda en la base donde vive esa cuenta. Un tope diario
 * de envíos es UNO para toda la plataforma: si cada estado contara solo lo suyo, el presupuesto de SMS
 * del día valdría una vez por base. Estas cuentas leen la central y cada estado encendido.
 * Con los estados apagados, una sola lectura en la base de siempre: producción idéntica a hoy.
 */
export async function basesDeLosTopes(env: Env | undefined, db: D1Database): Promise<D1Database[]> {
  if (!env?.CELDAS_ENCENDIDAS) return [db];
  const { baseCentral, baseDeCelda, listaEncendidas } = await import('./celdas');
  const encendidas = listaEncendidas(env);
  if (!encendidas.length) return [db];
  const central = baseCentral(env) ?? db;
  return [central, ...encendidas.flatMap((c) => baseDeCelda(env, c) ?? [])];
}

/**
 * Las filas de la misma consulta en cada base. La central (la primera) rompe como siempre; un estado
 * que no contesta queda en el registro y no suma (nadie queda trancado por una lectura fallida).
 */
export async function filasEnTodas<T>(
  env: Env | undefined,
  db: D1Database,
  sql: string,
  ...valores: unknown[]
): Promise<T[]> {
  const bases = await basesDeLosTopes(env, db);
  const partes = await Promise.all(
    bases.map(async (b, i) => {
      try {
        const { results } = await b
          .prepare(sql)
          .bind(...valores)
          .all<T>();
        return results ?? [];
      } catch (e) {
        if (i === 0) throw e;
        console.error('topes: un estado no contestó la cuenta del día', String(e));
        return [];
      }
    }),
  );
  return partes.flat();
}

/** La suma de `n` de la misma consulta en cada base (ver `filasEnTodas`). */
export async function contarEnTodas(
  env: Env | undefined,
  db: D1Database,
  sql: string,
  ...valores: unknown[]
): Promise<number> {
  const filas = await filasEnTodas<{ n: number | null }>(env, db, sql, ...valores);
  return filas.reduce((s, f) => s + Number(f.n ?? 0), 0);
}

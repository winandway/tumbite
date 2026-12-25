import { nuevoToken, sha256 } from './cripto';

/**
 * C-ENLACE-CORREO-LIGADO (25 dic 2026; todos los países). La única pieza que sabe cómo nace, cuándo
 * sirve y cuándo se anula un enlace de confirmación de correo.
 *
 * - Cada enlace guarda el correo EXACTO para el que salió (`confirmaciones.correo`) y solo confirma ese.
 *   Antes iba ligado solo a la cuenta: un enlace viejo confirmaba un correo nuevo.
 * - Cambiar el correo (la persona o Soporte) anula los enlaces anteriores de la cuenta.
 * - «Mandar el enlace otra vez» tiene tope diario por cuenta (`origen = 'reenvio'`), para que una sola
 *   cuenta no gaste el cupo de correo de todos. Los enlaces que manda el sistema (registro, cambio de
 *   correo, recordatorios) no cuentan para ese tope.
 */
export const MAX_REENVIOS_CONFIRMACION_DIA = 5;
export const ORIGEN_REENVIO = 'reenvio';

/**
 * Condición de «este enlace es del correo que la cuenta tiene hoy». `c` = confirmaciones, `u` = usuarios.
 * Un enlace de antes de este cambio no guardó su correo: sirve solo si es el último de la cuenta (el
 * último siempre salió para el correo vigente) y se acaba solo, porque vence a los dos días.
 */
export const ENLACE_DE_ESTE_CORREO = `(c.correo = lower(u.correo) OR (c.correo IS NULL AND NOT EXISTS (
  SELECT 1 FROM confirmaciones n WHERE n.usuario_id = c.usuario_id AND n.rowid > c.rowid)))`;

/**
 * Crea el enlace para ese correo y devuelve su token. Con `reenvio`, cuenta para el tope diario de la
 * cuenta y devuelve null si ya lo alcanzó (la reserva es atómica: dos toques a la vez no lo saltan).
 */
export async function crearEnlaceConfirmacion(
  db: D1Database,
  usuarioId: string,
  correo: string,
  reenvio = false,
): Promise<string | null> {
  const token = nuevoToken();
  const r = await db
    .prepare(
      `INSERT INTO confirmaciones (id, usuario_id, expira_en, correo, origen)
       SELECT ?1, ?2, datetime('now', '+2 days'), lower(?3), ?4
        WHERE ?4 IS NULL OR (SELECT COUNT(*) FROM confirmaciones
               WHERE usuario_id = ?2 AND origen = ?4 AND creada_en > datetime('now', '-1 day')) < ?5`,
    )
    .bind(
      await sha256(token),
      usuarioId,
      correo,
      reenvio ? ORIGEN_REENVIO : null,
      MAX_REENVIOS_CONFIRMACION_DIA,
    )
    .run();
  return r.meta.changes ? token : null;
}

/** Al cambiar el correo de una cuenta, sus enlaces anteriores dejan de servir. Va en el mismo lote. */
export function anularEnlacesConfirmacion(db: D1Database, usuarioId: string): D1PreparedStatement {
  return db
    .prepare(
      "UPDATE confirmaciones SET usada_en = datetime('now') WHERE usuario_id = ? AND usada_en IS NULL",
    )
    .bind(usuarioId);
}

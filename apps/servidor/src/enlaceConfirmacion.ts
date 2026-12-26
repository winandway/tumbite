import { nuevoToken, sha256 } from './cripto';

/**
 * C-ENLACE-CORREO-LIGADO (25 dic 2026; todos los países). La única pieza que sabe cómo nace, cuándo
 * sirve y cuándo se anula un enlace de confirmación de correo.
 *
 * - Cada enlace guarda el correo EXACTO para el que salió (`confirmaciones.correo`) y solo confirma ese.
 *   Antes iba ligado solo a la cuenta: un enlace viejo confirmaba un correo nuevo.
 * - Cambiar el correo (la persona o Soporte) anula los enlaces anteriores de la cuenta.
 * - Lo que la persona puede repetir a voluntad lleva tope diario por cuenta, para que una sola cuenta no
 *   gaste el cupo de correo de todos: «Mandar el enlace otra vez» (`origen = 'reenvio'`, también cuando
 *   se lo pide a Camila) y cambiar el correo (`origen = 'cambio'`). Los enlaces que manda el sistema
 *   (registro, recordatorios) no cuentan. Un reenvío que falló no gasta el tope, salvo el aplazado por
 *   cupo, que sí sale después. El cambio de correo cuenta siempre: el cambio se hizo.
 * - `/confirmar` comprueba el correo DENTRO de la misma escritura que confirma: cambiar el correo a la
 *   vez que se abre un enlace viejo no confirma el correo nuevo.
 */
export const MAX_REENVIOS_CONFIRMACION_DIA = 5;
/** Cambios de correo por cuenta en 24 horas: cada cambio manda un correo a una dirección nueva. */
export const MAX_CAMBIOS_CORREO_DIA = 5;
export const ORIGEN_REENVIO = 'reenvio';
export const ORIGEN_CAMBIO = 'cambio';
/** De dónde nace un enlace que lleva tope diario por cuenta. Los del sistema no llevan (null). */
export type OrigenEnlace = typeof ORIGEN_REENVIO | typeof ORIGEN_CAMBIO | null;
const topeDe = (origen: OrigenEnlace): number =>
  origen === ORIGEN_REENVIO
    ? MAX_REENVIOS_CONFIRMACION_DIA
    : origen === ORIGEN_CAMBIO
      ? MAX_CAMBIOS_CORREO_DIA
      : 0;

/**
 * Condición de «este enlace es del correo que la cuenta tiene hoy». `c` = confirmaciones, `u` = usuarios.
 * Un enlace de antes de este cambio no guardó su correo: sirve solo si es el último de la cuenta (el
 * último siempre salió para el correo vigente) y se acaba solo, porque vence a los dos días.
 */
export const ENLACE_DE_ESTE_CORREO = `(c.correo = lower(u.correo) OR (c.correo IS NULL AND NOT EXISTS (
  SELECT 1 FROM confirmaciones n WHERE n.usuario_id = c.usuario_id AND n.rowid > c.rowid)))`;

/** El enlace recién creado: el token que viaja en el correo y su id en la tabla (el hash). */
export type EnlaceCreado = { token: string; id: string };

/**
 * Crea el enlace para ese correo. Con `origen`, cuenta para el tope diario de la cuenta (el reenvío
 * que pide la persona, o el cambio de correo) y devuelve null si ya lo alcanzó. La reserva es atómica:
 * dos toques a la vez no lo saltan.
 */
export async function crearEnlaceConfirmacion(
  db: D1Database,
  usuarioId: string,
  correo: string,
  origen: OrigenEnlace = null,
): Promise<EnlaceCreado | null> {
  const token = nuevoToken();
  const id = await sha256(token);
  const r = await db
    .prepare(
      `INSERT INTO confirmaciones (id, usuario_id, expira_en, correo, origen)
       SELECT ?1, ?2, datetime('now', '+2 days'), lower(?3), ?4
        WHERE ?4 IS NULL OR (SELECT COUNT(*) FROM confirmaciones
               WHERE usuario_id = ?2 AND origen = ?4 AND creada_en > datetime('now', '-1 day')) < ?5`,
    )
    .bind(id, usuarioId, correo, origen, topeDe(origen))
    .run();
  return r.meta.changes ? { token, id } : null;
}

/**
 * El correo no salió ni va a salir (el proveedor falló): la reserva se deshace. Un envío fallido no
 * gasta el tope de la persona ni deja vivo un enlace que nadie recibió. NO se llama con un correo
 * aplazado por cupo: ese sale después y lleva este enlace adentro.
 */
export async function deshacerEnlaceConfirmacion(db: D1Database, id: string): Promise<void> {
  await db.prepare('DELETE FROM confirmaciones WHERE id = ? AND usada_en IS NULL').bind(id).run();
}

/**
 * Al cambiar el correo de una cuenta, sus enlaces anteriores dejan de servir. Va en el mismo lote que
 * el cambio. `menos`: el enlace recién reservado para el correo nuevo, que es el único que queda vivo.
 */
export function anularEnlacesConfirmacion(
  db: D1Database,
  usuarioId: string,
  menos = '',
): D1PreparedStatement {
  return db
    .prepare(
      "UPDATE confirmaciones SET usada_en = datetime('now') WHERE usuario_id = ? AND usada_en IS NULL AND id <> ?",
    )
    .bind(usuarioId, menos);
}

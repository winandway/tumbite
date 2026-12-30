/**
 * C-TELEFONO-VIVO (30 dic 2026, emergencia de Venezuela declarada por Richard) — todos los países · servidor.
 *
 * Un conductor quieto bajo techo puede tener la app viva y con internet, y aun así su GPS repite la misma
 * posición de hace quince minutos. Para el servidor era igual que un teléfono apagado: salía del primer
 * reparto a los 10 minutos, no recibía nada a los 20, le llegaba «tu teléfono dejó de enviar tu
 * ubicación» y a las dos horas quedaba desconectado.
 *
 * Son dos cosas distintas y se guardan aparte:
 *  - `ubicacion_en`: de cuándo es la posición. NUNCA se rejuvenece (C-LATIDO-UBICACION, C-UBICACION-TARDIA).
 *  - `contacto_en`: cuándo habló el teléfono por última vez trayendo solo una posición atrasada.
 *
 * Con contacto reciente se le ofrecen viajes desde su último lugar conocido, siempre después de los de
 * posición fresca y como mucho `MINUTOS_POSICION_CON_CONTACTO`. En cuanto sale a la calle, el GPS da una
 * posición nueva y todo vuelve al camino de siempre.
 */

/** El contacto se anota como mucho cada tanto (el mismo piso del conductor libre). */
export const PISO_CONTACTO_S = 90;
/** Sin contacto en estos minutos, el teléfono ya no cuenta como vivo. */
export const MINUTOS_CONTACTO_VIVO = 5;
/** La posición más vieja que se acepta de un teléfono vivo. */
export const MINUTOS_POSICION_CON_CONTACTO = 360;

/** Condición SQL: el teléfono de este conductor sigue hablando y su último lugar todavía sirve. */
export const sqlTelefonoVivo = (conductor: string) =>
  `EXISTS (SELECT 1 FROM repartidores tv WHERE tv.usuario_id = ${conductor} AND tv.conectado = 1
            AND tv.contacto_en > datetime('now', '-${MINUTOS_CONTACTO_VIVO} minutes')
            AND tv.ubicacion_en > datetime('now', '-${MINUTOS_POSICION_CON_CONTACTO} minutes'))`;

/**
 * La posición sirve para ofrecer: es de hace menos de `?` minutos, o el teléfono sigue vivo. El corte de
 * afuera deja usar el índice de los conectados por hora de ubicación.
 */
export const sqlUbicacionSirve = (alias: string, conductor: string) =>
  `${alias}.ubicacion_en > datetime('now', '-${MINUTOS_POSICION_CON_CONTACTO} minutes')
          AND (${alias}.ubicacion_en > datetime('now', ?) OR ${sqlTelefonoVivo(conductor)})`;

/** Llegó una posición atrasada: queda dicho que el teléfono vive. Una fila cada 90 s, sin índices. */
export async function anotarContacto(
  db: D1Database,
  conductorId: string,
  ficha: Record<string, unknown>,
): Promise<boolean> {
  if (Number(ficha.conectado) !== 1) return false;
  const antes = ficha.contacto_en
    ? Date.parse(`${String(ficha.contacto_en).replace(' ', 'T')}Z`)
    : NaN;
  if (Number.isFinite(antes) && Date.now() - antes < PISO_CONTACTO_S * 1000) return false;
  const r = await db
    .prepare(
      "UPDATE repartidores SET contacto_en = datetime('now') WHERE usuario_id = ?1 AND conectado = 1",
    )
    .bind(conductorId)
    .run();
  return (r.meta?.changes ?? 0) > 0;
}

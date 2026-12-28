import { ErrorDatos } from './validar';

/** El tipo con que queda en `accesos_sensibles`; su nombre para el equipo vive en `equipo/textos.ts`. */
export const APERTURA_ARCHIVO = 'archivo_conversacion';

/**
 * C-QUIEN-ABRIO-ARCHIVO (27 dic 2026) — todos los países. Quién abrió una foto, un audio, un video o un PDF de una
 * conversación de soporte, cuándo y de qué mensaje; nunca el archivo. Una línea por persona y archivo cada media
 * hora, en el mismo registro que las fotos de los pedidos. Si no se puede anotar, no se entrega.
 * Va aparte de `accesoInterno.ts` porque de esa pieza depende billetera, que está congelada.
 */
export async function anotarAperturaArchivo(
  db: D1Database,
  quien: { id: string; permiso: string },
  objeto: string,
) {
  try {
    await db
      .prepare(
        `INSERT INTO accesos_sensibles (usuario_id, objeto, tipo, permiso)
         SELECT ?1, ?2, ?3, ?4 WHERE NOT EXISTS (
           SELECT 1 FROM (SELECT objeto, tipo, creado_en FROM accesos_sensibles
                           WHERE usuario_id = ?1 ORDER BY id DESC LIMIT 50)
            WHERE objeto = ?2 AND tipo = ?3 AND creado_en >= datetime('now', '-30 minutes'))`,
      )
      .bind(quien.id, objeto.slice(0, 120), APERTURA_ARCHIVO, quien.permiso)
      .run();
  } catch (e) {
    console.error('soporte: no se pudo anotar quién abrió el archivo; no se muestra', e);
    throw new ErrorDatos(
      'No pudimos registrar este acceso y por eso no lo mostramos. Intenta de nuevo.',
      undefined,
      503,
    );
  }
}

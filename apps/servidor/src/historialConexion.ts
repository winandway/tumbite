/**
 * C-HISTORIAL-DESCONEXIONES (9 dic 2026, emergencia de Guayana) — todos los países.
 *
 * Cada vez que un conductor pasa de conectado a desconectado, la base deja una fila en
 * `historial_conexion` (disparador `historial_conexion_desconectado` de schema.sql), con la versión
 * y la plataforma de su app. El camino que sabe POR QUÉ lo desconectó la etiqueta enseguida con su
 * motivo y su origen; si nadie la etiqueta, queda «sin_motivo» y se ve así en los paneles (eso ya es
 * una pista: un camino nuevo que desconecta sin decirlo).
 */

/** Motivos con nombre (los paneles los traducen). */
export type MotivoDesconexion =
  | 'sin_senal'
  | 'ofertas_sin_respuesta'
  | 'conductor'
  | 'equipo'
  | 'cuenta_suspendida'
  | 'otra_sesion'
  | 'bloque_flex'
  | 'sin_motivo';

export type OrigenDesconexion = 'servidor' | 'app' | 'conductor' | 'equipo';

/**
 * Etiqueta la desconexión que el disparador acaba de anotar (la de los últimos segundos, todavía
 * «sin_motivo»). Si no hubo desconexión (ya estaba desconectado), no toca nada.
 */
export function etiquetarDesconexion(
  db: D1Database,
  conductorId: string,
  motivo: MotivoDesconexion,
  origen: OrigenDesconexion,
) {
  return db
    .prepare(
      `UPDATE historial_conexion SET motivo = ?2, origen = ?3
        WHERE id = (SELECT MAX(h.id) FROM historial_conexion h
                     WHERE h.conductor_id = ?1 AND h.evento = 'desconectado'
                       AND h.motivo = 'sin_motivo' AND h.en >= datetime('now', '-30 seconds'))`,
    )
    .bind(conductorId, motivo, origen);
}

/** Anota el aviso «¿Sigues conectado?» (con la versión de su app, como las desconexiones). */
export function anotarAvisoSenal(db: D1Database, conductorId: string) {
  return db
    .prepare(
      `INSERT INTO historial_conexion (conductor_id, zona_id, evento, motivo, origen, plataforma, version)
       SELECT d.usuario_id, d.zona_id, 'aviso_senal', 'sin_senal', 'servidor',
         (SELECT x.plataforma FROM dispositivos x WHERE x.usuario_id = d.usuario_id AND x.app = 'repartidor'
           ORDER BY x.visto_en DESC LIMIT 1),
         (SELECT x.version FROM dispositivos x WHERE x.usuario_id = d.usuario_id AND x.app = 'repartidor'
           ORDER BY x.visto_en DESC LIMIT 1)
         FROM repartidores d WHERE d.usuario_id = ?1`,
    )
    .bind(conductorId);
}

export type FilaHistorial = {
  id: number;
  conductor_id: string;
  nombre: string | null;
  zona_id: string | null;
  evento: 'aviso_senal' | 'desconectado';
  motivo: string;
  origen: string;
  plataforma: string | null;
  version: string | null;
  en: string;
};

/** Cuántas horas mira el historial y cuántas filas devuelve como mucho (lectura barata). */
export const HORAS_HISTORIAL = 72;
export const FILAS_HISTORIAL = 300;

/**
 * El historial de las últimas HORAS_HISTORIAL horas, lo más nuevo arriba. Con `zonas`, solo esas
 * (el Gerente de Zona); con `filtro`, el alcance del equipo interno. Solo lee.
 */
export async function leerHistorialConexion(
  db: D1Database,
  opciones: { zonas?: readonly string[]; filtro?: { sql: string; valores: unknown[] } } = {},
): Promise<FilaHistorial[]> {
  const valores: unknown[] = [`-${HORAS_HISTORIAL} hours`];
  let donde = "h.en >= datetime('now', ?)";
  if (opciones.zonas) {
    if (!opciones.zonas.length) return [];
    donde += ` AND h.zona_id IN (${opciones.zonas.map(() => '?').join(',')})`;
    valores.push(...opciones.zonas);
  }
  const filtro = opciones.filtro;
  const { results } = await db
    .prepare(
      `SELECT h.id, h.conductor_id, u.nombre, h.zona_id, h.evento, h.motivo, h.origen, h.plataforma,
              h.version, h.en
         FROM historial_conexion h LEFT JOIN usuarios u ON u.id = h.conductor_id
        WHERE ${donde}${filtro ? filtro.sql : ''}
        ORDER BY h.en DESC, h.id DESC LIMIT ${FILAS_HISTORIAL}`,
    )
    .bind(...valores, ...(filtro ? filtro.valores : []))
    .all<FilaHistorial>();
  return results;
}

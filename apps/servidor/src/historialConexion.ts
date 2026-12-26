import type { MotivoRechazoConexion } from '@tumbite/compartido';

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
  /** `conectado` y `rechazado` vienen de `conexion_intentos` (C-CONEXION-INTENTOS). Los `id` son de cada tabla. */
  evento: 'aviso_senal' | 'desconectado' | 'conectado' | 'rechazado';
  motivo: string;
  /** Solo en `rechazado`: el código corto del servidor y cuántas veces lo intentó en diez minutos. */
  detalle?: string | null;
  veces?: number;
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
 * C-CONEXION-INTENTOS: trae también cuándo se conectó cada uno y por qué no pudo. Cada tabla lleva SU
 * tope de filas: muchas conexiones nunca sacan una desconexión de la lista.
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
  const leer = (tabla: 'historial_conexion' | 'conexion_intentos', ademas = '') =>
    db
      .prepare(
        `SELECT h.id, h.conductor_id, u.nombre, h.zona_id, h.evento, h.motivo, h.origen, h.plataforma,
                h.version, h.en${ademas}
           FROM ${tabla} h LEFT JOIN usuarios u ON u.id = h.conductor_id
          WHERE ${donde}${filtro ? filtro.sql : ''}
          ORDER BY h.en DESC, h.id DESC LIMIT ${FILAS_HISTORIAL}`,
      )
      .bind(...valores, ...(filtro ? filtro.valores : []));
  const tablas = await db.batch<FilaHistorial>([
    leer('historial_conexion'),
    leer('conexion_intentos', ', h.detalle, h.veces'),
  ]);
  // Lo más nuevo arriba; en el mismo segundo se respeta el orden de cada tabla.
  return tablas.flatMap((t) => t.results).sort((a, b) => b.en.localeCompare(a.en));
}

/**
 * C-SENAL-NO-DESCONECTA (12 dic 2026): ninguna desconexión silenciosa. Si lo ÚLTIMO que le pasó a
 * este conductor fue que lo desconectó el sistema (no él), Driver lo dice grande, con el motivo real
 * y el botón para volver. Solo se lee con el conductor desconectado, por el índice del conductor.
 */
export const HORAS_MOTIVO_A_LA_VISTA = 12;
export const MOTIVOS_AJENOS = ['sin_senal', 'ofertas_sin_respuesta'] as const;
export type MotivoAjeno = (typeof MOTIVOS_AJENOS)[number];

export async function desconexionAjena(
  db: D1Database,
  conductorId: string,
): Promise<{ motivo: MotivoAjeno; en: string } | null> {
  const f = await db
    .prepare(
      `SELECT motivo, en, en >= datetime('now', '-${HORAS_MOTIVO_A_LA_VISTA} hours') AS reciente
         FROM historial_conexion WHERE conductor_id = ?1 AND evento = 'desconectado'
        ORDER BY en DESC, id DESC LIMIT 1`,
    )
    .bind(conductorId)
    .first<{ motivo: string; en: string; reciente: number }>();
  if (!f || Number(f.reciente) !== 1) return null;
  return (MOTIVOS_AJENOS as readonly string[]).includes(f.motivo)
    ? { motivo: f.motivo as MotivoAjeno, en: `${f.en.replace(' ', 'T')}Z` }
    : null;
}

/**
 * El contador del canario (/datos/salud): desconexiones NO voluntarias de las últimas 24 horas, para
 * ver si bajan. Solo conteos (nada de personas). Una lectura por el índice de la hora.
 */
export async function contadorDesconexiones(db: D1Database) {
  const f = await db
    .prepare(
      `SELECT COALESCE(SUM(evento = 'desconectado' AND motivo = 'sin_senal'), 0) AS sinSenal,
              COALESCE(SUM(evento = 'desconectado' AND motivo = 'ofertas_sin_respuesta'), 0) AS ofertas,
              COALESCE(SUM(evento = 'desconectado' AND motivo = 'sin_motivo'), 0) AS sinMotivo,
              COALESCE(SUM(evento = 'aviso_senal'), 0) AS avisosSenal,
              COALESCE(SUM(evento = 'desconectado' AND motivo = 'conductor'), 0) AS voluntarias
         FROM historial_conexion
        WHERE en >= datetime('now', '-1 day')`,
    )
    .first<Record<'sinSenal' | 'ofertas' | 'sinMotivo' | 'avisosSenal' | 'voluntarias', number>>();
  const sinSenal = Number(f?.sinSenal ?? 0);
  const ofertas = Number(f?.ofertas ?? 0);
  const sinMotivo = Number(f?.sinMotivo ?? 0);
  return {
    noVoluntarias24h: sinSenal + ofertas + sinMotivo,
    sinSenal24h: sinSenal,
    ofertasSinRespuesta24h: ofertas,
    sinMotivo24h: sinMotivo,
    avisosSenal24h: Number(f?.avisosSenal ?? 0),
    voluntarias24h: Number(f?.voluntarias ?? 0),
  };
}

/**
 * C-CONEXION-INTENTOS: las tres lecturas por conductor (para Camila y su auditor). Solo leen, por el
 * índice (conductor_id, en) y con tope de filas.
 *  - Las horas entran como las guarda la columna `en` («AAAA-MM-DD HH:MM:SS», UTC) o en ISO, y se cortan
 *    al segundo (la columna no guarda más). Salen como en la columna. Una hora que no se entiende lanza.
 *  - Los tramos van de `desde` INCLUIDO a `hasta` EXCLUIDO: dos tramos seguidos no cuentan nada dos veces.
 *  - Hay registro desde que se publicó C-CONEXION-INTENTOS: no encontrar filas de antes no significa que
 *    no se conectó.
 *  - Un rechazo repetido dentro de diez minutos es UNA fila: `en` es la hora del primero y `veces`, los que
 *    fueron.
 */
export function horaDeBase(hora: string): string {
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(hora) ? `${hora.replace(' ', 'T')}Z` : hora;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) throw new Error('historial de conexión: la fecha no se entiende');
  return new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
}

export type RechazoAnotado = {
  motivo: MotivoRechazoConexion;
  detalle: string | null;
  veces: number;
  en: string;
};

/** El último rechazo hasta `hora` (ese mismo segundo INCLUIDO), o null si no hay ninguno anotado. */
export async function ultimoRechazoAntesDe(
  db: D1Database,
  conductorId: string,
  hora: string,
): Promise<RechazoAnotado | null> {
  return db
    .prepare(
      `SELECT motivo, detalle, veces, en FROM conexion_intentos
        WHERE conductor_id = ?1 AND evento = 'rechazado' AND en <= ?2
        ORDER BY en DESC, id DESC LIMIT 1`,
    )
    .bind(conductorId, horaDeBase(hora))
    .first<RechazoAnotado>();
}

/** Como mucho estas filas por lectura: si hay más, son las primeras del tramo. */
export const TOPE_RECHAZOS = 200;

/** Los rechazos del tramo [desde, hasta), del más viejo al más nuevo. */
export async function rechazosEntre(
  db: D1Database,
  conductorId: string,
  desde: string,
  hasta: string,
): Promise<RechazoAnotado[]> {
  const { results } = await db
    .prepare(
      `SELECT motivo, detalle, veces, en FROM conexion_intentos
        WHERE conductor_id = ?1 AND evento = 'rechazado' AND en >= ?2 AND en < ?3
        ORDER BY en, id LIMIT ${TOPE_RECHAZOS}`,
    )
    .bind(conductorId, horaDeBase(desde), horaDeBase(hasta))
    .all<RechazoAnotado>();
  return results;
}

/** ¿Logró conectarse en el tramo [desde, hasta)? Con la hora de la primera conexión, o null. */
export async function logroConectarseEntre(
  db: D1Database,
  conductorId: string,
  desde: string,
  hasta: string,
): Promise<{ logro: boolean; en: string | null }> {
  const f = await db
    .prepare(
      `SELECT en FROM conexion_intentos
        WHERE conductor_id = ?1 AND evento = 'conectado' AND en >= ?2 AND en < ?3
        ORDER BY en, id LIMIT 1`,
    )
    .bind(conductorId, horaDeBase(desde), horaDeBase(hasta))
    .first<{ en: string }>();
  return { logro: Boolean(f), en: f?.en ?? null };
}

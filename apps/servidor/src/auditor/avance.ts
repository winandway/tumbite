import { aSql, DIA, DIAS_REPASO } from './reglas';

/**
 * Hasta dónde leyó el auditor en ESTA base: su propio avance, que sube solo cuando una vuelta terminó
 * entera (`guardarAvance`). Guarda el id del mensaje y no su número de fila, porque una mudanza cambia el
 * número. La primera vez, o si ese mensaje ya no está (se borró, o su persona se mudó de estado), vuelve a
 * los últimos 30 días: releer no crea ni cambia nada, y así no se pierde lo que llegó de otra base. Lo mismo
 * si ese mensaje cambió de lugar en la tabla (`ultimo_r`): detrás pudo quedar algo sin leer.
 */
export async function cursorDe(db: D1Database, ahora: number): Promise<number> {
  const leido = await db
    .prepare(
      `SELECT m.rowid AS r, a.ultimo_r FROM auditor_avance a JOIN camila_mensajes m ON m.id = a.ultimo_id
        WHERE a.id = 1`,
    )
    .first<{ r: number; ultimo_r: number }>();
  if (leido && Number(leido.r) === Number(leido.ultimo_r)) return Number(leido.r);
  return puntoDePartida(db, ahora);
}

/** Justo antes del primer mensaje de los últimos 30 días. */
export async function puntoDePartida(db: D1Database, ahora: number): Promise<number> {
  // Se detiene en el primero que sirve. No supone que la tabla esté en orden de fecha: lo que llega con
  // una mudanza queda al final con su fecha de antes.
  const primero = await db
    .prepare('SELECT rowid AS r FROM camila_mensajes WHERE creado_en >= ?1 ORDER BY rowid LIMIT 1')
    .bind(aSql(ahora - DIAS_REPASO * DIA))
    .first<{ r: number }>();
  if (primero) return Number(primero.r) - 1;
  const tope = await db
    .prepare('SELECT MAX(rowid) AS r FROM camila_mensajes')
    .first<{ r: number | null }>();
  return Number(tope?.r ?? 0);
}

/** Más de estos no se cuentan: la pantalla dice «más de mil». */
export const TOPE_FALTAN = 1000;

/** Cuántos mensajes de personas faltan por leer y de cuándo es el primero. */
export async function faltanDesde(db: D1Database, cursor: number, ahora: number) {
  const f = await db
    .prepare(
      `SELECT COUNT(*) AS n, MIN(creado_en) AS desde
         FROM (SELECT creado_en FROM camila_mensajes
                WHERE rowid > ?1 AND autor = 'persona' AND creado_en >= ?2
                ORDER BY rowid LIMIT ${TOPE_FALTAN + 1})`,
    )
    .bind(cursor, aSql(ahora - DIAS_REPASO * DIA))
    .first<{ n: number; desde: string | null }>();
  return { faltan: Number(f?.n ?? 0), desde: f?.desde ?? null };
}

/** El interruptor del equipo. La carpeta solo lo lee: lo escribe la ruta del panel. */
export const CLAVE_INTERRUPTOR = 'auditor_camila';
export async function auditorEncendido(db: D1Database): Promise<boolean> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?1')
    .bind(CLAVE_INTERRUPTOR)
    .first<{ valor: string }>();
  return f?.valor !== 'apagado';
}

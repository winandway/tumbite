import { aSql, DIA, DIAS_REPASO } from './reglas';

/**
 * Hasta dónde leyó el auditor: su propio avance, que sube solo cuando una vuelta terminó entera
 * (`guardarAvance`). Guarda el id del mensaje y no su número de fila, porque una copia o una mudanza
 * cambia el número. Si ese mensaje se borró, sigue desde su hora: releer no crea ni cambia nada.
 */
export async function cursorDe(db: D1Database, ahora: number): Promise<number> {
  const f = await db
    .prepare(
      `SELECT a.ultimo_en, m.rowid AS r FROM auditor_avance a
         LEFT JOIN camila_mensajes m ON m.id = a.ultimo_id WHERE a.id = 1`,
    )
    .first<{ ultimo_en: string; r: number | null }>();
  if (f?.r) return Number(f.r);
  // La primera vez, donde empiezan los últimos 30 días. Se busca a saltos (unas veinte lecturas de una
  // fila, sin recorrer la tabla).
  const desde = f?.ultimo_en ?? aSql(ahora - DIAS_REPASO * DIA);
  const tope = await db
    .prepare('SELECT MAX(rowid) AS r FROM camila_mensajes')
    .first<{ r: number | null }>();
  let antes = 0;
  let despues = Number(tope?.r ?? 0) + 1;
  while (despues - antes > 1) {
    const medio = Math.floor((antes + despues) / 2);
    const m = await db
      .prepare('SELECT creado_en FROM camila_mensajes WHERE rowid >= ?1 ORDER BY rowid LIMIT 1')
      .bind(medio)
      .first<{ creado_en: string }>();
    if (m && m.creado_en < desde) antes = medio;
    else despues = medio;
  }
  return antes;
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

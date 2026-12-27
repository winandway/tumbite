/**
 * C-PEDIDO-SE-SUBE (27 dic 2026) — todos los países. La foto que se pidió de nuevo, ya llegó y nadie ha
 * mirado, con lo de antes todavía aprobado.
 *
 * Al llegar se cerraba el pedido y ahí se perdía: lo aprobado no se toca (C-PEDIR-NO-QUITA-VERDE), así que
 * nada quedaba «pendiente» y la persona no salía en ninguna cola. Se calcula con lo ya guardado (no hay
 * marca que poner ni columna nueva), y por eso aparecen también las que llegaron antes de este arreglo.
 *
 * Es UNA sola condición para la cola, el timbre, el número del menú, la ficha y el botón «Aprobar»: si una
 * la cuenta, las demás la enseñan. Aquí no se importa nada: lo leen piezas que se importan entre sí.
 */
const CLAVES = `'cedula', 'cara', 'licencia', 'seguro'`;
const LICENCIAS = `'licencia_moto', 'licencia_conducir'`;

/** Lo de antes sigue aprobado y se decidió antes de que llegara la foto. Sin aprobar, va por su camino de siempre. */
const SIGUE_APROBADO = `(CASE p.clave
    WHEN 'licencia' THEN EXISTS (SELECT 1 FROM conductor_documentos fc WHERE fc.conductor_id = f.conductor_id
      AND fc.tipo IN (${LICENCIAS}) AND fc.estado = 'aprobado' AND COALESCE(fc.revisado_en, '') <= f.creado_en)
    WHEN 'seguro' THEN EXISTS (SELECT 1 FROM vehiculos fv CROSS JOIN vehiculo_documentos fd ON fd.vehiculo_id = fv.id
      WHERE fv.conductor_id = f.conductor_id AND fv.estado NOT IN ('retirado', 'suspendido')
        AND fd.tipo = 'seguro' AND fd.estado = 'aprobado' AND COALESCE(fd.revisado_en, '') <= f.creado_en)
    ELSE EXISTS (SELECT 1 FROM kyc fk WHERE fk.usuario_id = f.conductor_id AND fk.estado = 'aprobado'
      AND COALESCE(fk.revisado_en, '') <= f.creado_en) END)`;

/**
 * Es la foto NUEVA, no la vieja que el sistema releyó con fecha de hoy: la del asistente trae su archivo
 * propio (que no existía antes); la de la verificación vieja cierra el pedido en el mismo momento.
 */
const ES_NUEVA = `((f.clave LIKE 'verificacion/%' AND NOT EXISTS (SELECT 1 FROM verificacion_fotos fa
        WHERE fa.conductor_id = f.conductor_id AND fa.clave = f.clave AND fa.creado_en < f.creado_en))
    OR (p.resuelto_en >= f.creado_en AND p.resuelto_en <= datetime(f.creado_en, '+2 minutes')))`;

/** Una fila por persona y documento: `id`, `clave` (la del pedido) y `en` (cuándo llegó). */
export const FOTOS_PEDIDAS_SQL = (
  persona = '',
) => `SELECT f.conductor_id AS id, p.clave AS clave, MAX(f.creado_en) AS en
    FROM pedidos_reemplazo p CROSS JOIN verificacion_fotos f ON f.conductor_id = p.conductor_id
      AND f.paso IN (CASE p.clave WHEN 'cedula' THEN 'doc_frente' WHEN 'licencia' THEN 'licencia_frente' ELSE p.clave END,
                     CASE p.clave WHEN 'cedula' THEN 'doc_reverso' WHEN 'licencia' THEN 'licencia_reverso' END)
      AND f.estado = 'vigente'
   WHERE p.resuelto_en IS NOT NULL AND p.clave IN (${CLAVES})${persona ? ` AND p.conductor_id = ${persona}` : ''}
     AND f.decision = '' AND f.creado_en >= p.creado_en AND ${ES_NUEVA} AND ${SIGUE_APROBADO}
   GROUP BY f.conductor_id, p.clave`;

/** Cómo se llama en la cola: con los mismos nombres de lo demás que se sube. */
export const FOTOS_PEDIDAS_EN_COLA_SQL = `SELECT fp.id, CASE fp.clave WHEN 'seguro' THEN 'doc_vehiculo:seguro'
      WHEN 'licencia' THEN (SELECT ft.tipo FROM conductor_documentos ft WHERE ft.conductor_id = fp.id
        AND ft.tipo IN (${LICENCIAS}) AND ft.estado = 'aprobado' ORDER BY ft.creado_en DESC LIMIT 1)
      ELSE fp.clave END, fp.en, 1 FROM (${FOTOS_PEDIDAS_SQL()}) fp`;

/** ¿Esa persona tiene alguna? La lista se arma una sola vez por consulta, no una por persona. */
export const CON_FOTO_PEDIDA = (col: string) =>
  `${col} IN (SELECT fx.id FROM (${FOTOS_PEDIDAS_SQL()}) fx)`;

/** Las de una persona: qué documento y cuándo llegó. Solo lee. */
export async function fotosPedidasDe(
  db: D1Database,
  conductorId: string,
): Promise<{ clave: string; en: string }[]> {
  const { results } = await db
    .prepare(`SELECT clave, en FROM (${FOTOS_PEDIDAS_SQL('?1')})`)
    .bind(conductorId)
    .all<{ clave: string; en: string }>();
  return results;
}

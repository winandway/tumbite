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
/** La foto que lleva el papel; el reverso solo la acompaña. */
const FRENTE = `CASE p.clave WHEN 'cedula' THEN 'doc_frente' WHEN 'licencia' THEN 'licencia_frente' ELSE p.clave END`;
const PASOS = `(${FRENTE}, CASE p.clave WHEN 'cedula' THEN 'doc_reverso' WHEN 'licencia' THEN 'licencia_reverso' END)`;

/**
 * El vehículo con el que trabaja hoy: el mismo que elige el asistente (`estadoVerificacion`): el activo y,
 * si no, el último. Con MAX(), SQLite devuelve la fila del máximo: así no ordena nada en la bandeja.
 */
const VEHICULO = (que: 'id' | 'tipo') => `(SELECT cv.x FROM (SELECT fv.${que} AS x,
      MAX((fv.id = COALESCE(fr.vehiculo_activo_id, '')) || fv.creado_en) FROM vehiculos fv
     WHERE fv.conductor_id = p.conductor_id AND fv.estado != 'retirado') cv)`;
const TIPO_LICENCIA = `(CASE ${VEHICULO('tipo')} WHEN 'carro' THEN 'licencia_conducir' ELSE 'licencia_moto' END)`;

/**
 * Lo de antes sigue aprobado y se decidió antes de que llegara la foto. En la licencia y el seguro se mira
 * el ÚLTIMO papel de ESE tipo y ESE vehículo: la licencia de moto aprobada no responde por la foto de la
 * del carro. Sin nada aprobado ahí, va por su camino de siempre (queda por revisar).
 */
const SIGUE_APROBADO = `(CASE p.clave
    WHEN 'licencia' THEN EXISTS (SELECT 1 FROM (SELECT fc.estado, fc.revisado_en, MAX(fc.creado_en)
         FROM conductor_documentos fc WHERE fc.conductor_id = p.conductor_id
          AND fc.tipo = ${TIPO_LICENCIA} AND fc.estado != 'reemplazado') ul
      WHERE ul.estado = 'aprobado' AND COALESCE(ul.revisado_en, '') <= f.creado_en)
    WHEN 'seguro' THEN EXISTS (SELECT 1 FROM (SELECT fd.estado, fd.revisado_en, MAX(fd.creado_en)
         FROM vehiculo_documentos fd WHERE fd.vehiculo_id = ${VEHICULO('id')}
          AND fd.tipo = 'seguro' AND fd.estado != 'reemplazado') us
      WHERE us.estado = 'aprobado' AND COALESCE(us.revisado_en, '') <= f.creado_en)
    ELSE EXISTS (SELECT 1 FROM kyc fk WHERE fk.usuario_id = p.conductor_id AND fk.estado = 'aprobado'
      AND COALESCE(fk.revisado_en, '') <= f.creado_en) END)`;

/**
 * La foto contesta a ESE pedido. Se mira de una sola vez entre todas las fotos de la persona (`h`):
 *  - su archivo no existía antes de pedirse (no es la vieja que el sistema releyó con fecha de hoy). La de
 *    la verificación vieja se reconoce porque cerró el pedido en el mismo momento;
 *  - nadie decidió esa foto desde que se pidió: lo que llegue después de decidida, nadie lo pidió;
 *  - el frente ya no está por repetir: con solo el reverso, todavía le toca al conductor;
 *  - al pedido lo cerró una foto al llegar (o nació cerrado, sin plazo, desde el expediente). Si lo cerró el
 *    equipo dando por buena la de antes, ya no espera ninguna.
 */
const CONTESTA = `(f.clave LIKE 'verificacion/%'
      OR p.resuelto_en BETWEEN f.creado_en AND datetime(f.creado_en, '+2 minutes'))
    AND (SELECT MAX((h.clave = f.clave AND h.creado_en < p.creado_en)
          OR (h.paso = f.paso AND h.decision != '' AND COALESCE(h.decidido_en, '') > p.creado_en)
          OR (h.paso = ${FRENTE} AND h.estado = 'repetir')) = 0
        AND (p.vence_en <= p.creado_en OR MAX(h.paso IN ${PASOS} AND h.creado_en >= p.creado_en
          AND p.resuelto_en BETWEEN h.creado_en AND datetime(h.creado_en, '+2 minutes')) = 1)
      FROM verificacion_fotos h WHERE h.conductor_id = p.conductor_id)`;

/**
 * Una fila por persona y documento: `id`, `clave` (la del pedido), `en` (cuándo llegó) y `archivo` (el
 * frente nuevo; vacío si solo llegó el reverso: ahí el papel no cambia).
 */
export const FOTOS_PEDIDAS_SQL = (
  persona = '',
) => `SELECT p.conductor_id AS id, p.clave AS clave, MAX(f.creado_en) AS en,
         MAX(CASE WHEN f.paso = ${FRENTE} THEN f.clave END) AS archivo
    FROM pedidos_reemplazo p CROSS JOIN verificacion_fotos f ON f.conductor_id = p.conductor_id
      AND f.paso IN ${PASOS} AND f.estado = 'vigente'
    LEFT JOIN repartidores fr ON fr.usuario_id = p.conductor_id
   WHERE p.resuelto_en IS NOT NULL AND p.clave IN (${CLAVES})${persona ? ` AND p.conductor_id = ${persona}` : ''}
     AND f.decision = '' AND f.creado_en >= p.creado_en AND ${CONTESTA} AND ${SIGUE_APROBADO}
   GROUP BY p.conductor_id, p.clave`;

/**
 * Cómo se llama en la cola: con los mismos nombres de lo demás que se sube. La licencia toma el tipo del
 * vehículo de hoy: es el nombre de su tarjeta en la ficha.
 */
export const FOTOS_PEDIDAS_EN_COLA_SQL = `SELECT fp.id, CASE fp.clave WHEN 'seguro' THEN 'doc_vehiculo:seguro'
      WHEN 'licencia' THEN COALESCE((SELECT CASE cv.tipo WHEN 'carro' THEN 'licencia_conducir' END FROM (SELECT fv.tipo,
          MAX((fv.id = COALESCE((SELECT fr.vehiculo_activo_id FROM repartidores fr WHERE fr.usuario_id = fp.id), '')) || fv.creado_en)
        FROM vehiculos fv WHERE fv.conductor_id = fp.id AND fv.estado != 'retirado') cv), 'licencia_moto')
      ELSE fp.clave END, fp.en, 1 FROM (${FOTOS_PEDIDAS_SQL()}) fp`;

/** ¿Esa persona tiene alguna? La lista se arma una sola vez por consulta, no una por persona. */
export const CON_FOTO_PEDIDA = (col: string) =>
  `${col} IN (SELECT fx.id FROM (${FOTOS_PEDIDAS_SQL()}) fx)`;

/** Las de una persona: qué documento y cuándo llegó. Solo lee. */
export async function fotosPedidasDe(
  db: D1Database,
  conductorId: string,
): Promise<{ clave: string; en: string; archivo: string | null }[]> {
  const { results } = await db
    .prepare(`SELECT clave, en, archivo FROM (${FOTOS_PEDIDAS_SQL('?1')})`)
    .bind(conductorId)
    .all<{ clave: string; en: string; archivo: string | null }>();
  return results;
}

/**
 * C-EMERGENCIA-CONDUCTOR-SE-ATIENDE (26 dic 2026, orden de Gerencia) — todos los países. La emergencia
 * que toca un CONDUCTOR en Driver (`incidentes_repartidor`, tipo «emergencia») es un caso, igual que la
 * de un viaje (`panicoCaso.ts`): queda quién la atendió, cuándo y cómo cerró, y sigue a la vista hasta
 * que alguien la cierra. Las piezas son las mismas: la ventana de 5 minutos, los cierres, el chat.
 *
 * `en_curso` (`emergenciaEnCurso.ts`) se anota al crearla. Las de antes de este cambio lo tienen vacío: se
 * ven aparte con su fecha y se cierran a mano, pero no suenan, no avisan y no cuentan.
 */
import { NO_CONTESTA, PANICO_DUPLICADO_MIN } from '@tumbite/compartido';
import { conRespaldo } from './emergenciaColumnas';
import { anotarNoContesta } from './emergenciaEnCurso';
import { chatDePersona, escribirAPersona, exigirQueDijoBien, validarCierre } from './panicoCaso';
import type { Env } from './env';
import { zonaPara } from './rutas/zonas';
import { ErrorDatos } from './validar';

/** Lo que devuelve `alcanceObjetoSql`: el alcance de ciudad de quien mira, para sumar a la consulta. */
type Condicion = { sql: string; valores: unknown[] };

/**
 * Otro toque de la MISMA persona sobre su caso abierto, dentro de 5 minutos: se suma al caso y no nace
 * otro. Nunca se une a uno cerrado ni a uno de antes. Si algo falla devuelve null: ante la duda nace un
 * caso nuevo con sus avisos (nunca se pierde una emergencia por esta comprobación). La ubicación del
 * segundo toque la guarda quien llama, con su hora (`ubicacionNuevaDePanico`).
 */
export async function sumarToqueConductor(
  db: D1Database,
  conductorId: string,
  pedidoId: string | null | undefined,
): Promise<{ id: string; toques: number; enCurso: number } | null> {
  try {
    const f = await db
      .prepare(
        `UPDATE incidentes_repartidor
            SET toques = toques + 1, ultimo_toque_en = datetime('now'),
                pedido_id = COALESCE(pedido_id, ?2)
          WHERE id = (SELECT id FROM incidentes_repartidor
                       WHERE tipo = 'emergencia' AND atendida_en IS NULL AND en_curso IS NOT NULL
                         AND repartidor_id = ?1 AND creado_en >= datetime('now', '-1 day')
                         AND COALESCE(ultimo_toque_en, creado_en) >= datetime('now', '-${PANICO_DUPLICADO_MIN} minutes')
                       ORDER BY creado_en DESC LIMIT 1)
            AND atendida_en IS NULL
          RETURNING id, toques, en_curso`,
      )
      .bind(conductorId, pedidoId ?? null)
      .first<{ id: string; toques: number; en_curso: number }>();
    return f ? { id: f.id, toques: Number(f.toques), enCurso: Number(f.en_curso) } : null;
  } catch (e) {
    console.error(
      'emergencia de conductor: no se pudo buscar su caso abierto; nace otro',
      String(e),
    );
    return null;
  }
}

/**
 * Los mismos campos que lee la tarjeta del caso de un viaje. `i.*` a propósito: la hora de la ubicación
 * (`ubicacion_en`) llega sola el día que la tabla la tenga, sin que esta consulta la nombre.
 * `anterior`: no se está siguiendo en vivo (nació antes de publicar este cambio, con `en_curso` vacío, o
 * lleva más de un día sin cerrar): se ve sin rojo y con su fecha. Lo que decide es la PUBLICACIÓN, no la
 * edad: solo el código nuevo anota `en_curso`.
 * `plegada`: además es de hace más de un día. Una de antes pero de HOY queda a la vista.
 */
const SQL_CASOS_CONDUCTOR = `
  SELECT i.*, 'repartidor' AS rol, u.nombre, u.telefono, d.codigo, d.zona_id, z.nombre AS zona, z.pais,
         (SELECT q.nombre FROM usuarios q WHERE q.id = i.tomada_por) AS tomada_por_nombre,
         (SELECT q.nombre FROM usuarios q WHERE q.id = i.no_contesta_por) AS no_contesta_por_nombre,
         u.nombre AS conductor_nombre, u.telefono AS conductor_telefono,
         d.lat AS conductor_lat, d.lng AS conductor_lng, d.ubicacion_en AS conductor_ubicacion_en,
         CASE WHEN (i.en_curso IS NULL AND i.creado_en < datetime('now', '-30 minutes'))
                OR COALESCE(i.ultimo_toque_en, i.creado_en) < datetime('now', '-1 day')
              THEN 1 ELSE 0 END AS anterior,
         CASE WHEN i.en_curso IS NULL AND i.creado_en < datetime('now', '-1 day')
              THEN 1 ELSE 0 END AS plegada
    FROM incidentes_repartidor i
    JOIN usuarios u ON u.id = i.repartidor_id
    LEFT JOIN repartidores d ON d.usuario_id = i.repartidor_id
    LEFT JOIN zonas z ON z.id = d.zona_id
   WHERE i.tipo = 'emergencia' AND i.atendida_en IS NULL`;

/** Todas las que siguen sin cerrar, con el alcance de quien mira. Mirar no escribe. */
export async function casosConductorAbiertos(db: D1Database, alcance: Condicion) {
  const { results } = await conRespaldo(
    'las de conductores',
    `${SQL_CASOS_CONDUCTOR}${alcance.sql} ORDER BY i.creado_en DESC LIMIT 100`,
    (sql) =>
      db
        .prepare(sql)
        .bind(...alcance.valores)
        .all<Record<string, unknown>>(),
  );
  return results;
}

/** Las últimas cerradas: quién la atendió, cuándo y cómo terminó. Sin teléfonos ni ubicación. */
export async function casosConductorCerrados(db: D1Database, alcance: Condicion) {
  const { results } = await db
    .prepare(
      `SELECT i.id, i.creado_en, i.toques, i.atendida_en, i.cierre, i.nota, u.nombre, d.codigo,
              z.nombre AS zona, q.nombre AS atendida_por_nombre
         FROM incidentes_repartidor i JOIN usuarios u ON u.id = i.repartidor_id
         LEFT JOIN repartidores d ON d.usuario_id = i.repartidor_id
         LEFT JOIN zonas z ON z.id = d.zona_id
         LEFT JOIN usuarios q ON q.id = i.atendida_por
        WHERE i.tipo = 'emergencia' AND i.atendida_en IS NOT NULL${alcance.sql}
        ORDER BY i.atendida_en DESC LIMIT 30`,
    )
    .bind(...alcance.valores)
    .all<Record<string, unknown>>();
  return results;
}

type ConLugar = { zona_id: string | null; lat: number | null; lng: number | null };

/** La ciudad de una emergencia: la del conductor o, si su ficha no la tiene, la del lugar donde tocó. */
async function esDeZona(db: D1Database, f: ConLugar, zonaId: string) {
  if (f.zona_id) return f.zona_id === zonaId;
  if (f.lat == null || f.lng == null) return false;
  return (await zonaPara(db, f.lat, f.lng, false))?.id === zonaId;
}

/** Las abiertas de UNA ciudad (la pestaña «Pánico» del Gerente). */
export async function casosConductorDeZona(db: D1Database, zonaId: string) {
  const { results } = await conRespaldo(
    'las de conductores de la ciudad',
    `${SQL_CASOS_CONDUCTOR} AND (d.zona_id = ? OR d.zona_id IS NULL) ORDER BY i.creado_en DESC LIMIT 100`,
    (sql) => db.prepare(sql).bind(zonaId).all<Record<string, unknown> & ConLugar>(),
  );
  const suyas = await Promise.all(results.map((f) => esDeZona(db, f, zonaId)));
  return results.filter((_, i) => suyas.at(i));
}

/** Las que siguen vivas en una ciudad (el número de la pestaña) y si había algo en curso. Nunca las de antes. */
export async function vivasConductorDeZona(
  db: D1Database,
  zonaId: string,
): Promise<{ creadoEn: string; enCurso: boolean }[]> {
  const { results } = await conRespaldo(
    'las vivas de la ciudad',
    `SELECT i.creado_en, i.en_curso AS en_curso, i.lat, i.lng, d.zona_id FROM incidentes_repartidor i
         LEFT JOIN repartidores d ON d.usuario_id = i.repartidor_id
        WHERE i.tipo = 'emergencia' AND i.atendida_en IS NULL AND i.en_curso IS NOT NULL
          AND i.creado_en >= datetime('now', '-7 days') AND (d.zona_id = ? OR d.zona_id IS NULL)
        LIMIT 100`,
    (sql) => db.prepare(sql).bind(zonaId).all<ConLugar & { creado_en: string; en_curso: number }>(),
  );
  const suyas = await Promise.all(results.map((f) => esDeZona(db, f, zonaId)));
  return results
    .filter((_, i) => suyas.at(i))
    .map((f) => ({ creadoEn: f.creado_en, enCurso: Number(f.en_curso) !== 0 }));
}

type Caso = ConLugar & {
  id: string;
  repartidor_id: string;
  nombre: string;
  codigo: string | null;
  zona: string | null;
};

/** El caso de ese conductor (el equipo). Con otro conductor en la ruta, no existe. */
export async function casoConductor(db: D1Database, id: string, conductorId?: string) {
  const f = await db
    .prepare(
      `SELECT i.id, i.repartidor_id, i.lat, i.lng, d.zona_id, d.codigo, u.nombre, z.nombre AS zona
         FROM incidentes_repartidor i JOIN usuarios u ON u.id = i.repartidor_id
         LEFT JOIN repartidores d ON d.usuario_id = i.repartidor_id
         LEFT JOIN zonas z ON z.id = d.zona_id
        WHERE i.id = ? AND i.tipo = 'emergencia'`,
    )
    .bind(id)
    .first<Caso>();
  if (!f || (conductorId !== undefined && f.repartidor_id !== conductorId))
    throw new ErrorDatos('No encontramos esa alerta.', undefined, 404);
  return f;
}

/** El caso, solo si es de esa ciudad (la puerta del Gerente). */
export async function casoConductorDeZona(db: D1Database, id: string, zonaId: string) {
  const f = await casoConductor(db, id).catch((e: unknown) => {
    if (e instanceof ErrorDatos) return null;
    throw e;
  });
  if (!f || !(await esDeZona(db, f, zonaId)))
    throw new ErrorDatos('No encontramos esa alerta en tu ciudad.', undefined, 404);
  return f;
}

export const chatConductor = (db: D1Database, caso: Caso) => chatDePersona(db, caso.repartidor_id);

export const escribirConductor = (
  env: Env,
  db: D1Database,
  caso: Caso,
  texto: string,
  autorId: string | null,
  firma: string,
) => escribirAPersona(env, db, caso.repartidor_id, texto, autorId, firma);

/** Lo cierra UNA persona, una vez, con las mismas opciones y la misma nota que el pánico de un viaje. */
export async function cerrarCasoConductor(
  db: D1Database,
  caso: Caso,
  quienId: string,
  cierre: string,
  notaCruda: string | undefined,
) {
  if (cierre === NO_CONTESTA)
    return anotarNoContesta(db, 'incidentes_repartidor', caso.id, quienId);
  const { opcion, nota } = validarCierre(cierre, notaCruda);
  // En Driver nadie le pregunta «¿Estás bien?» por esta emergencia: nunca lo contestó en la app. Si lo
  // dijo hablando, «Hablamos: fue sin querer».
  if (opcion.soloSiDijoBien) exigirQueDijoBien(null);
  const r = await db
    .prepare(
      `UPDATE incidentes_repartidor SET atendida_en = datetime('now'), atendida_por = ?, cierre = ?, nota = ?
        WHERE id = ? AND tipo = 'emergencia' AND atendida_en IS NULL`,
    )
    .bind(quienId, opcion.clave, nota, caso.id)
    .run();
  if (!r.meta.changes) throw new ErrorDatos('Esa emergencia ya fue atendida.', undefined, 409);
}

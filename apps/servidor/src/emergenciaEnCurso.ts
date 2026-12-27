/**
 * C-EMERGENCIA-CONDUCTOR-SE-ATIENDE (26 dic 2026, orden de Gerencia) — todos los países. ¿Había algo EN
 * CURSO al tocar el botón? Un viaje, pedido o ruta activos, o terminados hace 30 minutos o menos (los 30
 * viven en Configuración). Se anota UNA vez, al crear el caso, y de eso dependen la sirena, la franja
 * roja y los SMS: sin nada en curso, el caso entra a la lista sin ruido.
 *
 * Nada de esto frena ni pierde una emergencia: la fila se guarda antes, con las columnas de siempre, y si
 * la consulta falla o se cuelga la respuesta es «no se pudo saber», que se trata como en curso.
 */
import {
  EMERGENCIA_EN_CURSO_MIN,
  EMERGENCIA_EN_CURSO_MIN_RANGO,
  SIRENA_PANICO_MIN,
  conLimite,
} from '@tumbite/compartido';
import { ErrorDatos } from './validar';

/** Lo que se guarda en `en_curso`. Vacío (NULL) = un caso de antes de este cambio: nunca suena. */
export const EN_CURSO = { no: 0, si: 1, noSeSupo: 2 } as const;
export type EnCurso = (typeof EN_CURSO)[keyof typeof EN_CURSO];

/** Las dos tablas de emergencias. El nombre nunca viene de afuera. */
export type TablaEmergencia = 'emergencias_viaje' | 'incidentes_repartidor';

/** La fila de `config` donde Configuración guarda los minutos. */
export const CLAVE_EN_CURSO_MIN = 'emergencia_en_curso_min';
/** Lo más que un aviso espera por esta respuesta. */
const ESPERA_MS = 800;

/** Los minutos guardados. Vacío, ilegible o fuera de rango: los de fábrica. */
export function minutosDeValor(valor: string | null | undefined): number {
  const n = Number(valor ?? '');
  const { min, max } = EMERGENCIA_EN_CURSO_MIN_RANGO;
  return valor && Number.isInteger(n) && n >= min && n <= max ? n : EMERGENCIA_EN_CURSO_MIN;
}

/** «-30 minutes», con los minutos de Configuración. Nunca lanza ni se cuelga: van los de fábrica. */
export async function ventanaEnCurso(db: D1Database): Promise<string> {
  const f = await conLimite(
    db
      .prepare('SELECT valor FROM config WHERE clave = ?')
      .bind(CLAVE_EN_CURSO_MIN)
      .first<{ valor: string }>()
      .catch((e: unknown) => {
        console.error('emergencia: los minutos de «en curso»; van los de fábrica', String(e));
        return null;
      }),
    ESPERA_MS / 2,
    null,
  );
  return `-${minutosDeValor(f?.valor)} minutes`;
}

/** Nunca lanza ni tarda: si falla o se cuelga, «no se pudo saber». */
const sinFrenar = (leer: () => Promise<EnCurso>): Promise<EnCurso> =>
  conLimite(
    leer().catch((e: unknown): EnCurso => {
      console.error('emergencia: no se pudo saber si había algo en curso', String(e));
      return EN_CURSO.noSeSupo;
    }),
    ESPERA_MS,
    EN_CURSO.noSeSupo,
  );

/**
 * El conductor o repartidor: su ocupación de este momento (comida, viaje o ruta) o lo que terminó hace
 * poco, también si soltó el viaje. Si la app dijo un pedido que esta base no conoce, no se puede saber.
 */
export const enCursoConductor = (
  db: D1Database,
  conductorId: string,
  pedidoId?: string | null,
): Promise<EnCurso> =>
  sinFrenar(async () => {
    const f = await db
      .prepare(
        `SELECT EXISTS (SELECT 1 FROM conductor_ocupacion WHERE conductor_id = ?1)
             OR EXISTS (SELECT 1 FROM asignaciones_operacion
                         WHERE conductor_id = ?1 AND (fin IS NULL OR fin >= datetime('now', ?2)))
             OR EXISTS (SELECT 1 FROM pedidos WHERE repartidor_id = ?1
                         AND (entregado_en >= datetime('now', ?2) OR cancelado_en >= datetime('now', ?2)))
             OR EXISTS (SELECT 1 FROM rutas_flex WHERE conductor_id = ?1
                         AND cerrada_en >= datetime('now', ?2)) AS hay,
                ?3 IS NULL OR EXISTS (SELECT 1 FROM pedidos WHERE id = ?3)
             OR EXISTS (SELECT 1 FROM operaciones WHERE id = ?3) AS conocido`,
      )
      .bind(conductorId, await ventanaEnCurso(db), pedidoId ?? null)
      .first<{ hay: number; conocido: number }>();
    if (!f) return EN_CURSO.noSeSupo;
    if (Number(f.hay)) return EN_CURSO.si;
    return Number(f.conocido) ? EN_CURSO.no : EN_CURSO.noSeSupo;
  });

/** El viaje de la emergencia, u otro de ese mismo pasajero: abierto o terminado hace poco. */
export const enCursoViaje = (db: D1Database, operacionId: string): Promise<EnCurso> =>
  sinFrenar(async () => {
    const f = await db
      .prepare(
        `SELECT EXISTS (
           SELECT 1 FROM operaciones o LEFT JOIN viajes v ON v.operacion_id = o.id
            WHERE o.cliente_id = (SELECT cliente_id FROM operaciones WHERE id = ?1)
              AND (o.estado_general IN ('pago_pendiente', 'buscando', 'asignada', 'en_curso')
                   OR COALESCE(v.terminado_en, o.actualizado_en) >= datetime('now', ?2))) AS hay`,
      )
      .bind(operacionId, await ventanaEnCurso(db))
      .first<{ hay: number }>();
    if (!f) return EN_CURSO.noSeSupo;
    return Number(f.hay) ? EN_CURSO.si : EN_CURSO.no;
  });

/**
 * Lo anota en el caso YA guardado: el INSERT de una emergencia nunca depende de una columna nueva. Solo
 * sube (de «nada» a «en curso»): otro toque puede llegar cuando ya hay un viaje, y nunca lo baja. Lo
 * intenta dos veces; si no se puede, la emergencia ya quedó guardada y sus avisos salen igual.
 */
export async function anotarEnCurso(
  db: D1Database,
  tabla: TablaEmergencia,
  id: string,
  enCurso: EnCurso,
  llamadaAbierta: boolean,
): Promise<void> {
  const sql = `UPDATE ${tabla === 'emergencias_viaje' ? 'emergencias_viaje' : 'incidentes_repartidor'}
                  SET en_curso = CASE WHEN COALESCE(en_curso, 0) = 0 THEN ?2 ELSE en_curso END,
                      abrio_llamada = MAX(COALESCE(abrio_llamada, 0), ?3)
                WHERE id = ?1`;
  for (const intento of [1, 2])
    try {
      await db
        .prepare(sql)
        .bind(id, enCurso, llamadaAbierta ? 1 : 0)
        .run();
      return;
    } catch (e) {
      console.error(`emergencia: no se pudo anotar si había algo en curso (${intento})`, String(e));
    }
}

/** Lo que tenía anotado el caso; undefined si no se pudo leer. */
export async function enCursoDe(
  db: D1Database,
  tabla: TablaEmergencia,
  id: string,
): Promise<number | null | undefined> {
  try {
    const f = await db
      .prepare(
        `SELECT en_curso FROM ${tabla === 'emergencias_viaje' ? 'emergencias_viaje' : 'incidentes_repartidor'} WHERE id = ?`,
      )
      .bind(id)
      .first<{ en_curso: number | null }>();
    return f ? (f.en_curso == null ? null : Number(f.en_curso)) : undefined;
  } catch (e) {
    console.error('emergencia: lo anotado del caso', String(e));
    return undefined;
  }
}

/**
 * «Tomar el caso»: queda quién y cuándo, y la sirena se calla en TODAS las computadoras. No lo cierra ni
 * lo esconde. Si la persona vuelve a tocar o pide ayuda después, vuelve a sonar.
 */
export async function tomarCaso(
  db: D1Database,
  tabla: TablaEmergencia,
  id: string,
  quienId: string,
): Promise<void> {
  const r = await db
    .prepare(
      `UPDATE ${tabla === 'emergencias_viaje' ? 'emergencias_viaje' : 'incidentes_repartidor'}
          SET tomada_en = datetime('now'), tomada_por = ? WHERE id = ? AND atendida_en IS NULL`,
    )
    .bind(quienId, id)
    .run();
  if (!r.meta.changes) throw new ErrorDatos('Esa emergencia ya fue atendida.', undefined, 409);
}

/**
 * «No contesta»: queda quién lo intentó y a qué hora. NO cierra el caso ni calla la sirena: nadie ha
 * hablado con la persona.
 */
export async function anotarNoContesta(
  db: D1Database,
  tabla: TablaEmergencia,
  id: string,
  quienId: string,
): Promise<void> {
  const r = await db
    .prepare(
      `UPDATE ${tabla === 'emergencias_viaje' ? 'emergencias_viaje' : 'incidentes_repartidor'}
          SET no_contesta_en = datetime('now'), no_contesta_por = ? WHERE id = ? AND atendida_en IS NULL`,
    )
    .bind(quienId, id)
    .run();
  if (!r.meta.changes) throw new ErrorDatos('Esa emergencia ya fue atendida.', undefined, 409);
}

/** La última señal de la persona: cuando tocó, cuando volvió a tocar o cuando pidió ayuda. */
export const senalSql = (t: string, conRespuesta: boolean) =>
  `MAX(${t}.creado_en, COALESCE(${t}.ultimo_toque_en, '')${
    conRespuesta
      ? `, CASE WHEN ${t}.respuesta = 'ayuda' THEN COALESCE(${t}.respondida_en, '') ELSE '' END`
      : ''
  })`;

/**
 * Nadie la ha tomado desde su última señal: si vuelve a tocar o pide ayuda después, otra vez cuenta.
 */
export const sinTomarSql = (t: string, conRespuesta: boolean) =>
  `(${t}.tomada_en IS NULL OR ${t}.tomada_en < ${senalSql(t, conRespuesta)})`;

/**
 * En la franja roja del panel: sin cerrar, con señal en el último día, con algo en curso (o pidió ayuda) y que nadie
 * ha tomado desde su última señal. Los de antes (`en_curso` vacío) nunca entran.
 */
export const enFranjaSql = (t: string, conRespuesta: boolean) =>
  `${t}.atendida_en IS NULL AND ${senalSql(t, conRespuesta)} >= datetime('now', '-1 day')
   AND (${t}.en_curso IN (1, 2)${conRespuesta ? ` OR (${t}.en_curso = 0 AND ${t}.respuesta = 'ayuda')` : ''})
   AND ${sinTomarSql(t, conRespuesta)}`;

/** Y además suena: solo los primeros 30 minutos desde esa señal. */
export const recienteSql = (t: string, conRespuesta: boolean) =>
  `${senalSql(t, conRespuesta)} >= datetime('now', '-${SIRENA_PANICO_MIN} minutes')`;

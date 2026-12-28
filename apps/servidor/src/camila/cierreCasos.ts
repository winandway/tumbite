import type { Env } from '../env';
import { NUMERO_ENTREGADO_SQL } from './reportaConCaso';
import { enviarPorCanal } from './canales';
import { esCasoDeDinero } from './dinero';
import { estaMolesta } from './identidad';
import { humanoActivo, personaPorId, sentenciaMensaje } from './memoria';
import { MARCA_AVISO, SIN_RESPUESTA } from './rafaga';

/**
 * C-CAMILA-CIERRE-ROBOT (29 nov 2026, orden de Richard por Gerencia) — todos los países. Como en los
 * centros de soporte grandes, un caso abierto no se queda abierto para siempre:
 * - si la persona no escribe desde hace más de DIAS_AVISO días (desde su último mensaje o, si nunca
 *   escribió después, desde que se abrió el caso), Camila le avisa por su canal: «si no nos escribes,
 *   cerramos tu caso mañana»;
 * - si ya tuvo ese aviso hace más de HORAS_GRACIA horas y lleva más de DIAS_CIERRE días sin escribir,
 *   el caso se cierra (`cerrado_por = 'robot'`) y Camila le dice que lo cerró y que puede volver.
 * Si la persona escribe después del aviso, el aviso vuelve a contar desde cero. Mientras una persona
 * del equipo atiende el hilo, el robot no toca ese caso. De a LOTE_CIERRE casos por hora.
 */
export const DIAS_AVISO = 4;
export const DIAS_CIERRE = 5;
export const HORAS_GRACIA = 24;
export const LOTE_CIERRE = 25;
/** Escrituras de una vuelta como mucho: por caso, el mensaje, su marca y el cierre (más el envío). */
export const PRESUPUESTO_CIERRE_CASOS = LOTE_CIERRE * 5;

export const TEXTO_AVISO = {
  es: (nombre: string) =>
    `Hola${nombre ? `, ${nombre}` : ''}. Seguimos pendientes de tu caso. Si no nos escribes, lo cerramos mañana. Si todavía necesitas ayuda, responde este mensaje y seguimos contigo.`,
  en: (nombre: string) =>
    `Hi${nombre ? ` ${nombre}` : ''}. We are still here for your case. If we do not hear from you, we will close it tomorrow. If you still need help, reply to this message and we will keep going.`,
} as const;
export const TEXTO_CIERRE = {
  es: 'Cerramos tu caso porque no tuvimos noticias tuyas. Si necesitas algo más, escríbenos cuando quieras y te ayudamos.',
  en: 'We closed your case because we did not hear back from you. If you need anything else, write to us anytime and we will help.',
} as const;

type Fila = {
  id: string;
  persona_id: string;
  referencia: string;
  avisado_en: string | null;
};

export type ResultadoCierre = { avisados: number; cerrados: number; revisados: number };

/**
 * Los casos abiertos sin noticias de la persona desde hace DIAS_AVISO días (por su índice).
 * C-CAMILA-REPORTA-CON-CASO: el caso cuyo número Camila le dio a la persona no se cierra por esta regla
 * mientras el equipo no le haya escrito: los que no contestamos fuimos nosotros.
 */
const SQL_CASOS = `SELECT k.id, k.persona_id, cc.avisado_en,
    MAX(k.creado_en, COALESCE((SELECT MAX(m.creado_en) FROM camila_mensajes m
      WHERE m.persona_id = k.persona_id AND m.autor = 'persona'), k.creado_en)) AS referencia
  FROM camila_casos k INDEXED BY camila_casos_abiertos
  LEFT JOIN camila_casos_cierre cc ON cc.caso_id = k.id
  WHERE k.estado = 'abierto' AND k.creado_en < datetime('now', '-${DIAS_AVISO} days')
    AND referencia < datetime('now', '-${DIAS_AVISO} days')
    AND NOT (${NUMERO_ENTREGADO_SQL} AND NOT EXISTS (SELECT 1 FROM camila_mensajes e
      WHERE e.persona_id = k.persona_id AND e.autor = 'equipo' AND e.creado_en >= k.creado_en))
  ORDER BY k.creado_en LIMIT ${LOTE_CIERRE}`;

const fecha = (s: string) => new Date(`${s.replace(' ', 'T')}Z`).getTime();

export async function cerrarCasosSinNoticias(
  env: Env,
  db: D1Database,
  ahora = new Date(),
): Promise<ResultadoCierre> {
  const { results } = await db.prepare(SQL_CASOS).all<Fila>();
  const r: ResultadoCierre = { avisados: 0, cerrados: 0, revisados: results.length };
  const t = ahora.getTime();
  for (const f of results) {
    const p = await personaPorId(db, f.persona_id);
    if (!p || humanoActivo(p, ahora)) continue;
    const en = p.idioma === 'en';
    const textoCierre = en ? TEXTO_CIERRE.en : TEXTO_CIERRE.es;
    const avisoVigente = f.avisado_en && fecha(f.avisado_en) >= fecha(f.referencia);
    if (!avisoVigente) {
      const texto = (en ? TEXTO_AVISO.en : TEXTO_AVISO.es)(p.nombre.split(' ')[0] ?? '');
      await db.batch([
        sentenciaMensaje(db, {
          personaId: p.id,
          canal: p.canal_ultimo,
          autor: 'camila',
          texto,
          herramienta: MARCA_AVISO,
        }),
        db
          .prepare(
            // CURRENT_TIMESTAMP (la misma hora que datetime('now')): el revisor de motivos de los
            // casos lee las cadenas sueltas de cada «INSERT INTO camila_casos…».
            `INSERT INTO camila_casos_cierre (caso_id, avisado_en) VALUES (?, CURRENT_TIMESTAMP)
             ON CONFLICT(caso_id) DO UPDATE SET avisado_en = excluded.avisado_en`,
          )
          .bind(f.id),
      ]);
      // El aviso queda en el hilo aunque su canal no lo pueda entregar (por ejemplo, fuera de la
      // ventana de WhatsApp): al volver lo ve.
      await enviarPorCanal(env, db, p, p.canal_ultimo, texto, { aviso: true }).catch((e: unknown) =>
        console.error('cierre de casos: el aviso no salió', f.id, e),
      );
      r.avisados++;
      continue;
    }
    const graciaCumplida = t - fecha(String(f.avisado_en)) > HORAS_GRACIA * 3_600_000;
    const sinEscribir = t - fecha(f.referencia) > DIAS_CIERRE * 86_400_000;
    if (!graciaCumplida || !sinEscribir) continue;
    const [cierre] = await db.batch([
      db
        .prepare(
          "UPDATE camila_casos SET estado = 'cerrado', cerrado_en = datetime('now'), cerrado_por = 'robot' WHERE id = ? AND estado = 'abierto'",
        )
        .bind(f.id),
      db
        .prepare("UPDATE camila_casos_cierre SET cerrado_en = datetime('now') WHERE caso_id = ?")
        .bind(f.id),
    ]);
    if (!cierre?.meta.changes) continue;
    await db
      .batch([
        sentenciaMensaje(db, {
          personaId: p.id,
          canal: p.canal_ultimo,
          autor: 'camila',
          texto: textoCierre,
          herramienta: MARCA_AVISO,
        }),
      ])
      .catch((e: unknown) => console.error('cierre de casos: el mensaje no se guardó', f.id, e));
    await enviarPorCanal(env, db, p, p.canal_ultimo, textoCierre, { aviso: true }).catch(
      (e: unknown) => console.error('cierre de casos: el cierre no salió', f.id, e),
    );
    r.cerrados++;
  }
  return r;
}

/**
 * C-CAMILA-CIERRE-TRAS-EQUIPO (12 dic 2026, Richard por Gerencia: «que la bandeja baje y que lo
 * repetitivo no quede a mano») — todos los países. El caso donde una persona del equipo ya contestó y la
 * persona lleva HORAS_TRAS_EQUIPO horas sin volver a escribir se cierra solo, sin mandarle nada
 * (`cerrado_por = CERRADO_TRAS_EQUIPO`: el robot, porque el equipo contestó y la persona no volvió).
 * Nunca se cierran así:
 * - los casos de dinero, molestia o queja, pánico o seguridad, ni el del regalo (solo los motivos de
 *   MOTIVOS_TRAS_EQUIPO, y además nada de lo que la persona escribió en el caso suena a dinero, enojo
 *   o emergencia);
 * - los de una persona con un retiro, un viaje, un pedido o una recarga todavía abiertos.
 * Si la persona vuelve a escribir, el caso se reabre solo, con su historial (`reabrirSiVuelve`).
 */
export const HORAS_TRAS_EQUIPO = 24;
export const CERRADO_TRAS_EQUIPO = 'robot_tras_equipo';
export const MOTIVOS_TRAS_EQUIPO = [
  'sin_permiso_ia',
  'no_supo',
  'pide_persona',
  'ayuda',
  'resumen',
  'revisar',
] as const;
export const LOTE_TRAS_EQUIPO = 25;
/** Por caso, el cierre. */
export const PRESUPUESTO_TRAS_EQUIPO = LOTE_TRAS_EQUIPO;
/** Emergencia o seguridad, dicho con palabras (sin IA). */
/** Una queja dicha con sus palabras (el conductor no llegó, el servicio falló): no se cierra sola. */
const QUEJA =
  /\b(no (llego|vino|aparecio|se presento)|no (van a|pueden) prestar|no lo publiquen|mal servicio|pesimo|estafa|queja|reclamo|denunci|me dejo botad)/;
const EMERGENCIA =
  /\b(panico|emergencia|emegencia|me (robaron|asaltaron|atacaron|amenaz)|accidente|acoso|abuso|peligro|policia|me siento insegur)/;

const SQL_TRAS_EQUIPO = `SELECT k.id, k.persona_id, k.creado_en, p.usuario_id,
    (SELECT MAX(m.creado_en) FROM camila_mensajes m
      WHERE m.persona_id = k.persona_id AND m.autor = 'equipo' AND m.creado_en >= k.creado_en) AS equipo_en
  FROM camila_casos k INDEXED BY camila_casos_abiertos
  JOIN camila_personas p ON p.id = k.persona_id
  WHERE k.estado = 'abierto' AND k.motivo IN (${MOTIVOS_TRAS_EQUIPO.map((m) => `'${m}'`).join(', ')})
    AND equipo_en IS NOT NULL AND equipo_en < datetime('now', '-${HORAS_TRAS_EQUIPO} hours')
    AND NOT EXISTS (SELECT 1 FROM camila_mensajes m WHERE m.persona_id = k.persona_id
      AND m.autor = 'persona' AND m.creado_en > equipo_en AND COALESCE(m.herramienta, '') <> '${SIN_RESPUESTA}')
    AND (p.usuario_id IS NULL OR (
      NOT EXISTS (SELECT 1 FROM retiros r WHERE r.usuario_id = p.usuario_id
        AND r.estado IN ('pendiente', 'enviando', 'reintentar', 'revision'))
      AND NOT EXISTS (SELECT 1 FROM recargas r WHERE r.usuario_id = p.usuario_id AND r.estado = 'pendiente')
      AND NOT EXISTS (SELECT 1 FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
        WHERE (o.cliente_id = p.usuario_id OR o.conductor_id = p.usuario_id)
          AND v.estado IN ('pago_pendiente', 'buscando', 'asignado', 'conductor_llego', 'en_curso'))
      AND NOT EXISTS (SELECT 1 FROM pedidos d WHERE (d.cliente_id = p.usuario_id OR d.repartidor_id = p.usuario_id)
        AND d.estado NOT IN ('entregado', 'cancelado'))))
  ORDER BY k.creado_en LIMIT ${LOTE_TRAS_EQUIPO}`;

export type ResultadoTrasEquipo = { revisados: number; cerrados: number };

export async function cerrarTrasRespuestaDelEquipo(db: D1Database): Promise<ResultadoTrasEquipo> {
  const { results } = await db
    .prepare(SQL_TRAS_EQUIPO)
    .all<{ id: string; persona_id: string; creado_en: string }>();
  const r: ResultadoTrasEquipo = { revisados: results.length, cerrados: 0 };
  for (const k of results) {
    const { results: suyos } = await db
      .prepare(
        `SELECT texto FROM camila_mensajes WHERE persona_id = ? AND autor = 'persona'
            AND creado_en >= datetime(?, '-5 minutes') ORDER BY creado_en, rowid LIMIT 30`,
      )
      .bind(k.persona_id, k.creado_en)
      .all<{ texto: string }>();
    const delicado = suyos.some(
      (m) =>
        esCasoDeDinero(m.texto) ||
        estaMolesta(m.texto) ||
        [EMERGENCIA, QUEJA].some((x) =>
          x.test(
            m.texto
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .toLowerCase(),
          ),
        ),
    );
    if (delicado) continue;
    const c = await db
      .prepare(
        "UPDATE camila_casos SET estado = 'cerrado', cerrado_en = datetime('now'), cerrado_por = ? WHERE id = ? AND estado = 'abierto'",
      )
      .bind(CERRADO_TRAS_EQUIPO, k.id)
      .run();
    r.cerrados += c.meta.changes ?? 0;
  }
  return r;
}

/**
 * Si la persona vuelve a escribir, su caso cerrado por el robot tras la respuesta del equipo se reabre
 * (el mismo caso, con su historial), salvo que ya tenga otro abierto.
 */
export function reabrirSiVuelve(db: D1Database, personaId: string) {
  return db
    .prepare(
      `UPDATE camila_casos SET estado = 'abierto', cerrado_en = NULL, cerrado_por = NULL
        WHERE id = (SELECT id FROM camila_casos WHERE persona_id = ? AND estado = 'cerrado'
                      AND cerrado_por = ? AND cerrado_en > datetime('now', '-30 days')
                    ORDER BY cerrado_en DESC LIMIT 1)
          AND NOT EXISTS (SELECT 1 FROM camila_casos WHERE persona_id = ? AND estado = 'abierto')`,
    )
    .bind(personaId, CERRADO_TRAS_EQUIPO, personaId);
}

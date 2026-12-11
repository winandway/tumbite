import type { Env } from './env';
import { anotarAvisoSenal, etiquetarDesconexion } from './historialConexion';
import { notificar } from './notificaciones';

/**
 * C-CONECTADO-REAL (6 dic 2026, Richard vía Gerencia, apertura de Guayana) — todos los países.
 * En Guayana 8 de 10 «conectados» llevaban horas (hasta 4 días) sin mandar ubicación: cerraron la app
 * sin desconectarse o el celular la apagó. La marca seguía en 1, los paneles los contaban y el
 * llamado a conectarse no los buscaba.
 *
 * La regla, una sola para todo el servidor: «conectado» es tener la marca Y haber mandado ubicación
 * en los últimos MINUTOS_CONECTADO_SIN_UBICACION minutos. Sin eso no recibe ofertas ni cuenta en los
 * paneles («Sin señal»), pero SIGUE conectado.
 *
 * C-AVISO-ANTES-DE-DESCONECTAR (9 dic 2026, emergencia de Guayana: Jefferson y más de cinco
 * conductores salían al mapa o terminaban una carrera y al volver, en un minuto, estaban
 * «Desconectados»; en 48 horas el reloj desconectó así a unos 40 conductores, todos Android, sin
 * avisar antes ni dejar el motivo). Como Uber y DiDi: con MINUTOS_AVISO_SIN_SENAL minutos sin
 * ubicación se le AVISA al celular («¿Sigues conectado?»); si en MINUTOS_PARA_RESPONDER minutos más
 * no llega ninguna ubicación (abrir la app la manda sola), entonces sí se le desconecta y se le dice
 * por qué. El aviso y la desconexión quedan en el historial con su motivo (C-HISTORIAL-DESCONEXIONES).
 *
 * No se toca a quien tiene trabajo en curso (viaje, ruta o pedido): ahí manda la recuperación de
 * «sin señal» de cada servicio, que reasigna el trabajo y no lo deja secuestrado.
 */
export const MINUTOS_CONECTADO_SIN_UBICACION = 5;

/** Minutos sin ubicación hasta el aviso «¿Sigues conectado?». */
export const MINUTOS_AVISO_SIN_SENAL = 10;
/** Minutos que tiene para responder (que llegue una ubicación) antes de desconectarlo. */
export const MINUTOS_PARA_RESPONDER = 10;

/** Cuántos mira como mucho por vuelta del reloj (cada minuto); el resto, en la siguiente. */
const POR_VUELTA = 100;

const SIN_TRABAJO = `NOT EXISTS (SELECT 1 FROM conductor_ocupacion c WHERE c.conductor_id = d.usuario_id)
  AND NOT EXISTS (SELECT 1 FROM pedidos p WHERE p.repartidor_id = d.usuario_id
                    AND p.estado IN ('aceptado','listo','en_camino'))`;

/** Condición SQL (sobre `repartidores d`) de «conectado de verdad», para quien cuente conectados. */
export const SQL_CONECTADO_REAL = `d.conectado = 1 AND d.ubicacion_en IS NOT NULL
  AND d.ubicacion_en > datetime('now', '-${MINUTOS_CONECTADO_SIN_UBICACION} minutes')`;

export const AVISO_SIGUES_CONECTADO = {
  titulo: { es: '¿Sigues conectado?', en: 'Still online?' },
  cuerpo: {
    es: `Hace ${MINUTOS_AVISO_SIN_SENAL} minutos que no recibimos tu ubicación. Toca aquí para abrir Divoox Driver y seguir conectado; si no, te desconectaremos en ${MINUTOS_PARA_RESPONDER} minutos.`,
    en: `We haven’t received your location for ${MINUTOS_AVISO_SIN_SENAL} minutes. Tap here to open Divoox Driver and stay online, or we’ll take you offline in ${MINUTOS_PARA_RESPONDER} minutes.`,
  },
} as const;

export const AVISO_DESCONECTADO_SIN_SENAL = {
  titulo: { es: 'Te desconectamos', en: 'You’re offline' },
  cuerpo: {
    es: `No recibimos tu ubicación en ${MINUTOS_AVISO_SIN_SENAL + MINUTOS_PARA_RESPONDER} minutos y no respondiste el aviso. Abre Divoox Driver y conéctate para volver a recibir viajes.`,
    en: `We didn’t get your location for ${MINUTOS_AVISO_SIN_SENAL + MINUTOS_PARA_RESPONDER} minutes and you didn’t answer our message. Open Divoox Driver and go online to get requests again.`,
  },
} as const;

type Candidato = { id: string; aviso_en: string | null };

export async function desconectarSinUbicacion(
  env: Env | undefined,
  db: D1Database,
): Promise<{ avisados: number; desconectados: number }> {
  // Primero los candidatos, por el índice parcial de los conectados con ubicación (con «IS NULL OR …»
  // o con la escritura envolviendo la búsqueda se leía la tabla entera). Con cada uno, el último
  // aviso que se le dio DESPUÉS de su última ubicación (si respondió, ya no cuenta). Conectarse
  // siempre guarda la ubicación (POST /repartidor/conectar), así que «conectado sin ubicación nunca»
  // no sale de la app.
  const limite = `-${MINUTOS_AVISO_SIN_SENAL} minutes`;
  const { results: candidatos } = await db
    .prepare(
      `SELECT d.usuario_id AS id,
              (SELECT MAX(h.en) FROM historial_conexion h
                WHERE h.conductor_id = d.usuario_id AND h.evento = 'aviso_senal'
                  AND h.en >= d.ubicacion_en) AS aviso_en
         FROM repartidores d
        WHERE d.conectado = 1 AND d.ubicacion_en IS NOT NULL AND d.ubicacion_en <= datetime('now', ?1)
        LIMIT ${POR_VUELTA}`,
    )
    .bind(limite)
    .all<Candidato>();
  if (!candidatos.length) return { avisados: 0, desconectados: 0 };
  const plazo = Date.now() - MINUTOS_PARA_RESPONDER * 60_000;
  const sinAviso = candidatos.filter((c) => !c.aviso_en);
  const vencidos = candidatos.filter(
    (c) => c.aviso_en && Date.parse(`${c.aviso_en.replace(' ', 'T')}Z`) <= plazo,
  );

  // 1) El aviso «¿Sigues conectado?» (sin trabajo en curso: ahí manda la recuperación del servicio).
  let avisados = 0;
  if (sinAviso.length) {
    const { results: libres } = await db
      .prepare(
        `SELECT d.usuario_id AS id FROM repartidores d
          WHERE d.usuario_id IN (${sinAviso.map((_, k) => `?${k + 1}`).join(',')}) AND ${SIN_TRABAJO}`,
      )
      .bind(...sinAviso.map((c) => c.id))
      .all<{ id: string }>();
    if (libres.length) await db.batch(libres.map((l) => anotarAvisoSenal(db, l.id)));
    avisados = libres.length;
    if (env)
      for (const { id } of libres)
        await notificar(env, db, { id, app: 'repartidor' }, (i) => ({
          titulo: AVISO_SIGUES_CONECTADO.titulo[i === 'en' ? 'en' : 'es'],
          cuerpo: AVISO_SIGUES_CONECTADO.cuerpo[i === 'en' ? 'en' : 'es'],
          datos: { tipo: 'sigues_conectado' },
        })).catch((e: unknown) => console.error('conectado real: aviso de señal', String(e)));
  }

  // 2) Avisado hace MINUTOS_PARA_RESPONDER y sin ninguna ubicación desde entonces: se desconecta.
  if (!vencidos.length) return { avisados, desconectados: 0 };
  const { results } = await db
    .prepare(
      `UPDATE repartidores AS d SET conectado = 0
        WHERE d.usuario_id IN (${vencidos.map((_, k) => `?${k + 2}`).join(',')})
          AND d.conectado = 1 AND (d.ubicacion_en IS NULL OR d.ubicacion_en <= datetime('now', ?1))
          AND ${SIN_TRABAJO}
        RETURNING usuario_id AS id`,
    )
    .bind(limite, ...vencidos.map((c) => c.id))
    .all<{ id: string }>();
  if (results.length)
    await db.batch(results.map(({ id }) => etiquetarDesconexion(db, id, 'sin_senal', 'servidor')));
  if (env)
    for (const { id } of results)
      await notificar(env, db, { id, app: 'repartidor' }, (i) => ({
        titulo: AVISO_DESCONECTADO_SIN_SENAL.titulo[i === 'en' ? 'en' : 'es'],
        cuerpo: AVISO_DESCONECTADO_SIN_SENAL.cuerpo[i === 'en' ? 'en' : 'es'],
        datos: { tipo: 'desconectado_sin_ubicacion' },
      })).catch((e: unknown) => console.error('conectado real: aviso en la app', String(e)));
  return { avisados, desconectados: results.length };
}

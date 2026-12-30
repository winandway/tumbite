import type { Env } from './env';
import { anotarAvisoSenal, etiquetarDesconexion } from './historialConexion';
import { notificar } from './notificaciones';
import { sqlTelefonoVivo } from './telefonoVivo';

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
 * ubicación se le AVISA al celular («¿Sigues conectado?»); antes de desconectarlo siempre hubo aviso
 * (desde el 12 dic la desconexión llega mucho después: C-SENAL-NO-DESCONECTA, abajo). El aviso y la desconexión quedan en el historial con su motivo (C-HISTORIAL-DESCONEXIONES).
 *
 * C-SENAL-NO-DESCONECTA (12 dic 2026, emergencia de Venezuela, orden de Richard: «en cuanto se va la
 * señal un ratico se vuelve a desconectar»). Medido en producción: con 10 + 10 minutos el reloj
 * seguía desconectando unas 100 veces al día a 64 conductores (casi la mitad de los activos), todos
 * Android 0.1.96: el celular apaga el servicio de ubicación al pasar a otra app y en Venezuela la
 * señal se cae seguido. Perder señal un rato YA NO desconecta: el conductor sigue conectado, deja de
 * recibir ofertas mientras su ubicación tenga más de MINUTOS_CONECTADO_SIN_UBICACION minutos y las
 * vuelve a recibir SOLO en cuanto llega una ubicación (abrir la app la manda), sin tocar nada. El
 * aviso de los 10 minutos queda como recordatorio. Solo tras MINUTOS_GRACIA_SIN_SENAL minutos sin
 * ninguna ubicación (cerró la app y se fue) se le desconecta, con su motivo.
 *
 * No se toca a quien tiene trabajo en curso (viaje, ruta o pedido): ahí manda la recuperación de
 * «sin señal» de cada servicio, que reasigna el trabajo y no lo deja secuestrado.
 */
export const MINUTOS_CONECTADO_SIN_UBICACION = 5;

/**
 * Minutos sin ubicación hasta el aviso «¿Sigues conectado?». C-AVISO-SENAL-RAPIDO (24 dic 2026): 4, no
 * 10. Con el despertar silencioso apagado (C-DESPERTAR-NO-APAGA), este aviso visible es lo único que
 * recupera a un conductor con el rastreo muerto: tiene que salir pronto. Parado y sin viaje el
 * teléfono manda un latido cada 2 minutos, así que 4 deja pasar un envío fallido sin molestar.
 */
/**
 * C-CONEXION-CON-PERMISOS (25 dic 2026) — todos los países · Driver Android. Driver no deja conectarse
 * sin «Permitir todo el tiempo» ni con el ahorro de batería. Este interruptor viaja en el estado del
 * conductor: si un modelo de teléfono diera problemas, se apaga aquí y vale al instante para todos,
 * sin esperar una versión nueva en la tienda.
 */
export const EXIGIR_PERMISOS_AL_CONECTAR = true;

export const MINUTOS_AVISO_SIN_SENAL = 4;
/**
 * Minutos sin NINGUNA ubicación hasta desconectarlo (C-SENAL-NO-DESCONECTA). Dos horas: cubre un
 * apagón, una zona sin cobertura o el almuerzo, y no deja «conectados» de varios días.
 */
export const MINUTOS_GRACIA_SIN_SENAL = 120;

/** Cuántos mira como mucho por vuelta del reloj (cada minuto); el resto, en la siguiente. */
const POR_VUELTA = 100;

const SIN_TRABAJO = `NOT EXISTS (SELECT 1 FROM conductor_ocupacion c WHERE c.conductor_id = d.usuario_id)
  AND NOT EXISTS (SELECT 1 FROM pedidos p WHERE p.repartidor_id = d.usuario_id
                    AND p.estado IN ('aceptado','listo','en_camino'))`;

/** Condición SQL (sobre `repartidores d`) de «conectado de verdad», para quien cuente conectados. */
export const SQL_CONECTADO_REAL = `d.conectado = 1 AND d.ubicacion_en IS NOT NULL
  AND d.ubicacion_en > datetime('now', '-${MINUTOS_CONECTADO_SIN_UBICACION} minutes')`;

/**
 * C-SENAL-NO-DESCONECTA: «no está conectado de verdad» (desconectado, o conectado sin ubicación
 * reciente). Los llamados a conectarse y «cliente cerca» también buscan a quien quedó conectado sin
 * señal: antes el reloj lo desconectaba a los 20 minutos y entraba solo en esos llamados.
 */
export const sqlNoConectadoReal = (alias: string) =>
  `(${alias}.conectado = 0 OR ${alias}.ubicacion_en IS NULL
    OR ${alias}.ubicacion_en <= datetime('now', '-${MINUTOS_CONECTADO_SIN_UBICACION} minutes'))`;

/**
 * C-AVISO-SIN-CONTRADECIR (13 dic 2026, emergencia de Venezuela: «solo me dice tienes 10 minutos
 * desconectado y estoy conectado»). El aviso decía «Hace 10 minutos que no recibimos tu ubicación»
 * y el conductor lo leía como «10 minutos desconectado» mientras la app le decía «conectado». Ahora
 * dice lo que pasa (el teléfono dejó de enviar la ubicación), sin minutos ni amenazas, qué hacer
 * (abrir la app con el toque) y el remedio de la app vieja: sin la notificación fija, desconectarse y
 * volver a conectarse levanta otra vez el servicio de ubicación (C-SERVICIO-SE-REARMA).
 * Como mucho uno cada MINUTOS_ENTRE_AVISOS_SENAL por conductor.
 */
export const AVISO_SIGUES_CONECTADO = {
  titulo: { es: 'Abre Divoox Driver', en: 'Open Divoox Driver' },
  cuerpo: {
    es: 'Tu teléfono dejó de enviar tu ubicación. Toca «Desconectarme» y vuelve a «Conectarme» para seguir recibiendo viajes. Toca aquí para abrir Divoox Driver.',
    en: 'Your phone stopped sending your location. Tap “Go offline” and then “Go online” to keep getting requests. Tap here to open Divoox Driver.',
  },
} as const;

/** C-AVISO-SIN-CONTRADECIR: el aviso de ubicación sale como mucho una vez por hora a cada conductor. */
export const MINUTOS_ENTRE_AVISOS_SENAL = 60;

export const AVISO_DESCONECTADO_SIN_SENAL = {
  titulo: { es: 'Te desconectamos', en: 'You’re offline' },
  cuerpo: {
    es: `No recibimos tu ubicación en ${MINUTOS_GRACIA_SIN_SENAL / 60} horas. Abre Divoox Driver y conéctate para volver a recibir viajes.`,
    en: `We didn’t get your location for ${MINUTOS_GRACIA_SIN_SENAL / 60} hours. Open Divoox Driver and go online to get requests again.`,
  },
} as const;

export async function desconectarSinUbicacion(
  env: Env | undefined,
  db: D1Database,
): Promise<{ avisados: number; desconectados: number }> {
  // 1) El recordatorio «¿Sigues conectado?»: conectados con la ubicación vieja (por el índice parcial
  // de los conectados), sin aviso desde esa última ubicación y sin trabajo en curso (ahí manda la
  // recuperación del servicio). Los ya avisados no ocupan sitio en la vuelta. Conectarse siempre
  // guarda la ubicación (POST /repartidor/conectar): «conectado sin ubicación nunca» no sale de la app.
  const { results: libres } = await db
    .prepare(
      `SELECT d.usuario_id AS id FROM repartidores d
        WHERE d.conectado = 1 AND d.ubicacion_en IS NOT NULL
          AND d.ubicacion_en <= datetime('now', ?1) AND d.ubicacion_en > datetime('now', ?2)
          -- C-TELEFONO-VIVO: si el teléfono sigue hablando, decirle que «dejó de enviar» es falso.
          AND NOT ${sqlTelefonoVivo('d.usuario_id')}
          AND NOT EXISTS (SELECT 1 FROM historial_conexion h
                WHERE h.conductor_id = d.usuario_id AND h.evento = 'aviso_senal'
                  AND (h.en >= d.ubicacion_en OR h.en >= datetime('now', ?3)))
          AND ${SIN_TRABAJO}
        LIMIT ${POR_VUELTA}`,
    )
    .bind(
      `-${MINUTOS_AVISO_SIN_SENAL} minutes`,
      `-${MINUTOS_GRACIA_SIN_SENAL} minutes`,
      `-${MINUTOS_ENTRE_AVISOS_SENAL} minutes`,
    )
    .all<{ id: string }>();
  if (libres.length) await db.batch(libres.map((l) => anotarAvisoSenal(db, l.id)));
  if (env)
    for (const { id } of libres)
      await notificar(env, db, { id, app: 'repartidor' }, (i) => ({
        titulo: AVISO_SIGUES_CONECTADO.titulo[i === 'en' ? 'en' : 'es'],
        cuerpo: AVISO_SIGUES_CONECTADO.cuerpo[i === 'en' ? 'en' : 'es'],
        datos: { tipo: 'sigues_conectado' },
      })).catch((e: unknown) => console.error('conectado real: aviso de señal', String(e)));

  // 2) MINUTOS_GRACIA_SIN_SENAL sin ninguna ubicación: ahí sí se desconecta, con su motivo.
  const { results } = await db
    .prepare(
      `UPDATE repartidores AS d SET conectado = 0
        WHERE d.usuario_id IN (
                SELECT x.usuario_id FROM repartidores x
                 WHERE x.conectado = 1 AND x.ubicacion_en IS NOT NULL
                   AND x.ubicacion_en <= datetime('now', ?1)
                   AND NOT ${sqlTelefonoVivo('x.usuario_id')} LIMIT ${POR_VUELTA})
          AND d.conectado = 1 AND ${SIN_TRABAJO}
        RETURNING usuario_id AS id`,
    )
    .bind(`-${MINUTOS_GRACIA_SIN_SENAL} minutes`)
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
  return { avisados: libres.length, desconectados: results.length };
}

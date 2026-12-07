import type { Env } from './env';
import { notificar } from './notificaciones';

/**
 * C-CONECTADO-REAL (6 dic 2026, Richard vía Gerencia, apertura de Guayana) — todos los países.
 * En Guayana 8 de 10 «conectados» llevaban horas (hasta 4 días) sin mandar ubicación: cerraron la app
 * sin desconectarse o el celular la apagó. La marca seguía en 1, los paneles los contaban y el
 * llamado a conectarse no los buscaba.
 *
 * La regla, una sola para todo el servidor: «conectado» es tener la marca Y haber mandado ubicación
 * en los últimos MINUTOS_CONECTADO_SIN_UBICACION minutos. El reloj pasa solo a «desconectado» a quien
 * lleva más que eso sin ubicación y le avisa (como Uber y DoorDash: «Te desconectamos»). Al abrir la
 * app, Driver lee la marca del servidor y el conductor ve que está desconectado.
 *
 * No se toca a quien tiene trabajo en curso (viaje, ruta o pedido): ahí manda la recuperación de
 * «sin señal» de cada servicio, que reasigna el trabajo y no lo deja secuestrado.
 */
export const MINUTOS_CONECTADO_SIN_UBICACION = 5;

/** Cuántos desconecta como mucho por vuelta del reloj (cada minuto); el resto, en la siguiente. */
const POR_VUELTA = 100;

const SIN_TRABAJO = `NOT EXISTS (SELECT 1 FROM conductor_ocupacion c WHERE c.conductor_id = d.usuario_id)
  AND NOT EXISTS (SELECT 1 FROM pedidos p WHERE p.repartidor_id = d.usuario_id
                    AND p.estado IN ('aceptado','listo','en_camino'))`;

/** Condición SQL (sobre `repartidores d`) de «conectado de verdad», para quien cuente conectados. */
export const SQL_CONECTADO_REAL = `d.conectado = 1 AND d.ubicacion_en IS NOT NULL
  AND d.ubicacion_en > datetime('now', '-${MINUTOS_CONECTADO_SIN_UBICACION} minutes')`;

export async function desconectarSinUbicacion(
  env: Env | undefined,
  db: D1Database,
): Promise<{ desconectados: number }> {
  // Primero los candidatos, por el índice parcial de los conectados con ubicación (con «IS NULL OR …»
  // o con la escritura envolviendo la búsqueda se leía la tabla entera); después UNA escritura con la
  // lista exacta, que vuelve a mirar las condiciones y devuelve a quién desconectó. Conectarse
  // siempre guarda la ubicación (POST /repartidor/conectar), así que «conectado sin ubicación nunca»
  // no sale de la app.
  const limite = `-${MINUTOS_CONECTADO_SIN_UBICACION} minutes`;
  const { results: candidatos } = await db
    .prepare(
      `SELECT usuario_id AS id FROM repartidores
        WHERE conectado = 1 AND ubicacion_en IS NOT NULL AND ubicacion_en <= datetime('now', ?1)
        LIMIT ${POR_VUELTA}`,
    )
    .bind(limite)
    .all<{ id: string }>();
  if (!candidatos.length) return { desconectados: 0 };
  const { results } = await db
    .prepare(
      `UPDATE repartidores AS d SET conectado = 0
        WHERE d.usuario_id IN (${candidatos.map((_, k) => `?${k + 2}`).join(',')})
          AND d.conectado = 1 AND (d.ubicacion_en IS NULL OR d.ubicacion_en <= datetime('now', ?1))
          AND ${SIN_TRABAJO}
        RETURNING usuario_id AS id`,
    )
    .bind(limite, ...candidatos.map((c) => c.id))
    .all<{ id: string }>();
  if (env)
    for (const { id } of results)
      await notificar(env, db, { id, app: 'repartidor' }, (i) => ({
        titulo: i === 'en' ? 'You’re offline' : 'Te desconectamos',
        cuerpo:
          i === 'en'
            ? `We didn’t get your location for ${MINUTOS_CONECTADO_SIN_UBICACION} minutes, so you won’t get requests. Open Divoox Driver and go online to get them again.`
            : `No recibimos tu ubicación en ${MINUTOS_CONECTADO_SIN_UBICACION} minutos y dejaste de recibir viajes. Abre Divoox Driver y conéctate para volver a recibirlos.`,
        datos: { tipo: 'desconectado_sin_ubicacion' },
      })).catch((e: unknown) => console.error('conectado real: aviso en la app', String(e)));
  return { desconectados: results.length };
}

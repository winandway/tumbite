import { TIPO_DESPERTAR_UBICACION } from '@tumbite/compartido';
import type { Env } from './env';
import { despertarTelefonos } from './notificaciones';

/**
 * C-DESPERTAR-SIN-SENAL (15 dic 2026, orden de Richard por Gerencia; ficha
 * docs/investigaciones-rea/2026-12-15-desconexiones-conductor.md, punto 9) — todos los países ·
 * Driver Android.
 *
 * A los MINUTOS_DESPERTAR minutos sin ubicación de un conductor EN LÍNEA (justo cuando deja de
 * recibir ofertas, C-CONECTADO-REAL), el servidor manda a sus teléfonos Android un aviso SILENCIOSO de
 * datos con prioridad alta (sin título ni texto: no se ve ni suena). Android despierta a Driver aunque
 * esté cerrada y la app vuelve a levantar el servicio de ubicación con su notificación (es una de las
 * excepciones de Android 12 para arrancar un servicio en primer plano desde atrás). Si el teléfono
 * sigue callado, se repite cada CADA_MINUTOS minutos hasta las dos horas (C-SENAL-NO-DESCONECTA).
 *
 * SIN ESCRIBIR NADA (presupuesto de escrituras, coordinado con las sesiones de lecturas y de la base
 * saturada del 15 dic): no hay marca de «ya lo desperté». La vuelta del reloj es de un minuto y cada
 * conductor cae en una ventana de un minuto (5, 20, 35… minutos sin ubicación) una sola vez; si una
 * vuelta se salta, toca en la ventana siguiente. La consulta va por el índice parcial de los
 * conectados (`repartidores_conectados_ubicacion`) y lee solo a los que caen en una ventana.
 */
/**
 * C-DESPERTAR-NO-APAGA (24 dic 2026, emergencia; ficha
 * docs/investigaciones-rea/2026-12-24-ubicacion-que-no-se-pierde.md) — todos los países · Driver Android.
 * APAGADO: en las versiones de Driver hasta la 0.1.192, al recibir este aviso la app DETENÍA el
 * servicio de ubicación y después no podía volver a arrancarlo con la app detrás (la librería lo
 * prohíbe). El aviso que debía revivir el rastreo lo apagaba. No se enciende hasta que la versión
 * mínima de Driver sea una que ya no detiene el servicio al despertar, con prueba en teléfono real.
 */
export const DESPERTAR_ENCENDIDO = false;
export const MINUTOS_DESPERTAR = 5;
export const CADA_MINUTOS = 15;
/** Hasta aquí se insiste; a los 120 el reloj lo desconecta (C-SENAL-NO-DESCONECTA). */
export const HASTA_MINUTOS = 115;
/** Tope de teléfonos por vuelta (Expo acepta lotes de 100; mandarAExpo los parte). */
const POR_VUELTA = 300;
/** Un despertar que llega tarde ya no sirve: Expo lo descarta a los 5 minutos. */
const VIGENCIA_S = 300;

/** Los minutos sin ubicación en que toca despertar: 5, 20, 35… hasta HASTA_MINUTOS. */
export function minutosDeDespertar(): number[] {
  const r: number[] = [];
  for (let m = MINUTOS_DESPERTAR; m <= HASTA_MINUTOS; m += CADA_MINUTOS) r.push(m);
  return r;
}

/** Condición SQL (sobre `repartidores d`): su última ubicación cae en una ventana de un minuto. */
export function sqlEnVentanaDespertar(): string {
  return minutosDeDespertar()
    .map(
      (m) =>
        `(d.ubicacion_en <= datetime('now', '-${m} minutes') AND d.ubicacion_en > datetime('now', '-${m + 1} minutes'))`,
    )
    .join(' OR ');
}

export async function despertarSinSenal(
  env: Env | undefined,
  db: D1Database,
  encendido: boolean = DESPERTAR_ENCENDIDO,
): Promise<{ telefonos: number; enviados: number }> {
  if (!env || !encendido) return { telefonos: 0, enviados: 0 };
  const { results } = await db
    .prepare(
      `SELECT dv.token FROM repartidores d
         JOIN dispositivos dv ON dv.usuario_id = d.usuario_id AND dv.activo = 1
          AND dv.plataforma = 'android' AND (dv.app IS NULL OR dv.app = 'repartidor')
        WHERE d.conectado = 1 AND d.ubicacion_en IS NOT NULL
          AND (${sqlEnVentanaDespertar()})
        LIMIT ${POR_VUELTA}`,
    )
    .all<{ token: string }>();
  if (!results.length) return { telefonos: 0, enviados: 0 };
  const enviados = await despertarTelefonos(
    env,
    results.map((r) => r.token),
    { tipo: TIPO_DESPERTAR_UBICACION },
    VIGENCIA_S,
  );
  return { telefonos: results.length, enviados };
}

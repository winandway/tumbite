import { z } from 'zod';
import { TIPO_DESPERTAR_UBICACION, partesVersion, versionMenor } from '@tumbite/compartido';
import { TOPE_DESPERTAR_POR_MINUTO } from './despertarConTope';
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
 * vuelta se salta, toca en la ventana siguiente. Con el aviso
 * para todos, la consulta va por el índice parcial de los conectados (`repartidores_conectados_ubicacion`):
 * recorre a los que mandaron ubicación en las últimas dos horas y se queda con los de una ventana. Por
 * ciudades va por el índice de zona (`repartidores_zona_celda`): recorre a los conectados de esas zonas y
 * los ordena aparte. Comprobado con EXPLAIN QUERY PLAN.
 */
/**
 * C-DESPERTAR-NO-APAGA (24 dic 2026, emergencia; 28 dic, por versión; ficha
 * docs/investigaciones-rea/2026-12-24-ubicacion-que-no-se-pierde.md) — todos los países · Driver Android.
 * Las versiones de Driver hasta la 0.1.192, al recibir este aviso, DETENÍAN el servicio de ubicación y
 * no podían volver a arrancarlo con la app detrás: el aviso que debía revivir el rastreo lo apagaba.
 * Por eso sale SOLO a teléfonos con la versión VERSION_DESPERTAR o más nueva, comparada por números; un
 * teléfono sin app o sin versión conocida no lo recibe. Desde el 30 dic, la 0.1.232: la primera de tienda
 * que además LEVANTA el servicio muerto al recibirlo (C-SERVICIO-REVIVE).
 *
 * Además tiene interruptor (`config`, PUT /datos/admin/despertar-rastreo) para encenderlo por pasos:
 * apagado, solo las ciudades de una lista (la zona del conductor) o todas. APAGADO de fábrica en todas
 * partes: sin la fila, con un valor que no se entiende o si no se puede leer, no se manda nada. Se lee
 * en cada vuelta (una lectura por minuto), así que apagarlo vale en la vuelta siguiente.
 */
export const VERSION_DESPERTAR = '0.1.232';
export const CLAVE_DESPERTAR_RASTREO = 'despertar_rastreo';

export const esquemaDespertar = z.discriminatedUnion('modo', [
  z.object({ modo: z.literal('apagado') }),
  z.object({ modo: z.literal('zonas'), zonas: z.array(z.string().trim().min(1)).min(1).max(50) }),
  z.object({ modo: z.literal('todos') }),
]);
export type AjusteDespertar = z.infer<typeof esquemaDespertar>;

const APAGADO: AjusteDespertar = { modo: 'apagado' };

export function despertarDeValor(valor: string | null | undefined): AjusteDespertar {
  if (!valor) return APAGADO;
  try {
    const r = esquemaDespertar.safeParse(JSON.parse(valor));
    if (r.success) return r.data;
  } catch {
    // no es JSON: se trata igual que un valor que no se entiende
  }
  console.error('despertar: el interruptor tiene un valor que no se entiende, queda apagado');
  return APAGADO;
}

/** Lleva la hora: la réplica a los estados recuerda lo último que copió y volver al mismo valor se perdería. */
export const valorDespertar = (ajuste: AjusteDespertar, ahora = new Date()) =>
  JSON.stringify({ ...ajuste, en: ahora.toISOString() });

export async function leerDespertarRastreo(db: D1Database): Promise<AjusteDespertar> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_DESPERTAR_RASTREO)
    .first<{ valor: string }>();
  return despertarDeValor(f?.valor);
}

/** ¿Esta versión ya no detiene el servicio al despertar? Sin versión, o si no se entiende, no. */
export const versionPuedeDespertar = (version: string | null | undefined) =>
  partesVersion(version) !== null && !versionMenor(version, VERSION_DESPERTAR);

export const MINUTOS_DESPERTAR = 5;
export const CADA_MINUTOS = 15;
/** Hasta aquí se insiste; a los 120 el reloj lo desconecta (C-SENAL-NO-DESCONECTA). */
export const HASTA_MINUTOS = 115;
/** Cuántos se leen por vuelta para elegir; se despierta como mucho a TOPE_DESPERTAR_POR_MINUTO. */
const CANDIDATOS = 300;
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
): Promise<{ telefonos: number; enviados: number }> {
  const nadie = { telefonos: 0, enviados: 0 };
  if (!env) return nadie;
  let ajuste: AjusteDespertar;
  try {
    ajuste = await leerDespertarRastreo(db);
  } catch (e) {
    console.error('despertar: no se pudo leer el interruptor, no se manda', e);
    return nadie;
  }
  if (ajuste.modo === 'apagado') return nadie;
  const zonas = ajuste.modo === 'zonas' ? ajuste.zonas : [];
  // Primero los que llevan menos tiempo callados: si hay más que el tope, el resto cae en su próxima
  // ventana (15 minutos después).
  const { results } = await db
    .prepare(
      `SELECT dv.token, dv.version FROM repartidores d
         JOIN dispositivos dv ON dv.usuario_id = d.usuario_id AND dv.activo = 1
          AND dv.plataforma = 'android' AND dv.app = 'repartidor' AND dv.version IS NOT NULL
        WHERE d.conectado = 1 AND d.ubicacion_en IS NOT NULL
          ${ajuste.modo === 'zonas' ? `AND d.zona_id IN (${zonas.map(() => '?').join(', ')})` : ''}
          AND (${sqlEnVentanaDespertar()})
        ORDER BY d.ubicacion_en DESC
        LIMIT ${CANDIDATOS}`,
    )
    .bind(...zonas)
    .all<{ token: string; version: string }>();
  const pueden = results.filter((r) => versionPuedeDespertar(r.version));
  const tokens = pueden.slice(0, TOPE_DESPERTAR_POR_MINUTO).map((r) => r.token);
  if (!tokens.length) return nadie;
  if (pueden.length > tokens.length)
    console.warn(`despertar: ${pueden.length - tokens.length} teléfonos quedan para otra vuelta`);
  const enviados = await despertarTelefonos(
    env,
    tokens,
    { tipo: TIPO_DESPERTAR_UBICACION },
    VIGENCIA_S,
  );
  return { telefonos: tokens.length, enviados };
}

import { REFRESCO_LIBRE_S } from './rutas/operacion';
import { MINUTOS_UBICACION_VIGENTE } from './operaciones';

/**
 * C-SENAL-DE-VIDA (28 dic 2026, Gerencia por orden de Richard) — todos los países.
 *
 * El servidor guarda DOS horas distintas de cada conductor:
 *  - `repartidores.ubicacion_en`: la de su última posición REAL (la hora en que el GPS la leyó).
 *  - `repartidores.senal_en`: la de su última señal de vida («sigo vivo, sin lectura nueva»).
 *
 * La señal de vida llega con el latido del servicio nativo de Driver (C-RASTREO-NATIVO): cuando el GPS
 * no entrega una lectura fresca, manda su última posición con su edad verdadera y la marca `latido`.
 * Esa posición vieja NUNCA refresca `ubicacion_en`: «vivo sin GPS» deja de confundirse con «app muerta»
 * y con «acaba de pasar por aquí».
 *
 * Presupuesto de escrituras: el latido no suma. Pasa por la misma regla del conductor libre y quieto
 * (una escritura cada `REFRESCO_LIBRE_S` como mucho, contando la posición y la señal juntas).
 */

/** Vivo y quieto: hasta cuántos minutos de edad de la posición cuenta como ubicado para el despacho. */
export const MINUTOS_VIVO_Y_QUIETO = 5;

const msDe = (v: unknown): number | null => {
  if (!v) return null;
  const ms = Date.parse(`${String(v).replace(' ', 'T')}Z`);
  return Number.isFinite(ms) ? ms : null;
};

/**
 * ¿Hay que escribir esta señal de vida? No si el servidor ya supo de él (por posición o por señal) hace
 * menos del piso del conductor libre: ese latido no escribe nada.
 */
export function tocaAnotarSenal(
  ficha: { ubicacion_en?: unknown; senal_en?: unknown; conectado?: unknown },
  ahora = Date.now(),
): boolean {
  // Nunca se da por vivo a un desconectado: su señal no se guarda.
  if (Number(ficha.conectado) !== 1) return false;
  const ultima = Math.max(msDe(ficha.ubicacion_en) ?? 0, msDe(ficha.senal_en) ?? 0);
  return ahora - ultima >= REFRESCO_LIBRE_S * 1000;
}

/** Guarda la señal de vida si toca. Solo toca `senal_en`: ni la posición ni su hora. */
export async function anotarSenalDeVida(
  db: D1Database,
  conductorId: string,
  ficha: { ubicacion_en?: unknown; senal_en?: unknown; conectado?: unknown },
): Promise<boolean> {
  if (!tocaAnotarSenal(ficha)) return false;
  await db
    .prepare(
      `UPDATE repartidores SET senal_en = datetime('now') WHERE usuario_id = ?1 AND conectado = 1
          AND (senal_en IS NULL OR senal_en <= datetime('now', '-${REFRESCO_LIBRE_S} seconds'))`,
    )
    .bind(conductorId)
    .run();
  return true;
}

/**
 * Para el despacho: ¿este conductor cuenta como «ubicado ahora»? Sí con posición de menos de
 * `MINUTOS_UBICACION_VIGENTE`, como siempre. Y también el VIVO Y QUIETO: señal de vida dentro de esa
 * misma ventana y posición de hasta `MINUTOS_VIVO_Y_QUIETO` (el estándar de las apps abiertas del
 * rubro: el último punto vale hasta 5 minutos mientras el teléfono siga contestando). Pasado eso, entra
 * detrás, como quien tiene la app en el fondo.
 *
 * `conductor` es la expresión SQL del id del conductor y `ubicacionEn` la de la hora de su posición.
 */
export const sqlUbicadoAhora = (conductor: string, ubicacionEn: string): string =>
  `(${ubicacionEn} > datetime('now', '-${MINUTOS_UBICACION_VIGENTE} minutes')
    OR (${ubicacionEn} > datetime('now', '-${MINUTOS_VIVO_Y_QUIETO} minutes')
        AND EXISTS (SELECT 1 FROM repartidores sv WHERE sv.usuario_id = ${conductor}
                     AND sv.senal_en > datetime('now', '-${MINUTOS_UBICACION_VIGENTE} minutes'))))`;

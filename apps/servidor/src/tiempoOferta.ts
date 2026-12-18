import { baseReal } from './agrupador';
import {
  SEGUNDOS_OFERTA_DE_FABRICA,
  SEGUNDOS_OFERTA_FABRICA,
  type SegundosOferta,
  esquemaSegundosOferta,
  segundosDeLaOferta,
} from '@tumbite/compartido';

/**
 * C-OFERTA-SEGUNDOS-PANEL (16 dic 2026, Richard por Gerencia) — todos los países, viajes y envíos,
 * solo servidor. Cuánto dura la oferta de un viaje o envío antes de pasar al siguiente conductor.
 *
 * Historia (C-OFERTA-30-SEGUNDOS): el 15 dic Moto y Carro bajaron a 15 s con un «estándar de Uber y
 * DiDi» que era una inferencia; el dato de producción lo desmintió (de 190 aceptaciones con 30 s, solo
 * el 68 % entró en 15 s; promedio 13,2 s; 31 tardaron más de 20 s) y Richard lo devolvió a 30 el 16
 * dic. Ese mismo día pidió poder cambiarlo rápido desde el panel y probar con 35 s: «para darle más
 * chance a la persona de decidir».
 *
 * Desde entonces el tiempo vive en Configuración del superadmin («Segundos para aceptar un viaje»,
 * de 15 a 60): un valor general y, si hace falta, uno por servicio o por servicio y país. Cada cambio
 * queda en la auditoría con quién y cuándo. De fábrica, 35. La Comida (45 s) va por su lado.
 *
 * La lectura va en memoria un minuto por servidor: el reparto no consulta la base por cada oferta
 * (la base viene de saturarse). Guardar desde el panel la olvida en el momento.
 *
 * Driver no cuenta el tiempo por su lado: usa los segundos que le da el servidor
 * (C-OFERTA-TIEMPO-REAL). Las tres ofertas vencidas seguidas que desconectan
 * (C-OFERTAS-SIN-RESPUESTA) siguen en 3 y se cambian en el panel (C-TRABADAS-AUTO).
 */

/** Lo de fábrica: la oferta de un viaje o envío sin ajuste en el panel. */
export const SEGUNDOS_OFERTA_OPERACION = SEGUNDOS_OFERTA_DE_FABRICA;

/** La fila de `config` donde Configuración guarda los segundos. */
export const CLAVE_SEGUNDOS_OFERTA = 'oferta_segundos';

/** Cuánto se guarda en memoria lo leído (por servidor). */
export const CACHE_SEGUNDOS_OFERTA_MS = 60_000;

/** Los segundos que dura la oferta de este servicio en este país, con los ajustes dados. */
export function segundosOfertaOperacion(
  servicio: string,
  pais: string | null | undefined,
  ajustes: SegundosOferta = SEGUNDOS_OFERTA_FABRICA,
): number {
  return segundosDeLaOferta(ajustes, servicio, pais);
}

/** Lo guardado en `config`, leído y validado. Ilegible o vacío: lo de fábrica (y se dice). */
export function ajustesDeValor(valor: string | null | undefined): SegundosOferta {
  if (!valor) return SEGUNDOS_OFERTA_FABRICA;
  try {
    const r = esquemaSegundosOferta.safeParse(JSON.parse(valor));
    if (r.success) return r.data;
  } catch {
    // Cae al aviso de abajo.
  }
  console.error('oferta segundos: ajustes ilegibles, van los de fábrica');
  return SEGUNDOS_OFERTA_FABRICA;
}

const memoria = new WeakMap<D1Database, { hasta: number; ajustes: SegundosOferta }>();

/** Los ajustes vigentes: una lectura de la base por minuto y servidor. */
export async function leerSegundosOferta(
  db: D1Database,
  ahora = Date.now(),
): Promise<SegundosOferta> {
  const guardado = memoria.get(baseReal(db));
  if (guardado && guardado.hasta > ahora) return guardado.ajustes;
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_SEGUNDOS_OFERTA)
    .first<{ valor: string }>();
  const ajustes = ajustesDeValor(f?.valor);
  memoria.set(baseReal(db), { hasta: ahora + CACHE_SEGUNDOS_OFERTA_MS, ajustes });
  return ajustes;
}

/** Al guardar desde el panel: la siguiente oferta ya lee lo nuevo. */
export function olvidarSegundosOferta(db: D1Database) {
  memoria.delete(baseReal(db));
}

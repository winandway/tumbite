import { baseReal } from './agrupador';

/**
 * C-OFERTA-AVISO-NORMAL (27 dic 2026; todos los países · solo servidor): la vuelta atrás de la oferta
 * que pinta Driver encima del bloqueo. Con Driver quitada de recientes y el celular bloqueado, esa oferta
 * sale muda. Encendido, la oferta va a todo Driver como aviso normal, el de antes del 21 dic 2026.
 *
 * Nace apagado: sin la fila, con otro valor o si no se puede leer, todo sigue como está. Una lectura por
 * minuto y servidor, y solo al mandar una oferta a un teléfono que la pinta él.
 */
export const CLAVE_OFERTA_AVISO_NORMAL = 'oferta_aviso_normal';
/**
 * Todas llevan la misma etiqueta: en Android la nueva reemplaza a la vencida, que se queda en la bandeja.
 * Con las dos puestas, la primera edición de Android 16 las agrupa y la segunda sale muda (medido).
 */
export const ETIQUETA_OFERTA_NORMAL = 'divoox-oferta-normal';
const CACHE_MS = 60_000;

const memoria = new WeakMap<D1Database, { hasta: number; encendido: boolean }>();

export const avisoNormalDeValor = (valor: string | null | undefined) =>
  valor?.split('|')[0] === 'si';

/**
 * Lleva la hora del cambio: la réplica a los estados recuerda por servidor lo último que copió. Con un
 * «sí» pelado, encender, apagar y volver a encender seguido podía parecerle «sin cambios».
 */
export const valorAvisoNormal = (encendido: boolean, ahora = new Date()) =>
  `${encendido ? 'si' : 'no'}|${ahora.toISOString()}`;

export async function ofertaVaPorAvisoNormal(db: D1Database, ahora = Date.now()) {
  const guardado = memoria.get(baseReal(db));
  if (guardado && guardado.hasta > ahora) return guardado.encendido;
  let encendido = false;
  try {
    const f = await db
      .prepare('SELECT valor FROM config WHERE clave = ?')
      .bind(CLAVE_OFERTA_AVISO_NORMAL)
      .first<{ valor: string }>();
    encendido = avisoNormalDeValor(f?.valor);
  } catch (e) {
    console.error('oferta aviso normal: no se pudo leer, sigue como siempre', e);
  }
  memoria.set(baseReal(db), { hasta: ahora + CACHE_MS, encendido });
  return encendido;
}

/** Al cambiarlo: la siguiente oferta de este servidor ya lee lo nuevo. */
export function olvidarOfertaAvisoNormal(db: D1Database) {
  memoria.delete(baseReal(db));
}

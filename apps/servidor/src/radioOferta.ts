import { RADIO_OFERTA_FABRICA, type RadioOferta, esquemaRadioOferta } from '@tumbite/compartido';
import { baseReal } from './agrupador';

/**
 * C-RADIO-OFERTA-PRECIO (17 dic 2026, Richard por Gerencia) — todos los países, solo servidor y panel.
 * Lo guardado en Configuración («Distancia máxima hasta la recogida») para la regla del radio de la
 * oferta, que vive en una sola pieza (`radioDeLaOferta`, packages/compartido/src/radioOferta.ts).
 *
 * La lectura va en memoria un minuto por servidor, como los segundos de la oferta: el reparto no
 * consulta la base por cada oferta. Guardar desde el panel la olvida en el momento.
 */

/** La fila de `config` donde Configuración guarda los ajustes del radio. */
export const CLAVE_RADIO_OFERTA = 'oferta_radio';

/** Cuánto se guarda en memoria lo leído (por servidor). */
export const CACHE_RADIO_OFERTA_MS = 60_000;

/** Lo guardado en `config`, leído y validado. Ilegible o vacío: lo de fábrica (y se dice). */
export function radioDeValor(valor: string | null | undefined): RadioOferta {
  if (!valor) return RADIO_OFERTA_FABRICA;
  try {
    const r = esquemaRadioOferta.safeParse(JSON.parse(valor));
    if (r.success) return r.data;
  } catch {
    // Cae al aviso de abajo.
  }
  console.error('oferta radio: ajustes ilegibles, van los de fábrica');
  return RADIO_OFERTA_FABRICA;
}

const memoria = new WeakMap<D1Database, { hasta: number; cfg: RadioOferta }>();

/** Los ajustes vigentes: una lectura de la base por minuto y servidor. */
export async function leerRadioOferta(db: D1Database, ahora = Date.now()): Promise<RadioOferta> {
  const guardado = memoria.get(baseReal(db));
  if (guardado && guardado.hasta > ahora) return guardado.cfg;
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_RADIO_OFERTA)
    .first<{ valor: string }>();
  const cfg = radioDeValor(f?.valor);
  memoria.set(baseReal(db), { hasta: ahora + CACHE_RADIO_OFERTA_MS, cfg });
  return cfg;
}

/** Al guardar desde el panel: la siguiente oferta ya lee lo nuevo. */
export function olvidarRadioOferta(db: D1Database) {
  memoria.delete(baseReal(db));
}

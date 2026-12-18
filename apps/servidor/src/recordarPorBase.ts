import { baseReal } from './agrupador';

/**
 * C-RECORDAR-POR-BASE (14 dic 2026, orden de Gerencia) — todos los países. Lo que se lee en CADA carga
 * de pantalla y es igual para todos durante un rato (lo de una ciudad, el gasto del día para decidir
 * qué pedir) se recuerda como mucho 60 s en el aislado.
 *
 * - Atado al objeto de la base: en las pruebas cada mundo arranca limpio.
 * - Guarda el VALOR ya leído, nunca la promesa (C-SIN-PROMESA-COMPARTIDA).
 * - Un error no se recuerda: la próxima carga vuelve a leer.
 * - NUNCA para el control final de dinero o de gasto: dar un regalo o mandar un mensaje lee la base.
 * - NUNCA para la salud: un disparador que falta se ve en la llamada siguiente (C-LECTURAS-SALUD).
 */
export const RECORDAR_MS = 60_000;

const recordados = new WeakMap<object, Map<string, { hasta: number; valor: unknown }>>();

export async function recordarPorBase<T>(
  db: D1Database,
  clave: string,
  leer: () => Promise<T>,
  ahora: number = Date.now(),
  ms: number = RECORDAR_MS,
): Promise<T> {
  let deLaBase = recordados.get(baseReal(db));
  if (!deLaBase) {
    deLaBase = new Map();
    recordados.set(baseReal(db), deLaBase);
  }
  const g = deLaBase.get(clave);
  if (g && g.hasta > ahora) return g.valor as T;
  const valor = await leer();
  if (deLaBase.size > 2_000) deLaBase.clear();
  deLaBase.set(clave, { hasta: ahora + Math.min(ms, RECORDAR_MS), valor });
  return valor;
}

/** Olvida lo recordado de esta base (al cambiar algo a mano, o en las pruebas «pasado el minuto»). */
export function olvidarPorBase(db: D1Database) {
  recordados.delete(baseReal(db));
}

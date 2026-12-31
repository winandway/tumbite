import { z } from 'zod';
import { baseReal } from './agrupador';

/**
 * C-MODO-DESPIERTO (30 dic 2026, emergencia declarada por Richard) — todos los países · Driver Android.
 * EXPERIMENTO, apagado de fábrica: ¿los cortes en bloque (C-ENTREGA-EN-BLOQUE) son el procesador dormido?
 * A una parte fija de los conductores se le pide mantener despierto el procesador mientras esté
 * conectado; a los demás, nada. Los dos grupos se comparan el mismo día.
 *
 * Va dentro de la respuesta de la posición, que Driver ya recibe. PRESUPUESTO: ni petición ni consulta
 * de más; el ajuste viaja cada dos minutos dentro de una consulta que la ruta ya hace, y cero escrituras.
 * Apagado (o ilegible, o sin leer) la respuesta es la de siempre, y para Driver «no lo dice» es apagado.
 *
 * ANTES DE ENCENDERLO: este candado CUENTA para la regla de batería de Google Play (el papel la cita).
 */
export const CLAVE_DESPIERTO = 'despierto_rastreo';
export const DESPIERTO_MEMORIA_MS = 120_000;

export const esquemaDespierto = z.discriminatedUnion('modo', [
  z.object({ modo: z.literal('apagado') }),
  z.object({
    modo: z.literal('grupo'),
    /** Cuántos de cada cien van despiertos. Los demás son el grupo de comparación. */
    porcentaje: z.number().int().min(1).max(99).default(50),
    /** Marcas que entran (como las dice el teléfono: HONOR, TECNO…). Vacío = todas. */
    marcas: z
      .array(z.string().trim().min(1).max(40))
      .max(20)
      .transform((v) => [...new Set(v.map((x) => x.toLowerCase()))])
      .default([]),
  }),
]);
export type AjusteDespierto = z.infer<typeof esquemaDespierto>;
const APAGADO: AjusteDespierto = { modo: 'apagado' };

export function despiertoDeValor(valor: string | null | undefined): AjusteDespierto {
  if (!valor) return APAGADO;
  try {
    const r = esquemaDespierto.safeParse(JSON.parse(valor));
    if (r.success) return r.data;
  } catch {
    // no es JSON: igual que un valor que no se entiende
  }
  console.error('modo despierto: el ajuste tiene un valor que no se entiende, queda apagado');
  return APAGADO;
}

/** Lleva la hora, como `valorDespertar`: sin ella la réplica a los estados pierde la vuelta a «apagado». */
export const valorDespierto = (a: AjusteDespierto, ahora = new Date()) =>
  JSON.stringify({ ...a, en: ahora.toISOString() });

/** Del 0 al 99, siempre el mismo para la misma persona (FNV-1a con la clave del experimento). */
export function grupoDe(conductorId: string): number {
  let h = 0x811c9dc5;
  for (const ch of `${CLAVE_DESPIERTO}|${conductorId}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  // El último byte apenas mueve los bits altos: se mezclan antes de repartir.
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) % 100;
}

/** Lo que oye Driver. `si` = despierto; `false` = grupo de comparación. La marca la mira el teléfono. */
export type OrdenDespierto = { despierto?: { si: boolean; marcas: string[] } };

export const ordenDespierto = (a: AjusteDespierto, conductorId: string): OrdenDespierto =>
  a.modo === 'grupo'
    ? { despierto: { si: grupoDe(conductorId) < a.porcentaje, marcas: a.marcas } }
    : {};

export async function leerDespierto(db: D1Database): Promise<AjusteDespierto> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_DESPIERTO)
    .first<{ valor: string }>();
  return despiertoDeValor(f?.valor);
}

// Por la base REAL: la de cada petición es una envoltura nueva y se leería en cada posición.
const memoria = new WeakMap<D1Database, { hasta: number; ajuste: AjusteDespierto }>();

/**
 * ¿Toca volver a leer el ajuste? La ruta de la posición lo trae DENTRO de una consulta que ya hace
 * (`miFicha`): ni una llamada ni una sentencia más, tampoco con el servidor recién arrancado.
 */
export const tocaLeerDespierto = (db: D1Database, ahora = Date.now()) =>
  (memoria.get(baseReal(db))?.hasta ?? 0) <= ahora;

export function recordarDespierto(
  db: D1Database,
  valor: string | null | undefined,
  ahora = Date.now(),
) {
  memoria.set(baseReal(db), {
    hasta: ahora + DESPIERTO_MEMORIA_MS,
    ajuste: despiertoDeValor(valor),
  });
}

/** La pieza que se suma a la respuesta de la posición. Solo mira la memoria: no lee ni espera nada. */
export const decirDespierto = (db: D1Database, conductorId: string): OrdenDespierto =>
  ordenDespierto(memoria.get(baseReal(db))?.ajuste ?? APAGADO, conductorId);

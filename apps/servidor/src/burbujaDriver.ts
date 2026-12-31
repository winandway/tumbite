import { z } from 'zod';
import { baseReal } from './agrupador';

/**
 * C-BURBUJA-DRIVER (31 dic 2026, autorizado por Richard) — todos los países · Driver Android.
 * EXPERIMENTO, apagado de fábrica y SIN MEDIR: ¿con una ventana a la vista el teléfono duerme menos a
 * Driver? Solo entran las personas de dos listas: a unas se les pone la burbuja y a las otras no, para
 * compararlas el mismo día. A nadie más se le dice nada.
 *
 * Viaja como el de C-MODO-DESPIERTO: dentro de la respuesta de la posición, sin petición, sentencia ni
 * escritura de más. Los ids viven SOLO en la base: este repositorio es público.
 */
export const CLAVE_BURBUJA = 'burbuja_driver';
export const BURBUJA_MEMORIA_MS = 120_000;
/** Entre las dos listas (unas 25 mil letras en `config`; se lee cada dos minutos, nunca por posición). */
export const MAX_PERSONAS = 600;

const lista = z.array(z.string().trim().min(1).max(64)).min(1).max(MAX_PERSONAS);
export const esquemaBurbuja = z
  .discriminatedUnion('modo', [
    z.object({ modo: z.literal('apagado') }),
    z.object({ modo: z.literal('lista'), burbuja: lista, control: lista }),
  ])
  .refine((a) => a.modo === 'apagado' || a.burbuja.length + a.control.length <= MAX_PERSONAS, {
    message: `Entre las dos listas caben ${MAX_PERSONAS} personas.`,
  })
  .refine(
    (a) =>
      a.modo === 'apagado' ||
      new Set([...a.burbuja, ...a.control]).size === a.burbuja.length + a.control.length,
    { message: 'Hay una persona repetida o en las dos listas.' },
  );
export type AjusteBurbuja = z.infer<typeof esquemaBurbuja>;
const APAGADO: AjusteBurbuja = { modo: 'apagado' };

export function burbujaDeValor(valor: string | null | undefined): AjusteBurbuja {
  if (!valor) return APAGADO;
  try {
    const r = esquemaBurbuja.safeParse(JSON.parse(valor));
    if (r.success) return r.data;
  } catch {
    // no es JSON: igual que un valor que no se entiende
  }
  console.error('burbuja de Driver: el ajuste tiene un valor que no se entiende, queda apagada');
  return APAGADO;
}

/** Lleva la hora, como `valorDespierto`: sin ella la réplica a los estados pierde la vuelta a «apagado». */
export const valorBurbuja = (a: AjusteBurbuja, ahora = new Date()) =>
  JSON.stringify({ ...a, en: ahora.toISOString() });

export async function leerBurbuja(db: D1Database): Promise<AjusteBurbuja> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_BURBUJA)
    .first<{ valor: string }>();
  return burbujaDeValor(f?.valor);
}

// Por la base REAL: la de cada petición es una envoltura nueva y se leería en cada posición.
const memoria = new WeakMap<D1Database, { hasta: number; grupos: Map<string, boolean> }>();

/** ¿Toca volver a leer el ajuste? Lo trae `miFicha` dentro de una consulta que ya hace. */
export const tocaLeerBurbuja = (db: D1Database, ahora = Date.now()) =>
  (memoria.get(baseReal(db))?.hasta ?? 0) <= ahora;

export function recordarBurbuja(
  db: D1Database,
  valor: string | null | undefined,
  ahora = Date.now(),
) {
  const a = burbujaDeValor(valor);
  const grupos = new Map<string, boolean>();
  if (a.modo === 'lista') {
    for (const id of a.burbuja) grupos.set(id, true);
    for (const id of a.control) grupos.set(id, false);
  }
  memoria.set(baseReal(db), { hasta: ahora + BURBUJA_MEMORIA_MS, grupos });
}

/** Lo que oye Driver: `si` = con burbuja; `false` = grupo de comparación; sin el campo, nada. */
export type OrdenBurbuja = { burbuja?: { si: boolean } };

/** La pieza que se suma a la respuesta de la posición. Solo mira la memoria: no lee ni espera nada. */
export function decirBurbuja(db: D1Database, conductorId: string): OrdenBurbuja {
  const si = memoria.get(baseReal(db))?.grupos.get(conductorId);
  return si === undefined ? {} : { burbuja: { si } };
}

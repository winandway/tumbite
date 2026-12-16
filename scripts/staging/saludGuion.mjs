/**
 * C-GUIONES-SALUD-PROPIA (16 dic 2026, sesión DevEx por orden de Gerencia) — todos los países. Cada
 * guion de punta a punta revisa SUS piezas de /datos/salud (servicios, viajes, comida por país…).
 * Tres de ellos (Moto en Venezuela, Comida en Venezuela y Perú) exigían además que TODO el sitio
 * respondiera 200, y caían con «salud: 503» mudo cuando otra pieza, ajena al guion, estaba en rojo
 * un rato en la vista previa (que no tiene reloj que barra lo vencido). Los otros cuatro ya miraban
 * solo sus piezas. La salud entera la vigilan el semáforo de la vista previa y el canario.
 *
 * Con un 503 el guion ya no se cae a ciegas: dice qué piezas estaban en rojo
 * (C-SEMAFORO-DICE-LA-CAUSA) y sigue a revisar las suyas, que lo tumban si están mal.
 */

/** Las piezas en rojo de una respuesta de /datos/salud. */
export const piezasEnRojo = (d) =>
  Object.entries(d?.piezas ?? {})
    .filter(([, v]) => v === 'error')
    .map(([k]) => k)
    .sort();

/**
 * La respuesta de /datos/salud ({ estado, d }) lista para revisar las piezas del guion. Solo 200 o
 * 503 (el sitio respondió con sus piezas); cualquier otra cosa, o sin piezas, es un fallo de verdad.
 */
export function saludDelGuion(r, avisar = console.warn) {
  if (r.estado !== 200 && r.estado !== 503)
    throw new Error(`salud: ${r.estado} ${r.d?.error ?? ''}`.trim());
  if (!r.d?.piezas || typeof r.d.piezas !== 'object')
    throw new Error(`salud: ${r.estado} sin piezas`);
  if (r.estado === 503)
    avisar(
      `salud: 503 por ${piezasEnRojo(r.d).join(', ') || '(ninguna pieza en «error»)'}; este guion revisa solo las suyas`,
    );
  return r.d;
}

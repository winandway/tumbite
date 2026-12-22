/**
 * C-VOZ-BIENVENIDA (22 dic 2026, Richard) — todos los países. La clave del audio de un nombre de
 * pila: «María José Pérez» → «maria». La usan la app (para saber si hay audio de ese nombre) y el
 * guion que genera las voces (scripts/voz/generar-voces.mjs), así las dos dicen lo mismo.
 * Solo el primer nombre, sin acentos ni signos; nada más del pasajero sale de aquí.
 */
export function claveNombre(nombreCompleto: string | null | undefined): string | null {
  const primero = String(nombreCompleto ?? '')
    .trim()
    .split(/\s+/)[0];
  if (!primero) return null;
  const clave = primero
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
  return clave.length >= 2 && clave.length <= 20 ? clave : null;
}

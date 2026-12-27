/**
 * C-ESCUDO-LIBRE (27 dic 2026) — todos los países · Driver. El escudo de «Seguridad» es la entrada al
 * número de emergencias: en el viaje va siempre entero. En una pantalla muy baja con la letra al máximo,
 * la hoja crece y los − y + del mapa le quedaban encima. Cuando no caben los dos, los − y + no salen
 * (el mapa se sigue acercando con dos dedos). Donde caben, nada se mueve.
 */

/** Los − y +: cuánto bajan del letrero y su alto (los de `ZoomViaje`). */
export const ZOOM_BAJA = 6;
export const ZOOM_ALTO = 48;
/** El escudo: separación de la hoja y lado del botón (`BotonRedondoMapa`). */
export const ESCUDO_SUBE = 12;
export const ESCUDO_LADO = 48;

/** ¿Caben los − y + sin tocar el escudo? Sin la medida de la pantalla todavía, como siempre. */
export function cabeElZoom(m: {
  altoPantalla: number | null;
  altoLetrero: number;
  altoHoja: number;
  huecoLogo: number;
}): boolean {
  if (m.altoPantalla == null) return true;
  const finDelZoom = m.altoLetrero + ZOOM_BAJA + ZOOM_ALTO;
  const inicioDelEscudo = m.altoPantalla - m.altoHoja - ESCUDO_SUBE - m.huecoLogo - ESCUDO_LADO;
  return finDelZoom <= inicioDelEscudo;
}

/** Lo que baja el letrero del borde de arriba: el escudo nunca sube más que él. */
const MARGEN_ARRIBA = 8;
/** El asa y el botón de la acción caben siempre, aunque la ventana sea diminuta. */
const HOJA_MINIMA = 160;

/**
 * Lo más que puede medir la hoja corta sin sacar el escudo de la pantalla. Con la letra al máximo y un
 * mensaje nuevo crecía hasta arriba: pasado este tope, su contenido se desliza. Por debajo no cambia nada.
 */
export function topeDeLaHoja(altoPantalla: number | null, huecoLogo: number): number | undefined {
  if (altoPantalla == null) return undefined;
  return Math.max(
    HOJA_MINIMA,
    altoPantalla - MARGEN_ARRIBA - ESCUDO_LADO - huecoLogo - ESCUDO_SUBE,
  );
}

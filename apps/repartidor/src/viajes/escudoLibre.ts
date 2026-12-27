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
/** «Navegar»: cuánto baja del letrero y su alto (los de `ViajeActivo` y `BotonNavegarMapa`). */
export const NAVEGAR_BAJA = 4;
export const NAVEGAR_ALTO = 48;
/** Aire entre «Navegar» y la fila del chat y la llamada, cuando van justos. */
export const AIRE_NAVEGAR = 4;
/** El chat, la llamada y «centrar»: lado del botón y aire entre ellos. */
export const BOTON_LADO = 48;
export const BOTON_AIRE = 10;

/** Hasta dónde llega lo de arriba a la derecha: «Navegar», o el letrero si no sale. */
const finDeArriba = (altoLetrero: number, conNavegar: boolean) =>
  conNavegar ? altoLetrero + NAVEGAR_BAJA + NAVEGAR_ALTO : altoLetrero;

/**
 * Lo más que puede medir la hoja corta. Encima quedan siempre enteros el letrero, «Navegar» y la fila del
 * chat y la llamada, y el escudo bajo el letrero. Pasado este tope, el resumen se desliza por dentro; el
 * botón de la acción no (`HojaViaje` nunca mide menos que el asa y ese botón). Antes de «Iniciar» no hay
 * letrero ni «Navegar» (`altoLetrero: null`): basta con que el escudo no se salga.
 */
export function topeDeLaHoja(m: {
  altoPantalla: number | null;
  altoLetrero: number | null;
  conNavegar: boolean;
  huecoLogo: number;
}): number | undefined {
  if (m.altoPantalla == null) return undefined;
  const escudo = ESCUDO_LADO + m.huecoLogo + ESCUDO_SUBE;
  if (m.altoLetrero == null)
    return Math.max(HOJA_MINIMA, m.altoPantalla - MARGEN_ARRIBA - ESCUDO_LADO - ESCUDO_SUBE);
  const bajoElLetrero = m.altoLetrero + escudo;
  const bajoNavegar =
    finDeArriba(m.altoLetrero, m.conNavegar) + AIRE_NAVEGAR + BOTON_LADO + ESCUDO_SUBE;
  return Math.max(
    HOJA_MINIMA,
    m.altoPantalla - (m.conNavegar ? Math.max(bajoElLetrero, bajoNavegar) : bajoElLetrero),
  );
}

/**
 * ¿El chat, la llamada y «centrar» van en fila? Van uno sobre otro, como siempre, mientras no toquen
 * «Navegar» (o el letrero); si lo tocarían, se acuestan en una fila sobre la hoja.
 */
export function chatEnFila(m: {
  altoPantalla: number | null;
  altoLetrero: number;
  altoHoja: number;
  conNavegar: boolean;
  botones: number;
}): boolean {
  if (m.altoPantalla == null) return false;
  const columna = m.botones * BOTON_LADO + (m.botones - 1) * BOTON_AIRE;
  const arriba = m.altoPantalla - m.altoHoja - ESCUDO_SUBE - columna;
  return arriba < finDeArriba(m.altoLetrero, m.conNavegar);
}

/**
 * ¿La hoja corta ya llegó a su tope? Entonces el final del resumen queda escondido hasta deslizar: lo que
 * el conductor tiene que entender ya (el pasajero confirmó, no hay código que pedir) pasa arriba. Mover ese
 * aviso no cambia el alto del resumen, así que esto no va y viene.
 */
export function hojaEnSuTope(altoHoja: number, tope: number | undefined): boolean {
  return tope != null && altoHoja >= Math.floor(tope);
}

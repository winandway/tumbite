/**
 * C-CAMILA-ANDROID-SIN-PERMISO (26 dic 2026) — todos los países. Cuánto ocupa la caja de mensajes del chat de
 * ayuda: lo que sobra de la pantalla después de lo de arriba (el título y los avisos) y lo de abajo (la línea,
 * la casilla y «Enviar»). Con una altura fija, una conversación larga empujaba la línea y «Enviar» fuera de la
 * vista al abrir el chat; así se ven sin deslizar. Los mensajes se deslizan dentro de su caja.
 */
export const ALTO_MENSAJES_MAXIMO = 460;
/** Por debajo no se podría leer una respuesta: ahí la pantalla entera se desliza, como siempre. */
export const ALTO_MENSAJES_MINIMO = 120;
/** Márgenes del chat (16 arriba y abajo) y los dos espacios de 10 alrededor de la caja. */
export const MARGENES_DEL_CHAT = 52;

export function altoDeMensajes(m: { libre: number; arriba: number; abajo: number }): number {
  // Mientras algo no se haya medido, la altura de siempre.
  if (m.libre <= 0 || m.arriba <= 0 || m.abajo <= 0) return ALTO_MENSAJES_MAXIMO;
  const sobra = Math.floor(m.libre - m.arriba - m.abajo - MARGENES_DEL_CHAT);
  return Math.min(ALTO_MENSAJES_MAXIMO, Math.max(ALTO_MENSAJES_MINIMO, sobra));
}

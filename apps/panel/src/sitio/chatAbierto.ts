/**
 * C-ANUNCIO-NO-TAPA-CHAT (26 dic 2026, Richard) — todos los países. Lo único que comparten el chat de
 * soporte y un anuncio emergente de la web: si el chat ya se abrió en esta carga de la página. Vive en
 * memoria, así que la próxima carga empieza de cero, y solo cambia con un toque: nunca en el servidor.
 */
let seAbrio = false;
const oyentes = new Set<() => void>();

/** Lo llama el chat al abrirse. */
export function avisarChatAbierto() {
  seAbrio = true;
  oyentes.forEach((o) => o());
}

/** Todo anuncio emergente lo mira justo antes de contar y mostrarse: si es verdad, no sale. */
export const chatSeAbrio = () => seAbrio;

/** Avisa cuando se abre el chat, para quitar el anuncio que esté puesto. Devuelve cómo dejar de oír. */
export function alAbrirChat(oyente: () => void) {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

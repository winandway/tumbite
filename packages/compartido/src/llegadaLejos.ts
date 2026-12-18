/**
 * C-LLEGUE-LEJOS-HONESTO (17 dic 2026, voz del cliente por un conductor de Guayana). Una sola pieza
 * para el servidor, Driver y la app del pasajero: a qué distancia del punto «Llegué» queda como
 * «lejos» (el mismo radio de «el conductor está llegando») y cómo se escribe una distancia corta.
 */

/** A más de esta distancia del punto de recogida, «Llegué» queda como «lejos» (C-LLEGUE-LEJOS, 9 dic). */
export const METROS_LLEGUE_LEJOS = 300;

/** «450 m» o «1,2 km» (en inglés «1.2 km»). Redondea a 10 m por debajo de 1 km y a 100 m desde ahí. */
export function textoDistanciaLlegada(metros: number, idioma: string): string {
  const m = Math.max(0, metros);
  if (m < 1000) return `${Math.max(10, Math.round(m / 10) * 10)} m`;
  const km = (Math.round(m / 100) / 10).toLocaleString(idioma === 'en' ? 'en-US' : 'es', {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  });
  return `${km} km`;
}

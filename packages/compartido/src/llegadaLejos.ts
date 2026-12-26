import { textoDistanciaCorta, usaMillas } from './distancia';

/**
 * C-LLEGUE-LEJOS-HONESTO (17 dic 2026, voz del cliente por un conductor de Guayana). Una sola pieza
 * para el servidor, Driver y la app del pasajero: a qué distancia del punto «Llegué» queda como
 * «lejos» (el mismo radio de «el conductor está llegando») y cómo se escribe una distancia corta.
 */

/** A más de esta distancia del punto de recogida, «Llegué» queda como «lejos» (C-LLEGUE-LEJOS, 9 dic). */
export const METROS_LLEGUE_LEJOS = 300;

/**
 * «450 m» o «1,2 km» (en inglés «1.2 km»); en Estados Unidos y Puerto Rico, «328 ft» o «1.1 mi». La
 * unidad la decide el PAÍS del viaje (C-DISTANCIA-POR-PAIS), no el idioma: hay que pasarlo siempre.
 */
export function textoDistanciaLlegada(
  metros: number,
  idioma: string,
  pais: string | null | undefined,
): string {
  const corto = idioma === 'en' ? 'en' : 'es';
  if (usaMillas(pais, corto)) return textoDistanciaCorta(metros, corto, pais);
  const m = Math.max(0, metros);
  if (m < 1000) return `${Math.max(10, Math.round(m / 10) * 10)} m`;
  const km = (Math.round(m / 100) / 10).toLocaleString(idioma === 'en' ? 'en-US' : 'es', {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  });
  return `${km} km`;
}

/** Desde dónde se inicia «lejos» del punto (el servidor lo mide en 1 km), en la unidad del país. */
export function umbralInicioLejos(idioma: string, pais: string | null | undefined): string {
  const corto = idioma === 'en' ? 'en' : 'es';
  if (!usaMillas(pais, corto)) return '1 km';
  return corto === 'en' ? '0.6 miles' : '0.6 millas';
}

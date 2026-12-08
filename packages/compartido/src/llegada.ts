import { distanciaKm } from './catalogo';

/**
 * Qué tan cerca hay que estar para recoger en el restaurante y para entregar en la puerta.
 * 200 metros: el GPS del celular en la ciudad se equivoca de 10 a 50 m, y en edificios un poco
 * más; con menos, un repartidor parado en la puerta podría quedar «lejos» por culpa del GPS.
 */
export const RADIO_LLEGADA_M = 200;

/**
 * C-VIAJE-DESTINO (5 dic 2026, orden de Richard): al terminar un viaje de pasajero, el conductor
 * tiene que estar a 100 m o menos del destino. Sin esto, cualquiera aceptaba y terminaba en el mismo
 * punto de recogida: la carrera quedaba «terminada» sin haber ido a ninguna parte (y el regalo de
 * 5 USD se podía usar con pasajeros fantasma). 100 m cubre el error normal del GPS en la ciudad.
 */
export const RADIO_DESTINO_VIAJE_M = 100;

/**
 * C-VIAJE-DESTINO-TOLERANTE (6 dic 2026, decisión de Gerencia): el radio crece con la precisión que
 * informa el celular (con mala señal el GPS dice «estoy a 80 m de error»), con un tope de 300 m.
 */
export const RADIO_TOPE_M = 300;

/**
 * C-INICIO-FUERA-DEL-PUNTO (8 dic 2026, emergencia de Guayana): el conductor ya probó que estuvo en
 * la recogida al tocar «Llegué». Si el pasajero sale a buscarlo (una universidad, un conjunto
 * cerrado), «Iniciar» se acepta lejos del punto: con el código del pasajero, a cualquier distancia;
 * sin código, hasta 1 km. Queda marcado para revisión. Antes el viaje quedaba trabado sin salida.
 */
export const RADIO_INICIO_SIN_CODIGO_M = 1000;

/** Radio de llegada más la precisión informada, sin pasar del tope (y nunca menos que el radio). */
export function radioConPrecision(base: number, precisionM?: number | null): number {
  const p =
    typeof precisionM === 'number' && Number.isFinite(precisionM) && precisionM > 0
      ? precisionM
      : 0;
  return Math.max(base, Math.min(base + p, RADIO_TOPE_M));
}

export type Punto = { lat: number; lng: number };

/** Metros entre dos puntos, redondeados. */
export function metrosEntre(a: Punto, b: Punto): number {
  return Math.round(distanciaKm(a, b) * 1000);
}

/** ¿Está dentro del radio? Si el destino no tiene coordenadas, no se puede exigir (se deja). */
export function llego(donde: Punto | null, destino: Punto | null, radio = RADIO_LLEGADA_M) {
  if (!destino) return true;
  if (!donde) return false;
  return metrosEntre(donde, destino) <= radio;
}

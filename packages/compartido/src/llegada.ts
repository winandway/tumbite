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

/**
 * C-VOZ-DEL-CLIENTE (17 dic 2026, voz del cliente por un conductor de Guayana): el pasajero tiene que
 * ver cuánto falta («a 1,2 km»), no solo «tu conductor llegó». Pieza única del texto de la distancia
 * (metros por debajo de 1 km, kilómetros con un decimal desde ahí) y de cuándo el conductor «está
 * llegando». Pura: la usan la pantalla del viaje y su candado.
 */

import { METROS_LLEGUE_LEJOS, textoDistanciaLlegada } from '@tumbite/compartido';

/** A esta distancia (o menos) del punto, el conductor «está llegando» (el mismo radio de «llegó»). */
export const METROS_CONDUCTOR_LLEGANDO = METROS_LLEGUE_LEJOS;

/** «450 m», «1,2 km» o, en Estados Unidos, «0.8 mi»: la pieza única de `@tumbite/compartido`. */
export const textoDistancia = textoDistanciaLlegada;

/** ¿Va en camino y ya está a 300 m o menos del punto? (se le dice «está llegando»). */
export function conductorLlegando(estado: string, metros: number | null | undefined): boolean {
  return estado === 'asignado' && metros != null && metros <= METROS_CONDUCTOR_LLEGANDO;
}

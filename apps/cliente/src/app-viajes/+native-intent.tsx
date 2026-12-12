import { rutaInternaDeEnlace } from '@tumbite/compartido';
import { rutaDeViajes } from '../soloViajes/rutas';

/**
 * C-ENLACES-ABREN-APP en la variante «viajes» (C-IPHONE-SOLO-VIAJES): el enlace con que se abrió la
 * app entra a su pantalla solo si es de viajes; cualquier otro (un pedido, un restaurante, una
 * tienda) entra al inicio.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    return rutaDeViajes(rutaInternaDeEnlace('cliente', path));
  } catch {
    return '/';
  }
}

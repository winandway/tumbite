/**
 * C-IPHONE-SOLO-VIAJES (11 dic 2026, condición del auditor de tiendas): la configuración de la cuenta
 * abierta DESDE una app, sin el menú del panel ni enlaces a otras partes del sitio. La pide quien la
 * abre, con «?vista=app» en la dirección: se ve igual para todo el que la abra así, sea cual sea su
 * aparato o su cuenta. Solo existe para la configuración de la cuenta.
 */
export const RUTA_VISTA_APP = '/panel/settings';

export function esVistaDeApp(ruta: string, busqueda: string): boolean {
  return ruta === RUTA_VISTA_APP && new URLSearchParams(busqueda).get('vista') === 'app';
}

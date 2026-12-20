/**
 * C-DRIVER-MAPA-A-LA-VISTA (20 dic 2026, orden de Richard) — todos los países · solo Driver.
 *
 * Conectado y esperando ofertas, el conductor quiere ver el MAPA. La hoja de abajo llegaba a ocupar
 * toda la pantalla (los servicios, el nivel, los avisos) y lo tapaba. Mientras espera, la hoja se
 * queda corta: arriba el estado, lo de hoy y desconectarse; el resto sigue ahí, deslizando dentro de
 * la hoja o tocando «Ver todo». Nada se quita ni se esconde: solo cambia el alto.
 *
 * Fuera de la espera (desconectado, en pausa, con un pedido o un viaje) la hoja va como siempre.
 */
export const ALTO_HOJA_ESPERA = '46%' as const;
export const ALTO_HOJA_COMPLETA = '100%' as const;

/** ¿Está conectado y libre, esperando que le llegue una oferta? */
export function esperandoOfertas(
  estado:
    | { conectado?: boolean | null; ocupadoEn?: string | null; pausado?: boolean | null }
    | null
    | undefined,
  conPedidoActivo: boolean,
): boolean {
  return Boolean(estado?.conectado && !estado.ocupadoEn && !estado.pausado && !conPedidoActivo);
}

/** El alto máximo de la hoja del inicio: corta mientras espera, salvo que la abra. */
export function altoHojaInicio(esperando: boolean, abierta: boolean) {
  return esperando && !abierta ? ALTO_HOJA_ESPERA : ALTO_HOJA_COMPLETA;
}

/** El texto del botón que abre y cierra la hoja mientras espera. */
export function textoHojaEspera(idioma: 'es' | 'en', abierta: boolean): string {
  if (idioma === 'en') return abierta ? 'Show the map' : 'Show everything';
  return abierta ? 'Ver el mapa' : 'Ver todo';
}

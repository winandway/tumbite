/**
 * C-AVISOS-VIAJE (24 nov 2026) — todos los países. A dónde lleva un aviso de viaje al tocarlo (desde
 * la bandeja del teléfono o desde la campana): a la pantalla de ESE viaje. Los avisos de viaje traen
 * `tipo: 'viaje'` y `viajeId`; los nuevos traen además `servicio` (moto, carro o envios). Un aviso que
 * no es de viaje, o con un id que no tiene forma de id, no lleva a ningún lado (devuelve null).
 */
import { SOLO_VIAJES } from '../variante';

export const ID_VIAJE = /^[\w-]{8,64}$/;

/** C-IPHONE-SOLO-VIAJES: lo que recibe el inicio cuando el enlace era de otro servicio. */
export const AVISO_OTRO_SERVICIO = 'otro-servicio';

export function rutaDelViaje(d: Record<string, unknown>) {
  if (d.tipo !== 'viaje' || typeof d.viajeId !== 'string' || !ID_VIAJE.test(d.viajeId)) return null;
  const servicio =
    // C-MOTOCARGA: el aviso de una motocarga abre su propia pantalla.
    d.servicio === 'carro' ||
    (!SOLO_VIAJES &&
      (d.servicio === 'envios' ||
        d.servicio === 'carga' ||
        d.servicio === 'motocarga' ||
        d.servicio === 'motocarro'))
      ? d.servicio
      : 'moto';
  // C-CHAT-VIAJE-LLEGA: un aviso de mensaje abre el viaje con el chat abierto. Lleva la hora del toque
  // (no un «1» fijo): si el pasajero cerró el chat y toca otro aviso, el valor cambia y el chat se
  // vuelve a abrir, como en Driver.
  return {
    pathname: '/ride' as const,
    params: {
      servicio,
      viaje: d.viajeId,
      ...(d.mensaje === '1' ? { chat: String(Date.now()) } : {}),
    },
  };
}

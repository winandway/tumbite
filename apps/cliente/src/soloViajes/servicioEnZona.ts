import type { RespuestaServicios } from '@tumbite/compartido';

/** Lo que se sabe de un servicio en la zona de la persona. */
export type ServicioEnZona = 'abierto' | 'sin_servicio' | 'en_pausa';

/**
 * C-IPHONE-SOLO-VIAJES (30 dic 2026, guía 5.6 de Apple): si en la zona de la persona no hay Moto o
 * Carro, el botón del inicio lo dice ahí mismo, en vez de esperar a que escriba su recogida. Sale de
 * lo que ya responde el servidor (GET /datos/servicios) y vale igual para todas las cuentas.
 *
 * `sabemosDonde`: la respuesta es de su ubicación o de la zona de su cuenta. Sin eso (visita sin
 * permiso de ubicación) o sin respuesta todavía, no se afirma nada: el botón queda como siempre.
 */
export function servicioEnZona(
  catalogo: RespuestaServicios | null,
  id: string,
  sabemosDonde: boolean,
): ServicioEnZona {
  const s = catalogo?.servicios.find((x) => x.id === id);
  if (!s || !sabemosDonde) return 'abierto';
  if (s.accion === 'en_pausa') return 'en_pausa';
  // «actualizar_app» abre: la pantalla de viaje es la que explica la versión.
  return s.accion === 'abrir' || s.accion === 'actualizar_app' ? 'abierto' : 'sin_servicio';
}

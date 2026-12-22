/**
 * C-VIAJE-SIN-PIN (21 dic 2026): los mensajes del viaje sin código, en español. Su inglés vive en
 * `mensajesEnViajeSinPin.ts` (candado C-INGLES-PRINCIPAL).
 */
export const TEXTO_SIN_PIN = {
  /** Lejos del punto (más de 1 km) y sin código: Driver pregunta si el pasajero ya va. */
  confirmarLejos:
    'Estás a más de 1 km del punto de recogida. Si tu pasajero ya va contigo, confírmalo para iniciar el viaje.',
  /** Sin código, el viaje no se salta «Llegué»: el pasajero recibe el aviso y empieza su espera. */
  primeroLlegue: 'Primero marca «Llegué» cuando estés con tu pasajero.',
  noEmpezo: 'Tu viaje todavía no empezó.',
  paraOtro: 'Este viaje es para otra persona.',
} as const;

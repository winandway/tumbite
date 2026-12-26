import { umbralInicioLejos } from '@tumbite/compartido';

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
  /** «No estoy en el vehículo» pasado el plazo después de terminar. */
  yaPasoElPlazo: 'Este viaje ya terminó. Si algo no estuvo bien, escríbenos desde Ayuda.',
  /** El viaje de un menor empieza con su código: no hay «Mi pasajero no está en el vehículo». */
  deMenor:
    'Este viaje es de un menor y empieza con su código. Si algo no va bien, escríbenos desde la ayuda.',
  /** Una app vieja que todavía muestra el interruptor del código. */
  sinInterruptor: 'Los viajes ya no usan código de inicio.',
} as const;

/**
 * C-DISTANCIA-POR-PAIS (26 dic 2026): los mensajes del inicio lejos dicen «1 km»; en Estados Unidos y
 * Puerto Rico, «0.6 millas». La unidad la decide el país del viaje, no el idioma.
 */
export const enUnidadDelPais = (texto: string, pais: string | null | undefined): string =>
  texto.replace('1 km', umbralInicioLejos('es', pais));

import { TEXTO_SIN_PIN } from './viajeSinPinTextos';

/**
 * C-VIAJE-SIN-PIN (21 dic 2026): los mensajes del viaje sin código, en inglés. Se suman a
 * MENSAJES_EN (candado C-INGLES-PRINCIPAL).
 */
export const MENSAJES_EN_VIAJE_SIN_PIN: [string, string][] = [
  [
    TEXTO_SIN_PIN.confirmarLejos,
    'You’re more than 0.6 miles (1 km) from the pickup point. If your rider is already with you, confirm it to start the ride.',
  ],
  [TEXTO_SIN_PIN.primeroLlegue, 'First mark “I’ve arrived” when you’re with your rider.'],
  [TEXTO_SIN_PIN.noEmpezo, 'Your ride hasn’t started yet.'],
  [
    TEXTO_SIN_PIN.yaPasoElPlazo,
    'This ride has already ended. If something wasn’t right, contact us from Help.',
  ],
  [
    TEXTO_SIN_PIN.deMenor,
    'This ride is for a minor and starts with their code. If something isn’t right, contact us from Help.',
  ],
  [TEXTO_SIN_PIN.sinInterruptor, 'Rides no longer use a start code.'],
];

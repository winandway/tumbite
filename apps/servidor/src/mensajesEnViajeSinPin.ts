import { enUnidadDelPais, TEXTO_SIN_PIN } from './viajeSinPinTextos';

/**
 * C-VIAJE-SIN-PIN (21 dic 2026): los mensajes del viaje sin código, en inglés. Se suman a
 * MENSAJES_EN (candado C-INGLES-PRINCIPAL).
 */
export const MENSAJES_EN_VIAJE_SIN_PIN: [string, string][] = [
  [
    TEXTO_SIN_PIN.confirmarLejos,
    'You’re more than 1 km from the pickup point. If your rider is already with you, confirm it to start the ride.',
  ],
  // C-DISTANCIA-POR-PAIS: los mismos mensajes del inicio lejos, en millas (Estados Unidos).
  [
    enUnidadDelPais(TEXTO_SIN_PIN.confirmarLejos, 'US'),
    'You’re more than 0.6 miles from the pickup point. If your rider is already with you, confirm it to start the ride.',
  ],
  [
    'Empiezas a más de 0.6 millas del punto marcado: tu pasajero tiene que aceptar el precio desde aquí en su app. Pídele que lo confirme y vuelve a deslizar.',
    'You’re starting more than 0.6 miles from the pickup point: your rider has to accept the price from here in their app. Ask them to confirm it and slide again.',
  ],
  [
    'Tu pasajero no aceptó el precio desde aquí. Empieza a menos de 0.6 millas del punto marcado, con el mismo precio, o suelta el viaje.',
    'Your rider didn’t accept the price from here. Start within 0.6 miles of the pickup point, at the same price, or release the ride.',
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

import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
export default {
  clave: 'novedad-2026-12-31-deuda-nunca-se-descuenta',
  desde:
    'El cargo pendiente del pasajero ya no se te descuenta nunca, tampoco en efectivo (2026-12-31)',
  tituloEs: 'Lo que debe un pasajero ya no se te descuenta',
  cuerpoEs:
    'Si un pasajero debía la cancelación de otro viaje, ese cargo se sumaba a su viaje en efectivo y se te descontaba de tus ganancias. Desde ahora eso no pasa con ninguna forma de pago. Cobras el precio de tu viaje y la espera, si la hubo. Lo que el pasajero debe se lo cobra Divoox.',
  tituloEn: 'What a rider owes is no longer taken out of your earnings',
  cuerpoEn:
    'If a rider owed a fee for canceling another ride, it was added to their cash ride and taken out of your earnings. From now on that doesn’t happen with any payment method. You collect the price of your ride, plus waiting time if there was any. Divoox collects what the rider owes.',
} satisfies NovedadConductores;

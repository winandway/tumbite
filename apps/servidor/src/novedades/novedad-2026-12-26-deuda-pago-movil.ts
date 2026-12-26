import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
export default {
  clave: 'novedad-2026-12-26-deuda-pago-movil',
  desde:
    'El cargo pendiente del pasajero ya no se te descuenta en viajes por pago móvil (2026-12-26)',
  tituloEs: 'El cargo pendiente del pasajero solo se suma en efectivo',
  cuerpoEs:
    'Si un pasajero debía una cancelación anterior, ese cargo se sumaba a su próximo viaje y se te descontaba de tus ganancias. Desde ahora eso pasa solo en viajes en efectivo, donde recibes el dinero en la mano. En un viaje por pago móvil o pagado con Saldo Divoox no se te descuenta nada: cobras el precio del viaje y listo.',
  tituloEn: 'A rider’s pending fee is only added on cash rides',
  cuerpoEn:
    'If a rider owed a fee from an earlier cancellation, it was added to their next ride and taken out of your earnings. From now on that happens only on cash rides, where you get the money in hand. On a ride paid by mobile payment or with Divoox Balance nothing is taken out: you collect the ride price and that’s it.',
} satisfies NovedadConductores;

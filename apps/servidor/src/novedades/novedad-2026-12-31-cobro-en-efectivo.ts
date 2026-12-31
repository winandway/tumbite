import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
export default {
  clave: 'novedad-2026-12-31-cobro-en-efectivo',
  desde: 'Al terminar un viaje en efectivo, Driver pregunta si te pagaron (2026-12-31)',
  tituloEs: 'En efectivo, cobras tú en la mano',
  cuerpoEs:
    'Cuando un viaje se paga en efectivo, el pasajero te paga a ti, en la mano. Divoox no te abona ese dinero. Al terminar, la app te dice en grande «Cóbrale al pasajero ahora» y cuánto. Toca «Ya me pagó» cuando lo recibas. Si no te pagó, toca «No me pagó» y nuestro equipo lo revisa.',
  tituloEn: 'With cash rides, you collect by hand',
  cuerpoEn:
    'When a ride is paid in cash, the rider pays you by hand. Divoox doesn’t add that money to your balance. When you finish, the app says “Collect from the rider now” in large letters, with the amount. Tap “They paid me” once you have it. If they didn’t pay, tap “They didn’t pay” and our team will look into it.',
  enApp: {
    version: '0.1.253',
    orden: 1,
    queEs: 'La app te avisa en grande cuándo cobrar en efectivo',
    dondeEs: 'Al terminar un viaje en efectivo',
    queEn: 'The app tells you in large letters when to collect cash',
    dondeEn: 'When you finish a cash ride',
  },
} satisfies NovedadConductores;

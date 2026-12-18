import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
// C-PROGRAMADA-ANTICIPADA (17 dic 2026): carreras programadas con aceptación anticipada, todos los países.
export default {
  clave: 'novedad-2026-12-17-programadas',
  desde: 'Carreras programadas con aceptación anticipada (17 dic 2026)',
  tituloEs: 'Reserva con tiempo las carreras programadas',
  cuerpoEs:
    'Cuando un pasajero de tu ciudad programa una carrera, te llega una oferta grande con el día, la hora, de dónde a dónde y el precio fijo. Tienes un minuto para revisar tu agenda. El primero que la acepta se la queda. Si la dejas pasar, la encuentras en Cuenta, en «Carreras programadas». Conéctate 30 minutos antes de la hora. Actualiza Divoox Driver para verla.',
  tituloEn: 'Book scheduled rides ahead of time',
  cuerpoEn:
    'When a rider in your city schedules a ride, you get a large offer with the day, the time, from where to where and the fixed price. You have one minute to check your schedule. The first one to accept keeps it. If you let it go, you can find it under Account, in “Scheduled rides.” Go online 30 minutes before the time. Update Divoox Driver to see it.',
  boton: 'actualizar',
} satisfies NovedadConductores;

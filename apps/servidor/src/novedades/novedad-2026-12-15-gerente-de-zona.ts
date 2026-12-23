import type { NovedadConductores } from './tipo';

// C-GERENTE-SOLO-EN-LA-PAGINA (23 dic 2026): la app ya no invita a postularse; se hace en la página.
export default {
  clave: 'novedad-2026-12-15-gerente-de-zona',
  desde: 'Mensaje a quien espera su ciudad (15 dic 2026, corregido el 23)',
  tituloEs: 'Eres de los primeros en tu ciudad',
  cuerpoEs:
    'Si te registraste en una ciudad a la que Divoox todavía va a llegar, tu cuenta queda guardada con tu ciudad. Mientras tanto puedes subir tus fotos y tus papeles, y te avisamos apenas lleguemos.',
  tituloEn: 'You’re one of the first in your city',
  cuerpoEn:
    'If you signed up in a city Divoox has yet to reach, your account is saved with your city. In the meantime you can upload your photos and documents, and we’ll let you know as soon as we arrive.',
} satisfies NovedadConductores;

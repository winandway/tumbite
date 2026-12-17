import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
export default {
  clave: 'novedad-2026-12-17-casco-no-se-pide',
  desde: 'El casco del pasajero ya no se pide (17 dic 2026, C-CASCO-POR-HECHO)',
  tituloEs: 'Ya no te pedimos el casco del pasajero',
  cuerpoEs:
    'Ya no tienes que subir ni confirmar el casco del pasajero: nadie te lo va a pedir y tu cuenta no se pausa por eso. Un consejo amable: lleva un casco para tu pasajero. Si tu app todavía te pide marcarlo para empezar un viaje, se quita al actualizarla.',
  tituloEn: 'We no longer ask for the rider’s helmet',
  cuerpoEn:
    'You no longer have to upload or confirm a helmet for your rider: nobody will ask for it and your account won’t be paused because of it. A friendly tip: bring a helmet for your rider. If your app still asks you to check it before starting a ride, that goes away when you update it.',
} satisfies NovedadConductores;

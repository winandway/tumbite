import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
export default {
  clave: 'novedad-2026-12-22-mapa-como-google',
  desde: 'Mapa de manejo como un navegador y red que no se cuelga (22 dic 2026)',
  tituloEs: 'El mapa del viaje ahora se mueve como un navegador',
  cuerpoEs:
    'Durante el viaje el mapa va inclinado, gira contigo y se acerca solo antes de cada vuelta y al llegar; en recta y a más velocidad se aleja para que veas lo que viene. De noche se oscurece solo. Si mueves el mapa con el dedo, toca el botón de centrar para volver. Además, si pasas del wifi a los datos, tu ubicación y tus pasos del viaje siguen llegando sin demora. Actualiza Divoox Driver para tenerlo.',
  tituloEn: 'The trip map now moves like a navigation app',
  cuerpoEn:
    'During the trip the map tilts, turns with you and zooms in by itself before each turn and when you arrive; on straight roads and at higher speeds it zooms out so you can see what is ahead. At night it turns dark by itself. If you move the map with your finger, tap the center button to go back. Also, if you switch from wifi to mobile data, your location and trip steps keep arriving without delay. Update Divoox Driver to get it.',
} satisfies NovedadConductores;

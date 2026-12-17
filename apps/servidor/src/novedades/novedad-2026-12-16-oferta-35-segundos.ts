import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
export default {
  clave: 'novedad-2026-12-16-oferta-35-segundos',
  desde: 'Segundos para aceptar desde Configuración, de fábrica 35 (16 dic 2026)',
  tituloEs: 'Más tiempo para aceptar cada viaje',
  cuerpoEs:
    'Ahora tienes 35 segundos para aceptar un viaje o un envío, antes eran 30. La cuenta atrás de la oferta te dice cuánto te queda. Revisa con calma a dónde vas y toca «Aceptar viaje» cuando estés listo.',
  tituloEn: 'More time to accept each trip',
  cuerpoEn:
    'You now have 35 seconds to accept a ride or a delivery, up from 30. The countdown on the offer shows how much time is left. Check where you’re going and tap “Accept ride” when you’re ready.',
} satisfies NovedadConductores;

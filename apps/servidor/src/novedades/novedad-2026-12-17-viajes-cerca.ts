import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
export default {
  clave: 'novedad-2026-12-17-viajes-cerca',
  desde: 'Viajes cortos solo a conductores cercanos (17 dic 2026)',
  tituloEs: 'Los viajes cortos te llegan solo si estás cerca',
  cuerpoEs:
    'Ya no te llegan viajes cortos y baratos desde lejos. Cada viaje se ofrece primero a los conductores más cercanos y, si es largo, la búsqueda se abre poco a poco. Así no manejas kilómetros hasta la recogida por un viaje que no lo paga. Para recibir más viajes, conéctate cerca de donde la gente pide.',
  tituloEn: 'Short rides only reach you when you are close',
  cuerpoEn:
    'Short, low-fare rides no longer reach you from far away. Each ride goes first to the closest drivers and, if it is a long one, the search widens little by little. That way you don’t drive many kilometers to a pickup for a ride that doesn’t pay for it. To get more rides, go online close to where people request them.',
} satisfies NovedadConductores;

import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
export default {
  clave: 'novedad-2026-12-22-viaje-sin-internet',
  desde: 'Viaje completo sin internet (22 dic 2026)',
  tituloEs: 'Si te quedas sin internet, tu viaje sigue completo',
  cuerpoEs:
    'Cuando tu teléfono pierde la conexión, Divoox Driver te muestra «Sin conexión» y guarda todo: tus pasos, la hora en que tocaste cada botón y el camino que vas haciendo. Apenas vuelve la señal se envía solo, y el viaje queda con su hora, su recorrido y su duración reales. Tu pasajero ve que estás sin señal y que sigues en camino. Actualiza Divoox Driver para tenerlo.',
  tituloEn: 'If you lose internet, your trip stays complete',
  cuerpoEn:
    'When your phone loses its connection, Divoox Driver shows «No connection» and saves everything: your steps, the time you tapped each button and the route you drive. As soon as the signal is back it is sent automatically, and the trip keeps its real time, distance and duration. Your rider sees that you have no signal and are still on the way. Update Divoox Driver to get it.',
} satisfies NovedadConductores;

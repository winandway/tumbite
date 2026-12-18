import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
export default {
  clave: 'novedad-2026-12-17-llegue-lejos-pregunta',
  desde: 'Llegué lejos con pregunta y mapa dentro de la app (17 dic 2026)',
  tituloEs: 'Si tocas Llegué lejos del punto, la app te pregunta',
  cuerpoEs:
    'Cuando deslizas Llegué y estás a más de 300 metros del punto de recogida, la app te dice a cuántos metros estás y te pregunta si llegaste. Si dices que sí, tu pasajero ve que dices que llegaste y a qué distancia estás, y la espera corre cuando él confirme que te ve o cuando llegues al punto. Además, al tocar el mapa del viaje ya no sales a otra app: se agranda aquí mismo. Para navegar con Waze o Google Maps, toca Abrir navegación.',
  tituloEn: 'Arriving far from the pickup now asks you first',
  cuerpoEn:
    'When you slide I’ve arrived and you are more than 300 meters from the pickup point, the app tells you how far you are and asks if you really arrived. If you say yes, your passenger sees that you say you arrived and how far you are, and the wait starts when they confirm they see you or when you reach the point. Also, tapping the trip map no longer takes you to another app: it grows right there. To navigate with Waze or Google Maps, tap Open navigation.',
} satisfies NovedadConductores;

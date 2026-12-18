import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
export default {
  clave: 'novedad-2026-12-16-panico-pregunta',
  desde: 'El pánico pregunta «¿Estás bien?» (C-PANICO-PREGUNTA, 16 dic 2026)',
  tituloEs: 'El botón de emergencia ahora te pregunta si estás bien',
  cuerpoEs:
    'Si tocas el botón de emergencia en un viaje, la app sigue llamando a emergencias primero. Al volver te pregunta: «¿Estás bien?». Toca «Fue sin querer, estoy bien» o «Necesito ayuda». Si pides ayuda o no contestas en 2 minutos, el equipo de Divoox te llama enseguida. Mantén Divoox Driver actualizado.',
  tituloEn: 'The emergency button now asks if you’re OK',
  cuerpoEn:
    'If you tap the emergency button on a trip, the app still calls emergency services first. When you come back it asks: “Are you OK?”. Tap “It was an accident, I’m OK” or “I need help”. If you ask for help or don’t answer in 2 minutes, the Divoox team calls you right away. Keep Divoox Driver up to date.',
  boton: 'actualizar',
} satisfies NovedadConductores;

import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
// Richard pidió no avisar a los pasajeros del cambio (C-VIAJE-SIN-PIN): este borrador es solo para
// los conductores y, como todos, Gerencia decide si se manda.
export default {
  clave: 'novedad-2026-12-21-viaje-sin-pin',
  desde: 'Viaje sin código: «Ya tengo al pasajero» (21 dic 2026)',
  tituloEs: 'Los viajes ya no piden código',
  cuerpoEs:
    'Al llegar al punto, usa «Desliza al llegar». Cuando tu pasajero ya vaya contigo en el vehículo, desliza «Ya tengo al pasajero». Ya no tienes que pedirle el código, salvo que tu pasajero lo tenga encendido: en ese caso la app te lo pide como antes. Si estás lejos del punto de recogida, la app te pregunta primero si tu pasajero ya va contigo. Actualiza Divoox Driver para verlo.',
  tituloEn: 'Rides no longer ask for a code',
  cuerpoEn:
    'At pickup, use «Slide when you arrive». Once your rider is in the vehicle with you, slide «Rider on board». You no longer need to ask for their code, unless your rider has it turned on: then the app asks for it as before. If you’re far from the pickup point, the app first asks whether your rider is already with you. Update Divoox Driver to see it.',
  boton: 'actualizar',
} satisfies NovedadConductores;

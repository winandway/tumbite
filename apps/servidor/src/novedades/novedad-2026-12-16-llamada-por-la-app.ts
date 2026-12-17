import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
export default {
  clave: 'novedad-2026-12-16-llamada-por-la-app',
  desde: 'Llamada por la app entre el conductor y el pasajero (16 dic 2026)',
  tituloEs: 'Llama a tu pasajero desde la app',
  cuerpoEs:
    'En cada viaje ahora tienes «Llamar por la app». La llamada va por internet: suena en la app del pasajero, hablan sin gastar saldo y nadie ve el número de nadie. Si el pasajero te llama, te aparece la pantalla de llamada con «Contestar» y «Rechazar». La primera vez, permite el micrófono. Actualiza Divoox Driver para tenerla.',
  tituloEn: 'Call your rider from the app',
  cuerpoEn:
    'Every trip now has “Call in the app”. The call goes over the internet: it rings in the rider’s app, you talk without using your phone balance and nobody sees anyone’s number. If the rider calls you, the call screen shows “Answer” and “Decline”. The first time, allow the microphone. Update Divoox Driver to get it.',
  boton: 'actualizar',
  pais: 'VE',
} satisfies NovedadConductores;

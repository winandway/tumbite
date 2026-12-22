import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
// C-VOZ-BIENVENIDA: borrador para los conductores; Gerencia decide si se manda (sale con la versión de
// Driver que la trae).
export default {
  clave: 'novedad-2026-12-22-voz-bienvenida',
  desde: 'Voz de bienvenida al pasajero (22 dic 2026)',
  tituloEs: 'Tu celular saluda a tu pasajero',
  cuerpoEs:
    'Al deslizar «Ya tengo al pasajero», tu celular le da la bienvenida por su nombre con la voz de Divoox; al terminar, lo despide y le recuerda calificar. Mientras habla baja la música. Para callarla, toca «Voz» en la pantalla del viaje, o apágala en Cuenta → Mis datos y vehículo. Actualiza Divoox Driver para tenerla.',
  tituloEn: 'Your phone greets your rider',
  cuerpoEn:
    'When you slide «Rider on board», your phone welcomes them by name with the Divoox voice; at the end, it says goodbye and reminds them to rate. Music is lowered while it speaks. To mute it, tap «Voice» on the ride screen, or turn it off in Account → My details and vehicle. Update Divoox Driver to get it.',
  boton: 'actualizar',
} satisfies NovedadConductores;

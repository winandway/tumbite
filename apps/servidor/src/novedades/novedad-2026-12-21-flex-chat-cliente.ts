import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
// C-FLEX-COMPRADOR: solo para quien reparte con Divoox Flex; Gerencia decide si se manda.
export default {
  clave: 'novedad-2026-12-21-flex-chat-cliente',
  desde: 'Divoox Flex: mensajes y llamada con el cliente por la app (21 dic 2026)',
  tituloEs: 'Habla con el cliente del paquete por la app',
  cuerpoEs:
    'En Divoox Flex, cuando el cliente tiene la app Divoox, en la pestaña «Cliente» de la parada puedes escribirle y llamarlo por la app, sin compartir tu número. Si el cliente te escribe o te llama, te avisamos aunque estés en otra parada. El chat se cierra al terminar la parada. Actualiza Divoox Driver para verlo.',
  tituloEn: 'Talk to the package customer through the app',
  cuerpoEn:
    'In Divoox Flex, when the customer has the Divoox app, the stop’s «Customer» tab lets you message and call them through the app, without sharing your number. If the customer messages or calls you, we let you know even if you’re at another stop. The chat closes when the stop is done. Update Divoox Driver to see it.',
  boton: 'actualizar',
} satisfies NovedadConductores;

import type { NovedadConductores } from './tipo';

// C-CAMILA-ANDROID-SIN-PERMISO: borrador para todos los países. Se manda solo cuando la versión de Driver para
// Android que lo trae esté disponible en Google Play; en el iPhone no cambia nada. Nunca sale solo.
// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
export default {
  clave: 'novedad-2026-12-26-ayuda-sin-permiso',
  desde: 'El chat de ayuda de Driver para Android contesta sin pedir permiso (26 dic 2026)',
  tituloEs: 'La ayuda te contesta de una vez',
  cuerpoEs:
    'En Divoox Driver para Android, escribe en Cuenta, Ayuda, «Habla con soporte» y te contestamos enseguida, sin permisos de por medio. Si quieres hablar con alguien del equipo, escríbelo ahí mismo. Si antes elegiste que te atendiera una persona, verás un aviso arriba del chat. Y al enviar una foto de tus papeles, una línea te dice quién la revisa. Actualiza Divoox Driver para tenerlo.',
  tituloEn: 'Help answers you right away',
  cuerpoEn:
    'In Divoox Driver for Android, write to us under Account, Help, “Talk to support” and we answer right away, with no permission to give first. If you want to talk to someone on the team, just write it there. If you chose before to have a person help you, you’ll see a notice at the top of the chat. And when you send a photo of your papers, a line tells you who reviews it. Update Divoox Driver to get it.',
  boton: 'actualizar',
} satisfies NovedadConductores;

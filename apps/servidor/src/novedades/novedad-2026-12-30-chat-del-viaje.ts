import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
export default {
  clave: 'novedad-2026-12-30-chat-del-viaje',
  desde: 'El chat manda lo que escribes (C-CHAT-ENVIA-LO-ESCRITO, 30 dic 2026)',
  tituloEs: 'El chat del viaje no pierde lo que escribes',
  cuerpoEs:
    'En el chat con tu pasajero o tu cliente, la casilla se vacía apenas tocas «Enviar» y puedes escribir el mensaje siguiente.\n\nSi el mensaje no sale, tu texto vuelve a la casilla para enviarlo otra vez.',
  tituloEn: 'The trip chat keeps what you type',
  cuerpoEn:
    'In the chat with your rider or customer, the box clears as soon as you tap “Send” and you can type the next message.\n\nIf the message doesn’t go through, your text comes back so you can send it again.',
  enApp: {
    version: '0.1.249',
    orden: 2,
    queEs: 'Si un mensaje del chat no sale, tu texto vuelve para enviarlo otra vez.',
    dondeEs: 'En el chat con tu pasajero o cliente, durante el viaje.',
    queEn: 'If a chat message doesn’t go through, your text comes back so you can resend it.',
    dondeEn: 'In the chat with your rider or customer, during the trip.',
  },
} satisfies NovedadConductores;

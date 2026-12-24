import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
// C-FRANJA-SIN-RED-VUELVE y C-CAMARA-CARA-TRASERA: borrador para los conductores; Gerencia decide si
// se manda (sale con la versión de Driver que lo trae).
export default {
  clave: 'novedad-2026-12-23-senal-y-camara',
  desde: 'Señal que vuelve sola y cámara de atrás para la foto de la cara (23 dic 2026)',
  tituloEs: 'La app se reconecta sola',
  cuerpoEs:
    'Si te quedas sin señal, el aviso «No pudimos conectarnos» se va solo cuando vuelve el internet: ya no tienes que cerrar la app. Y si la cámara de adelante no abre en la foto de tu cara, toca «Usar la cámara de atrás». Actualiza Divoox Driver para tenerlo.',
  tituloEn: 'The app reconnects by itself',
  cuerpoEn:
    'If you lose signal, the «We couldn’t connect» notice goes away by itself when the internet is back: you no longer need to close the app. And if the front camera doesn’t open for your face photo, tap «Use the back camera». Update Divoox Driver to get it.',
  boton: 'actualizar',
} satisfies NovedadConductores;

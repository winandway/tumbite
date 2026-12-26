import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
// C-VEHICULO-SIN-FOTOS: borrador para todos los países; Gerencia decide si se manda (sale con la
// versión de Driver que lo trae). Nunca sale solo.
export default {
  clave: 'novedad-2026-12-26-foto-del-vehiculo',
  desde: 'Driver lleva directo a la foto del vehículo cuando quedó guardado sin ella (26 dic 2026)',
  tituloEs: 'Tu vehículo necesita su foto',
  cuerpoEs:
    'Si guardaste tu vehículo y no llegaste a tomarle la foto, Divoox Driver ahora te lleva directo a ese paso al abrir la app. Tómale una foto de frente y listo: sin esa foto no puedes conectarte. Actualiza Divoox Driver para tenerlo.',
  tituloEn: 'Your vehicle needs its photo',
  cuerpoEn:
    'If you saved your vehicle but never got to take its photo, Divoox Driver now takes you straight to that step when you open the app. Take a front photo and you are set: without it you can’t go online. Update Divoox Driver to get it.',
  boton: 'actualizar',
} satisfies NovedadConductores;

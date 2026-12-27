import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
// C-PEDIDO-SE-SUBE: vale con la app ya instalada. Nunca sale sola: Gerencia la revisa y la manda.
export default {
  clave: 'novedad-2026-12-26-pedido-de-nuevo',
  desde: 'Lo que se le pide de nuevo al conductor se sube desde el inicio de Driver (26 dic 2026)',
  tituloEs: 'Si te pedimos algo otra vez, está en tu inicio',
  cuerpoEs:
    'Cuando necesitamos otra vez una foto o un papel de tu vehículo, ahora lo ves en el inicio de Divoox Driver, con el motivo. Toca «Corregir» y luego «Tomar foto». También puedes tocar «Subir archivo» si ya lo tienes en tu teléfono.',
  tituloEn: 'If we ask for something again, it’s on your home screen',
  cuerpoEn:
    'When we need a photo or document of your vehicle again, you now see it on the Divoox Driver home screen, with the reason. Tap “Fix it” and then “Take photo”. You can also tap “Upload file” if it’s already on your phone.',
} satisfies NovedadConductores;

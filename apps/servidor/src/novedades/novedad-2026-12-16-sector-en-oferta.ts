import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
export default {
  clave: 'novedad-2026-12-16-sector-en-oferta',
  desde: 'El sector de cada punto en la oferta (16 dic 2026)',
  tituloEs: 'Ahora ves el sector antes de aceptar',
  cuerpoEs:
    'Cuando te llega un viaje, verás en grande de qué sector sale y a qué sector va, por ejemplo «Recoger: San Félix · El Roble». La calle va debajo, más pequeña. El sector sale del punto marcado en el mapa, no de lo que escribió el cliente. Actualiza Divoox Driver para tenerlo.',
  tituloEn: 'Now you see the neighborhood before you accept',
  cuerpoEn:
    'When a trip comes in, you’ll see in large letters the neighborhood it starts in and where it goes, for example “Pick up: Novi · Main Street.” The street goes underneath, in smaller letters. The neighborhood comes from the point on the map, not from what the rider typed. Update Divoox Driver to get it.',
  boton: 'actualizar',
} satisfies NovedadConductores;

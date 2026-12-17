import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
export default {
  clave: 'novedad-2026-12-17-ubicacion-precisa',
  desde: 'Los viajes ya no se ofrecen con la ubicación aproximada (17 dic 2026)',
  tituloEs: 'Activa la ubicación precisa para recibir viajes',
  cuerpoEs:
    'Para que los viajes te lleguen cuando estás cerca del cliente, Divoox Driver necesita tu ubicación precisa. Si en tu celular está apagada, la app te lo avisa y no te deja conectarte hasta que la actives. Entra a los ajustes de tu celular, busca Divoox Driver, toca Ubicación y activa «Usar ubicación precisa». Actualiza Divoox Driver para verlo.',
  tituloEn: 'Turn on precise location to receive trips',
  cuerpoEn:
    'So trips reach you when you are close to the customer, Divoox Driver needs your precise location. If it is turned off on your phone, the app tells you and will not let you go online until you turn it on. Open your phone settings, find Divoox Driver, tap Location and turn on “Use precise location.” Update Divoox Driver to see it.',
  boton: 'actualizar',
} satisfies NovedadConductores;

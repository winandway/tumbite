import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
export default {
  clave: 'novedad-2026-12-30-version-a-la-vista',
  desde: 'Driver dice su número de versión arriba en el perfil (30 dic 2026)',
  tituloEs: 'Mira qué versión tienes',
  cuerpoEs:
    'Abre tu perfil en Divoox Driver: el número de tu versión ahora sale arriba. Compáralo con el de las novedades en Google Play para saber si estás al día.',
  tituloEn: 'See which version you have',
  cuerpoEn:
    'Open your profile in Divoox Driver: your version number is now at the top. Compare it with the one in What’s new on Google Play to know if you’re up to date.',
  boton: 'actualizar',
} satisfies NovedadConductores;

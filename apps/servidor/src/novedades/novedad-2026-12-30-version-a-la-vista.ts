import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
// NO se manda hasta que Google publique la versión de Driver que la trae: antes no sería verdad.
export default {
  clave: 'novedad-2026-12-30-version-a-la-vista',
  desde:
    'NO MANDAR hasta que Google publique la versión de Driver que la trae. Número de versión en «Cuenta» (30 dic 2026)',
  tituloEs: 'Mira qué versión tienes',
  cuerpoEs:
    'En Android, actualiza Divoox Driver desde Google Play. Desde esa versión, el número sale arriba en «Cuenta» y en las novedades de Google Play: si son iguales, estás al día.',
  tituloEn: 'See which version you have',
  cuerpoEn:
    'On Android, update Divoox Driver from Google Play. From that version on, the number shows at the top of Account and in What’s new on Google Play: if they match, you’re up to date.',
  boton: 'actualizar',
  enApp: {
    version: '0.1.249',
    orden: 3,
    queEs: 'Tu número de versión se ve apenas abres «Cuenta».',
    dondeEs: 'En «Cuenta», arriba de todo.',
    queEn: 'Your version number shows as soon as you open Account.',
    dondeEn: 'In Account, at the very top.',
  },
} satisfies NovedadConductores;

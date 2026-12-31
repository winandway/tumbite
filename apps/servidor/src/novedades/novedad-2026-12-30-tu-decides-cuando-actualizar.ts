import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
export default {
  clave: 'novedad-2026-12-30-tu-decides-cuando-actualizar',
  desde: 'Lo nuevo en tu app y «Esperar al wifi» (30 dic 2026), Divoox Driver para Android',
  tituloEs: 'Tú decides cuándo actualizar',
  cuerpoEs:
    'En Android, cuando haya una versión nueva de Divoox Driver, te decimos qué mejora y eliges: «Actualizar ahora» o «Esperar al wifi».\n\nSi esperas, la app la baja cuando tengas wifi y no estés conectado. Google Play te pide confirmarla. Al terminar de actualizar, te contamos qué cambió y dónde está.',
  tituloEn: 'You decide when to update',
  cuerpoEn:
    'On Android, when there’s a new version of Divoox Driver, we tell you what gets better and you choose: “Update now” or “Wait for Wi-Fi”.\n\nIf you wait, the app downloads it when you have Wi-Fi and you’re offline in Driver. Google Play asks you to confirm. After you update, we show you what changed and where to find it.',
  enApp: {
    version: '0.1.249',
    orden: 1,
    queEs: 'Puedes esperar al wifi para actualizar y no gastar tus datos.',
    dondeEs: 'En la tarjeta de versión nueva, arriba en Inicio.',
    queEn: 'You can wait for Wi-Fi to update and save your data.',
    dondeEn: 'On the new version card, at the top of Home.',
  },
} satisfies NovedadConductores;

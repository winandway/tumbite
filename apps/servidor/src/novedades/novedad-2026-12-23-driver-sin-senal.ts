import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
// C-ARRANQUE-SIN-SENAL, C-PAPELES-SE-RECUPERAN y C-FRANJA-SIN-RED-VUELVE (T1): borrador para los
// conductores; Gerencia decide si se manda (sale con la versión de Driver que lo trae).
export default {
  clave: 'novedad-2026-12-23-driver-sin-senal',
  desde: 'Driver abre rápido con señal débil y tus papeles se ponen al día solos (23 dic 2026)',
  tituloEs: 'Driver abre rápido aunque tengas poca señal',
  cuerpoEs:
    'Con señal débil, Driver ya no se queda en el logo: abre en pocos segundos con tu cuenta. Si deslizas «Llegué» o cualquier paso del viaje sin internet, queda guardado en tu teléfono con su hora y sale solo cuando vuelve la señal. Y si «Tus papeles» no cargó, se vuelve a cargar solo. Actualiza Divoox Driver para tenerlo.',
  tituloEn: 'Driver opens fast, even with weak signal',
  cuerpoEn:
    'With weak signal, Driver no longer stays on the logo: it opens with your account in a few seconds. If you slide “I’ve arrived” or any trip step without internet, it’s saved on your phone with its time and goes out by itself when the signal is back. And if «Your documents» didn’t load, it reloads by itself. Update Divoox Driver to get it.',
  boton: 'actualizar',
} satisfies NovedadConductores;

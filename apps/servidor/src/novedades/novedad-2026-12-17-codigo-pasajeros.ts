import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
export default {
  clave: 'novedad-2026-12-17-codigo-pasajeros',
  desde: 'Viaje directo con el código del conductor (17 dic 2026)',
  tituloEs: 'Tu pasajero ya puede pedirte el viaje directo',
  cuerpoEs:
    'Si el pasajero ya está contigo, dile tu código. Lo ves en Cuenta, en «Mi código para pasajeros», en grande y con tu QR. El pasajero lo escribe en Divoox al pedir y el viaje te llega solo a ti por un minuto. Tienes que estar conectado y junto al punto de recogida. Cobra solo el precio que marca Divoox. Actualiza Divoox Driver para verlo.',
  tituloEn: 'Your rider can now request you directly',
  cuerpoEn:
    'If the rider is already with you, tell them your code. You’ll find it in Account, under “My rider code,” in large numbers with your QR. The rider enters it in Divoox when requesting, and the ride comes only to you for one minute. You must be online and next to the pickup point. Charge only the price Divoox shows. Update Divoox Driver to see it.',
  boton: 'actualizar',
} satisfies NovedadConductores;

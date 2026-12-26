import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
// C-AYUDA-PARA-RECARGAR: borrador para los conductores de los países con saldo prepago; Gerencia
// decide si se manda (sale con la versión de Driver que lo trae).
export default {
  clave: 'novedad-2026-12-26-ayuda-para-recargar',
  desde:
    'Ayuda para recargar el saldo con el Gerente de Zona, en el inicio de Driver (26 dic 2026)',
  tituloEs: 'Recargar tu saldo es más fácil',
  cuerpoEs:
    'Cuando tu saldo se acaba, el inicio de Divoox Driver te dice quién es tu Gerente de Zona, si hay pago móvil activo y los pasos para comprar saldo, con los botones para recargar o escribirle por WhatsApp. Actualiza Divoox Driver para tenerlo.',
  tituloEn: 'Topping up your balance is easier',
  cuerpoEn:
    'When your balance runs out, the Divoox Driver home screen tells you who your Zone Manager is, whether mobile payment is on and the steps to buy balance, with buttons to top up or message them on WhatsApp. Update Divoox Driver to get it.',
  boton: 'actualizar',
} satisfies NovedadConductores;

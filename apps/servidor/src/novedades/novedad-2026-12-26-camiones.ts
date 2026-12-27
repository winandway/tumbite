import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
// C-CAMIONES-CLASIFICADOS: borrador para Venezuela; Gerencia decide si se manda (sale con la versión
// de Driver que lo trae y con Camiones abierto en su ciudad). Nunca sale solo.
export default {
  clave: 'novedad-2026-12-26-camiones',
  desde: 'Camiones como avisos clasificados en Driver (26 dic 2026)',
  tituloEs: 'Tu camión ya tiene su aviso en Divoox',
  cuerpoEs:
    'Si tienes un camión, van o pick-up de carga aprobado, abre «Camiones» en Divoox Driver. Pon la foto de tu camión y cuántos kilos lleva: así te encuentran los clientes de tu ciudad. Cuando alguien publique una carga te llega el aviso; contéstale con tu precio y ahí mismo ves lo que ganas. Hablen por el chat, envíale el acuerdo y el flete te lo paga el cliente a ti, directo. Actualiza Divoox Driver para tenerlo.',
  tituloEn: 'Your truck now has its listing on Divoox',
  cuerpoEn:
    'If you have an approved truck, van or cargo pickup, open “Trucks” in Divoox Driver. Add a photo of your truck and how much it carries, so customers in your city can find you. When someone posts a load you get a notification: answer with your price and see what you earn right there. Chat, send the agreement, and the customer pays you directly for the haul. Update Divoox Driver to get it.',
  boton: 'actualizar',
  pais: 'VE',
} satisfies NovedadConductores;

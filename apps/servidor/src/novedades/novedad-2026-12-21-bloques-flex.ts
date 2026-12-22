import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
// C-FLEX-BLOQUES-ABIERTOS: los bloques abiertos de Flex para conductores de moto. Como todas,
// queda en borrador y Gerencia decide si se manda.
export default {
  clave: 'novedad-2026-12-21-bloques-flex',
  desde: 'Bloques abiertos de Divoox Flex (21 dic 2026)',
  tituloEs: 'Bloques de reparto de paquetes cerca de ti',
  cuerpoEs:
    'Si tienes una moto aprobada, ahora ves los bloques de reparto de paquetes de las empresas cerca de ti. Entra en «Mis rutas», pestaña «Próximas», sección «Bloques disponibles». Cada bloque dice su horario, cuánto paga y dónde se carga. Toca «Tomar este bloque»: el primero que lo toma se lo lleva. Actualiza Divoox Driver para verlo.',
  tituloEn: 'Package delivery blocks near you',
  cuerpoEn:
    'If you have an approved motorcycle, you now see package delivery blocks from businesses near you. Open «My routes», tab «Upcoming», section «Available blocks». Each block shows its time window, what it pays and where you pick up. Tap «Take this block»: the first driver to take it gets it. Update Divoox Driver to see it.',
  boton: 'actualizar',
} satisfies NovedadConductores;

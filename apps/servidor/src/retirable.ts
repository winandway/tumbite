import { SOLO_LO_COBRADO } from './liquidaciones';

/**
 * C-RETIRO-SOLO-GANANCIAS (7 dic 2026, Richard: «el bono de cinco dólares y el saldo promocional
 * NUNCA se retiran; solo se retira lo que ganó haciendo carreras, incluido lo que el cliente pagó con
 * su regalo») — todos los países. Pieza única de lo que un conductor puede sacar de Divoox (retiro por
 * pago móvil y cobro en la oficina del Gerente):
 * - el bono de bienvenida y el saldo promocional viven en el saldo prepago (`cargas_saldo_conductor`,
 *   `libro`), nunca en `movimientos`: no entran aquí;
 * - los premios de Rewards (`movimientos` con referencia `premio:`) son promoción: se quedan en la
 *   app, no se retiran;
 * - lo que el cliente pagó con su regalo (concepto `regalo`) es ganancia de la carrera: sí se retira.
 * `p` es el parámetro de la sentencia con el id del conductor (por ejemplo `?1`).
 */
export const sqlGanancias = (p: string) =>
  `(SELECT COALESCE(SUM(monto), 0) FROM movimientos WHERE usuario_id = ${p} AND ${SOLO_LO_COBRADO})`;

export const sqlRetirable = (p: string) =>
  `MAX(0, ${sqlGanancias(p)} - (SELECT COALESCE(SUM(monto), 0) FROM movimientos WHERE usuario_id = ${p} AND monto > 0 AND referencia LIKE 'premio:%'))`;

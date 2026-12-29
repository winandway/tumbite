import { sqlEnFlota, sqlTopeFlota } from './flotaRegimen';
import { LIMITE_CREDITO_FABRICA } from './senalesCredito';

/**
 * C-LIBRO-CREDITO-PERMITIDO (29 dic 2026). Hasta dónde puede estar bajo cero el prepago de una cuenta
 * sin que sea un fallo del libro: el crédito que Divoox le da al conductor para la comisión
 * (C-CREDITO-CONDUCTOR) o el tope de su flota (C-FLOTA-REGIMEN), en el país y la moneda de su ciudad.
 * Quien no es conductor, o nunca tuvo saldo, tiene 0.
 *
 * Es la cuenta de `sqlLimiteCredito` SIN los frenos (retiro pendiente, señal grave, regalo en
 * revisión, pausa del corte): un freno impide tomar deuda nueva, pero no vuelve un descuadre la que ya
 * se tomó con permiso. Esta pieza solo la usa la alarma: nunca decide si alguien puede trabajar.
 */
const sqlDeudaPermitida = (n: string) => `COALESCE((SELECT CASE
    WHEN ${sqlEnFlota(`${n}.cuenta_id`)} THEN ${sqlTopeFlota('dp_z.moneda')}
    WHEN NOT EXISTS (SELECT 1 FROM libro dp_l WHERE dp_l.cuenta_id = ${n}.cuenta_id AND dp_l.bolsillo = 'prepago' AND dp_l.monto > 0) THEN 0
    ELSE COALESCE(dp_c.limite, CASE WHEN dp_z.moneda = 'USD' THEN ${LIMITE_CREDITO_FABRICA} ELSE 0 END) END
    FROM repartidores dp_d JOIN zonas dp_z ON dp_z.id = dp_d.zona_id
    LEFT JOIN credito_conductor_ciudad dp_c ON dp_c.zona_id = dp_z.id
   WHERE dp_d.usuario_id = ${n}.cuenta_id AND dp_z.pais = ${n}.pais AND dp_z.moneda = ${n}.moneda), 0)`;

/**
 * SQL: ¿el saldo negativo `n` (cuenta_id, bolsillo, pais, moneda, s) está dentro de lo permitido?
 * Se pregunta solo por las filas que ya salieron en negativo, así que no agrega otra pasada al libro.
 */
export const sqlNegativoPermitido = (n: string) =>
  `(${n}.bolsillo = 'prepago' AND -${n}.s <= ${sqlDeudaPermitida(n)})`;

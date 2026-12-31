import { leerConfigPais } from './internacional/paises';
import { ErrorDatos } from './validar';

/**
 * C-RECARGA-SIN-COMPROBANTE (30 dic 2026, Richard: «Sí, con candados») — países con pago móvil.
 * Las reglas que comparten el botón del Gerente (`recargaSinComprobante.ts`), la recarga normal y la
 * venta directa. Aquí solo se lee.
 */

/** Horas en que una venta directa del mismo monto al mismo conductor cuenta como el mismo pago. */
export const HORAS_VENTA_PARECIDA = 72;
/** La tasa se mueve de un día a otro: hasta un 5 % de diferencia sigue siendo el mismo pago. */
const PARECIDO_PB = 500;

/** El permiso y los topes del país (centavos de dólar). Sin escribir: apagado. */
export async function reglasSinComprobante(db: D1Database, pais: string) {
  const c = (await leerConfigPais(db, pais)).recargaSinComprobante;
  return {
    activa: c?.activa === true,
    maximo: c?.maximo ?? 0,
    maximoDia: c?.maximoDia ?? 0,
  };
}

/** Un banco escribe la referencia con ceros delante y otro sin ellos: se comparan sin ceros. */
export const sinCeros = (referencia: string) => referencia.replace(/^0+/, '');

const R = "LTRIM(r.referencia, '0')";
/**
 * Las recargas vivas del país que son el mismo pago. Igual en todo el país; y, si es el mismo conductor
 * o el mismo Gerente, también cuando una es el final de la otra (el banco del que recibe suele mostrar
 * solo las últimas cifras). Con solo cuatro o cinco cifras y otro conductor, además tienen que ser los
 * mismos bolívares. Recibe los nombres de los parámetros, nunca valores.
 */
export const mismoPago = (p: {
  ref: string;
  conductor: string;
  agente: string;
  pais: string;
  bs: string;
}) =>
  `SELECT 1 FROM recargas_pago_movil r JOIN zonas z ON z.id = r.zona_id
    WHERE r.estado <> 'rechazada' AND z.pais = ${p.pais}
      AND (${R} = ${p.ref}
           OR (((r.conductor_id = ${p.conductor} AND MIN(LENGTH(${R}), LENGTH(${p.ref})) >= 4)
                OR (r.agente_id = ${p.agente} AND MIN(LENGTH(${R}), LENGTH(${p.ref})) >= CASE WHEN COALESCE(r.recibido, r.bs) = ${p.bs} THEN 4 ELSE 6 END))
               AND (SUBSTR(${R}, -LENGTH(${p.ref})) = ${p.ref} OR SUBSTR(${p.ref}, -LENGTH(${R})) = ${R})))`;

/**
 * Las ventas directas no guardan referencia: se comparan por conductor y monto. Una venta viva, que no
 * nació de una recarga, de las últimas horas y del mismo monto es el mismo pago si fue por pago móvil o en
 * bolívares: «Vender saldo» arranca en «efectivo» y es fácil no cambiarlo. En efectivo y en dólares lo más
 * probable es que sea otro dinero: no se prohíbe, se pregunta una vez (`enEfectivo`).
 */
export const ventaDirectaParecida = (p: {
  conductor: string;
  monto: string;
  enEfectivo?: boolean;
}) =>
  `SELECT 1 FROM ventas_saldo_agente v
    WHERE v.conductor_id = ${p.conductor} AND ${p.enEfectivo ? 'NOT ' : ''}(v.medio IS 'pago_movil' OR v.paga_en = 'VES') AND SUBSTR(v.id, 13, 4) <> 'rpm-'
      AND v.creado_en > datetime('now', '-${HORAS_VENTA_PARECIDA} hours')
      AND ABS(v.monto - ${p.monto}) * 10000 <= ${p.monto} * ${PARECIDO_PB}
      AND NOT EXISTS (SELECT 1 FROM ventas_saldo_agente_anuladas n WHERE n.venta_id = v.id)`;

/**
 * Al revés: la recarga que el Gerente ya escribió por ese mismo pago. Va DENTRO de la sentencia que guarda
 * la venta directa (`venderSaldo`), así dos teléfonos a la vez no acreditan dos veces. Mientras espera,
 * cuenta siempre: todavía se puede confirmar.
 */
export const recargaDelGerenteParecida = (p: { conductor: string; monto: string }) =>
  `SELECT g.referencia FROM recargas_pago_movil g
    WHERE g.conductor_id = ${p.conductor} AND g.origen = 'gerente' AND g.estado <> 'rechazada'
      AND (g.estado = 'pendiente' OR g.creado_en > datetime('now', '-${HORAS_VENTA_PARECIDA} hours'))
      AND ABS(COALESCE(g.acreditado, g.monto) - ${p.monto}) * 10000 <= ${p.monto} * ${PARECIDO_PB}`;

/** Por qué no se guardó esa venta directa, si fue por esto. */
export async function ventaYaRegistrada(db: D1Database, conductorId: string, monto: number) {
  const f = await db
    .prepare(`${recargaDelGerenteParecida({ conductor: '?1', monto: '?2' })} LIMIT 1`)
    .bind(conductorId, monto)
    .first<{ referencia: string }>();
  return f
    ? new ErrorDatos(
        `Ese pago móvil ya se registró sin el comprobante del conductor, con la referencia ${f.referencia}. No se acreditó otra vez. Revisa «Recargas».`,
        'conductor',
        409,
      )
    : null;
}

/** Una recarga que escribió el Gerente la confirma o la cierra él, no su Gerente de Operaciones. */
export function exigirSuGerente(r: { origen?: string | null }, panel: object) {
  if (r.origen === 'gerente' && (panel as { operador?: unknown }).operador)
    throw new ErrorDatos('Esto solo lo puede hacer el Gerente de Zona.', undefined, 403);
}

/** Al confirmar una que escribió el Gerente: con el permiso encendido y por el monto exacto escrito. */
export async function exigirRecargaDelGerente(
  db: D1Database,
  r: { zona_id: string },
  recibido: number,
  escrito: number,
) {
  const z = await db
    .prepare('SELECT pais FROM zonas WHERE id = ?')
    .bind(r.zona_id)
    .first<{ pais: string }>();
  if (!z || !(await reglasSinComprobante(db, z.pais)).activa)
    throw new ErrorDatos(
      'Registrar un pago sin el comprobante del conductor está apagado. No se acreditó nada.',
      undefined,
      409,
    );
  if (recibido !== escrito)
    throw new ErrorDatos(
      'Este pago lo escribiste tú: para cambiar el monto, marca que no llegó y regístralo de nuevo.',
      'recibido',
      409,
    );
}

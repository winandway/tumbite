import { ErrorDatos } from './validar';
import type { MotivoRevision } from './viajeReal';

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR (26 dic 2026) — todos los países. ¿El cobro de este viaje está retenido
 * por la revisión del equipo? Pendiente: nadie lo cobra todavía. Rechazado: nadie lo cobra nunca. Vive
 * aparte, sin dependencias, porque lo miran el cobro, el reloj, las reservas y la conciliación.
 */
export async function cobroRetenido(db: D1Database, operacionId: string): Promise<boolean> {
  return Boolean(
    await db
      .prepare(
        "SELECT 1 FROM cobros_viaje_revision WHERE operacion_id = ? AND estado <> 'aprobado'",
      )
      .bind(operacionId)
      .first(),
  );
}

/** ¿Es un viaje con tarjeta cuyo cobro está retenido? (en efectivo el pasajero ya le pagó al conductor). */
export async function tarjetaRetenida(db: D1Database, operacionId: string): Promise<boolean> {
  return Boolean(
    await db
      .prepare(
        "SELECT 1 FROM cobros_viaje_revision WHERE operacion_id = ? AND estado <> 'aprobado' AND metodo_pago = 'tarjeta'",
      )
      .bind(operacionId)
      .first(),
  );
}

/** La decisión del equipo sobre el cobro de este viaje, si está (o estuvo) en revisión. */
export async function revisionDelCobro(db: D1Database, operacionId: string) {
  const f = await db
    .prepare('SELECT estado, motivos, detalle FROM cobros_viaje_revision WHERE operacion_id = ?')
    .bind(operacionId)
    .first<{ estado: string; motivos: string; detalle: string }>();
  return f ? { ...f, motivos: JSON.parse(f.motivos) as MotivoRevision[] } : null;
}

/** Para las otras listas de revisión: solo lo que NO se decide en «Cobros de viajes en revisión». */
export const SIN_COBRO_PENDIENTE = (operacion: string) =>
  `NOT EXISTS (SELECT 1 FROM cobros_viaje_revision cvr WHERE cvr.operacion_id = ${operacion} AND cvr.estado = 'pendiente')`;

/**
 * UNA sola decisión por viaje: el saldo o el regalo de un viaje cuyo cobro está en revisión no se
 * resuelve por separado desde su propia pantalla.
 */
export async function exigirSinCobroPendiente(db: D1Database, operacionId: string) {
  if ((await revisionDelCobro(db, operacionId))?.estado === 'pendiente')
    throw new ErrorDatos(
      'Este viaje se resuelve en «Cobros de viajes en revisión», dentro de Regalos Divoox.',
      undefined,
      409,
    );
}

/** Lo mismo dentro de una consulta: solo los viajes cuyo cobro NO está retenido. */
export const SIN_COBRO_RETENIDO = (operacion: string) =>
  `NOT EXISTS (SELECT 1 FROM cobros_viaje_revision cvr WHERE cvr.operacion_id = ${operacion} AND cvr.estado <> 'aprobado')`;

/**
 * C-SALUD-VIAJES-EN-REVISION (26 dic 2026) — todos los países. Solo los viajes cuyo cobro NO está
 * esperando la decisión del equipo. Para la salud: mientras el cobro está «pendiente», la comisión del
 * conductor sigue apartada A PROPÓSITO y no es una reserva colgada. Una vez resuelto (aprobado o
 * rechazado) lo apartado tiene que haberse cobrado o devuelto: ahí sí avisa.
 */
export const SIN_COBRO_ESPERANDO_AL_EQUIPO = (operacion: string) =>
  `NOT EXISTS (SELECT 1 FROM cobros_viaje_revision cvr WHERE cvr.operacion_id = ${operacion} AND cvr.estado = 'pendiente')`;

/**
 * C-SALUD-VIAJES-EN-REVISION — solo los viajes cuyo cobro el equipo NO rechazó. Al rechazar, la
 * comisión vuelve al conductor aunque él terminó el viaje: es lo decidido, no una devolución indebida.
 */
export const SIN_COBRO_RECHAZADO = (operacion: string) =>
  `NOT EXISTS (SELECT 1 FROM cobros_viaje_revision cvr WHERE cvr.operacion_id = ${operacion} AND cvr.estado = 'rechazado')`;

/** Días que un banco sostiene la autorización de una tarjeta (Stripe, captura manual: unos siete). */
export const DIAS_AUTORIZACION_TARJETA = 7;

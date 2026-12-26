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

/** Lo mismo dentro de una consulta: solo los viajes cuyo cobro NO está retenido. */
export const SIN_COBRO_RETENIDO = (operacion: string) =>
  `NOT EXISTS (SELECT 1 FROM cobros_viaje_revision cvr WHERE cvr.operacion_id = ${operacion} AND cvr.estado <> 'aprobado')`;

/**
 * C-FLOTA-REGIMEN (decisiones de Richard del 16 dic 2026, por Gerencia) — todos los países con prepago.
 * Pieza chica y sin dependencias (la lee el motor de la comisión: `finanzas/conductor.ts`).
 *
 * - Quien está en la flota de un Socio de Flota paga el 15 % del viaje (el documento), no la comisión
 *   de su ciudad.
 * - El cobro de la flota cuenta desde la fecha de inicio de Configuración (`flota_cobro_desde`, en UTC;
 *   de fábrica el viernes 18 dic 2026 a las 00:00 de Venezuela). Lo trabajado antes es de gracia: esos
 *   viajes no apartan comisión y nunca entran en un corte.
 */

/** La fecha de inicio del cobro de las flotas (Configuración), «AAAA-MM-DD HH:MM:SS» en UTC. */
export const CLAVE_COBRO_DESDE = 'flota_cobro_desde';

/** La de fábrica (la misma que siembra schema.sql): viernes 18 dic 2026, 00:00 de Venezuela. */
export const COBRO_DESDE_FABRICA = '2026-12-18 04:00:00';

/** La comisión de la flota: 15 % del viaje, en puntos básicos. */
export const COMISION_FLOTA_PB = 1_500;

const enBase = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');

/**
 * La comisión de un conductor de flota por un viaje de `valor`: null si no está en ninguna flota
 * activa (rige la de su ciudad), 0 antes de la fecha de inicio (gracia) y, desde entonces, el 15 %.
 * Una sola consulta.
 */
export async function comisionFlota(
  db: D1Database,
  conductorId: string,
  valor: number,
  ahora: number = Date.now(),
): Promise<number | null> {
  const f = await db
    .prepare(
      `SELECT COALESCE((SELECT valor FROM config WHERE clave = ?2), ?3) AS desde
         FROM flota_socio f JOIN socios_flota s ON s.id = f.socio_id AND s.activo = 1
        WHERE f.usuario_id = ?1`,
    )
    .bind(conductorId, CLAVE_COBRO_DESDE, COBRO_DESDE_FABRICA)
    .first<{ desde: string }>();
  if (!f) return null;
  if (enBase(ahora) < f.desde) return 0;
  return Math.round((Math.max(0, valor) * COMISION_FLOTA_PB) / 10_000);
}

/** La comisión de la política de la ciudad, cambiada por la de la flota si el conductor está en una. */
export async function conComisionFlota<T extends { monto: number }>(
  db: D1Database,
  conductorId: string,
  valor: number,
  c: T | null,
): Promise<T | null> {
  // Donde no rige el prepago (sin política), la flota tampoco cobra por aquí.
  if (!c) return c;
  const flota = await comisionFlota(db, conductorId, valor);
  return flota == null ? c : { ...c, monto: flota };
}

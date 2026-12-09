import { cuantosHay, disparadoresPresentes } from './canarioLecturas';
import { DISPARADORES_RETIRO_PAGO_MOVIL } from './esquemaRetirosPagoMovil';

/**
 * C-RETIRO-PAGO-MOVIL: lo liviano del retiro por pago móvil (sin depender de tasas ni de países), para
 * que la billetera y la salud lo usen sin arrastrar importaciones circulares al arrancar.
 */

/** EE. UU. retira con Stripe Connect; el resto, con su Gerente de Zona. */
export const retiraConGerente = (pais: string | null | undefined) =>
  String(pais ?? '').toUpperCase() !== 'US';

/**
 * Salud «retiros_pago_movil»: los cuatro disparadores puestos y cada retiro con su apartado y, si se
 * anuló, su devolución (los de los últimos tres días: una consulta barata).
 */
export async function saludRetirosPagoMovil(
  db: D1Database,
  presentes?: Set<string>,
): Promise<'ok' | 'error'> {
  const hay = cuantosHay(
    presentes ?? (await disparadoresPresentes(db)),
    DISPARADORES_RETIRO_PAGO_MOVIL,
  );
  if (hay !== DISPARADORES_RETIRO_PAGO_MOVIL.length) return 'error';
  const f = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM retiros_pago_movil r WHERE r.creado_en > datetime('now', '-3 days')
          AND (NOT EXISTS (SELECT 1 FROM movimientos m WHERE m.id = 'mov-rpm-' || r.id)
            OR (r.estado = 'anulado' AND NOT EXISTS (SELECT 1 FROM movimientos m WHERE m.id = 'mov-rpm-dev-' || r.id)))`,
    )
    .first<{ n: number }>();
  return Number(f?.n ?? 0) === 0 ? 'ok' : 'error';
}

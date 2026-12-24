/**
 * C-RECARGA-MONTO-RECIBIDO (24 dic 2026) — todo país con pago móvil. La venta de saldo que nace de una
 * recarga por pago móvil lleva el id de la recarga: `va-<8 del agente>-<recarga>`. Así dos toques hacen
 * una sola venta. Si esa venta se anula (monto mal escrito), la recarga vuelve a «pendiente» y la
 * siguiente venta lleva un número detrás (`…-2`, `…-3`): nunca hay más de una venta viva por recarga.
 */
import { ErrorDatos } from './validar';

type Recarga = { id: string; agente_id: string; conductor_id: string };

const base = (r: Recarga) => `va-${r.agente_id.slice(0, 8)}-${r.id}`;

/** Una venta viva (sin anular) de la recarga cuya llave base es `p` (va por la llave primaria). */
const VIVA = (p: string) => `SELECT v.id FROM ventas_saldo_agente v
  WHERE v.id >= ${p} AND v.id < ${p} || '.'
    AND NOT EXISTS (SELECT 1 FROM ventas_saldo_agente_anuladas n WHERE n.venta_id = v.id)`;

/**
 * La venta viva de una recarga (si ya se hizo) y la llave que le toca a la que se haga ahora. Una venta
 * con esa llave que no es de ese conductor o no fue por pago móvil no vale: error, y sigue pendiente.
 */
export async function ventaDeRecarga(db: D1Database, r: Recarga) {
  const f = await db
    .prepare(
      `SELECT (${VIVA('?1')} LIMIT 1) AS viva,
              (SELECT COUNT(*) FROM ventas_saldo_agente_anuladas a
                WHERE a.venta_id >= ?1 AND a.venta_id < ?1 || '.') AS anuladas`,
    )
    .bind(base(r))
    .first<{ viva: string | null; anuladas: number }>();
  if (f?.viva) {
    const suya = await db
      .prepare(
        "SELECT 1 FROM ventas_saldo_agente WHERE id = ? AND conductor_id = ? AND medio = 'pago_movil'",
      )
      .bind(f.viva, r.conductor_id)
      .first();
    if (!suya)
      throw new ErrorDatos(
        'Esa recarga tiene anotada una venta que no es de ese conductor. No se cambió nada: escríbele a Divoox para revisarla.',
        undefined,
        409,
      );
  }
  const anuladas = Number(f?.anuladas ?? 0);
  return { viva: f?.viva ?? null, idem: anuladas ? `${r.id}-${anuladas + 1}` : r.id };
}

/**
 * Cierra la recarga con lo de la venta HECHA (nunca con lo del toque). Solo si esa venta sigue viva. Sin
 * `autorId` la cerró un «No llegó» que se encontró con la venta: quien la acreditó pone su nombre
 * después. true = este toque fue el que la cerró a su nombre.
 */
export async function cerrarConVenta(
  db: D1Database,
  r: Recarga,
  ventaId: string,
  autorId?: string,
) {
  const u = await db
    .prepare(
      `UPDATE recargas_pago_movil SET estado = 'aprobada', venta_id = ?2, atendida_por = ?3,
              atendida_en = COALESCE(atendida_en, datetime('now')),
              recibido = (SELECT CASE WHEN v.paga_en = 'VES' THEN v.ref_monto ELSE v.monto END FROM ventas_saldo_agente v WHERE v.id = ?2),
              acreditado = (SELECT v.monto FROM ventas_saldo_agente v WHERE v.id = ?2)
        WHERE id = ?1 AND (estado = 'pendiente' OR (estado = 'aprobada' AND atendida_por IS NULL))
          AND EXISTS (SELECT 1 FROM ventas_saldo_agente v WHERE v.id = ?2
                        AND v.conductor_id = recargas_pago_movil.conductor_id AND v.medio = 'pago_movil')
          AND NOT EXISTS (SELECT 1 FROM ventas_saldo_agente_anuladas n WHERE n.venta_id = ?2)`,
    )
    .bind(r.id, ventaId, autorId ?? null)
    .run();
  return Boolean(u.meta.changes);
}

/** «No llegó»: solo si sigue pendiente y no hay una venta viva de esa recarga, en la misma sentencia. */
export async function rechazarSinVenta(
  db: D1Database,
  r: Recarga,
  p: { motivo: string; autorId: string },
) {
  const u = await db
    .prepare(
      `UPDATE recargas_pago_movil SET estado = 'rechazada', motivo = ?2, atendida_por = ?3, atendida_en = datetime('now')
        WHERE id = ?1 AND estado = 'pendiente' AND NOT EXISTS (${VIVA('?4')})`,
    )
    .bind(r.id, p.motivo, p.autorId, base(r))
    .run();
  return Boolean(u.meta.changes);
}

/**
 * Al anular la venta de una recarga, la recarga vuelve a «pendiente» para confirmarla con el monto
 * correcto y la tasa que quedó fijada. Va en la MISMA tanda de la anulación y solo si quedó anotada.
 * Null = esa venta no nació de una recarga.
 */
export function recargaVuelveAPendiente(db: D1Database, ventaId: string) {
  // va-<8 del agente>-rpm-<36>[-2]: el id de la recarga mide 40.
  const desde = ventaId.indexOf('-rpm-');
  if (desde < 0) return null;
  const id = ventaId.slice(desde + 1, desde + 41);
  return db
    .prepare(
      `UPDATE recargas_pago_movil SET estado = 'pendiente', venta_id = NULL, recibido = NULL, acreditado = NULL,
              atendida_por = NULL, atendida_en = NULL
        WHERE id = ?1 AND venta_id = ?2 AND estado = 'aprobada'
          AND EXISTS (SELECT 1 FROM ventas_saldo_agente_anuladas n WHERE n.venta_id = ?2)`,
    )
    .bind(id, ventaId);
}

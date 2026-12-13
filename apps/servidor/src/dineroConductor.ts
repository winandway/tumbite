import { saldoLibro } from './internacional/libro';
import { sqlRetirable } from './retirable';
import { ErrorDatos } from './validar';

/**
 * C-PROMO-PASADA-A-SALDO (12 dic 2026, Gerencia) — todos los países. El caso: un conductor de Guayana
 * hizo tres carreras pagadas con la promoción del pasajero, las pasó a su saldo para comisiones, y la
 * app le dijo «Ajuste −4,58» sin explicar. Él y su Gerente entendieron que se le debía efectivo.
 * Esta es la pieza ÚNICA que dice, de un conductor: cuánto se le debe en efectivo (lo que puede retirar
 * hoy), cuánto ganó en carreras pagadas con promoción, y cuánto de eso ya está en su saldo para
 * comisiones (y por eso NO se le debe en efectivo). Solo lee.
 */
export type DineroConductor = {
  moneda: 'USD';
  /** Lo que Divoox le debe en efectivo hoy: lo que puede retirar. */
  debemosEfectivo: number;
  /** Lo ganado en carreras que pagó una promoción (el regalo o el Saldo Divoox del pasajero). */
  conPromocion: number;
  /** Lo que salió de sus ganancias y está en su saldo para comisiones. No se debe en efectivo. */
  pasadoASaldo: number;
};

const VACIO: DineroConductor = {
  moneda: 'USD',
  debemosEfectivo: 0,
  conPromocion: 0,
  pasadoASaldo: 0,
};

/** El dinero de varios conductores, de a cincuenta por consulta (nunca una consulta por persona). */
export async function dineroDeConductores(
  db: D1Database,
  ids: string[],
): Promise<Map<string, DineroConductor>> {
  const salida = new Map<string, DineroConductor>();
  const unicos = [...new Set(ids)];
  for (let i = 0; i < unicos.length; i += 50) {
    const tanda = unicos.slice(i, i + 50);
    const { results } = await db
      .prepare(
        `SELECT u.id, ${sqlRetirable('u.id')} AS efectivo,
                (SELECT COALESCE(SUM(m.monto), 0) FROM movimientos m
                  WHERE m.usuario_id = u.id AND m.monto > 0
                    AND (m.referencia LIKE 'saldo-divoox:%' OR m.referencia LIKE 'regalo-divoox:%')) AS promo,
                -- Lo pasado al saldo, menos lo que el equipo devolvió a sus ganancias.
                (SELECT COALESCE(SUM(-m.monto), 0) FROM movimientos m
                  WHERE m.usuario_id = u.id AND (m.referencia LIKE 'regalo-a-saldo:%'
                     OR m.referencia LIKE 'saldo-a-ganancias:%')) AS pasado
           FROM usuarios u WHERE u.id IN (${tanda.map(() => '?').join(',')})`,
      )
      .bind(...tanda)
      .all<{ id: string; efectivo: number; promo: number; pasado: number }>();
    for (const r of results)
      salida.set(r.id, {
        moneda: 'USD',
        debemosEfectivo: Math.max(0, Number(r.efectivo)),
        conPromocion: Number(r.promo),
        pasadoASaldo: Math.max(0, Number(r.pasado)),
      });
  }
  return salida;
}

export async function dineroDeConductor(db: D1Database, id: string): Promise<DineroConductor> {
  return (await dineroDeConductores(db, [id])).get(id) ?? VACIO;
}

// ───────────── C-DEVOLVER-A-GANANCIAS: deshacer un «pasar a mi saldo», por excepción ─────────────

/**
 * C-DEVOLVER-A-GANANCIAS (12 dic 2026, Richard vía Gerencia) — todos los países. Un conductor pasó a su
 * saldo para comisiones lo ganado en carreras pagadas con promoción y después quiso cobrarlo. Es una
 * excepción que hace el equipo a mano: ese traspaso vuelve de su saldo a sus ganancias retirables.
 * - Solo sobre un traspaso suyo (`cargas_saldo_conductor` de tipo `regalo_a_saldo`), por su monto entero.
 * - Una sola vez por traspaso: la referencia del libro es única (repetir no mueve nada).
 * - Solo si su saldo disponible alcanza (lo apartado vive en otro bolsillo y no se toca); nunca deja
 *   el saldo en negativo.
 * - Las dos patas (sale del saldo, entra a ganancias) y la auditoría van en UN lote: todo o nada.
 * No se borra el pago del regalo: el traspaso sigue contando como hecho, así la regla automática no
 * vuelve a pasar ese dinero al saldo.
 */
export type TraspasoASaldo = {
  id: string;
  monto: number;
  moneda: string;
  fecha: string;
  /** Cuándo se devolvió a sus ganancias (null = sigue en su saldo). */
  devueltoEn: string | null;
};

const refLibro = (cargaId: string) => `devolver-a-ganancias:${cargaId}`;
const refMovimiento = (cargaId: string) => `saldo-a-ganancias:${cargaId}`;

/** Los traspasos de ganancias a saldo de un conductor, con lo que ya se devolvió. */
export async function traspasosASaldo(db: D1Database, conductorId: string) {
  const { results } = await db
    .prepare(
      `SELECT c.id, c.monto, c.moneda, c.creado_en AS fecha,
              (SELECT l.creado_en FROM libro l WHERE l.referencia = 'devolver-a-ganancias:' || c.id) AS devueltoEn
         FROM cargas_saldo_conductor c
        WHERE c.conductor_id = ? AND c.tipo = 'regalo_a_saldo' ORDER BY c.creado_en DESC LIMIT 100`,
    )
    .bind(conductorId)
    .all<TraspasoASaldo>();
  return results.map((r) => ({ ...r, monto: Number(r.monto), devueltoEn: r.devueltoEn ?? null }));
}

export async function devolverAGanancias(
  db: D1Database,
  d: { conductorId: string; cargaId: string; motivo: string; autorId: string },
) {
  const carga = await db
    .prepare(
      `SELECT id, monto, pais, moneda FROM cargas_saldo_conductor
        WHERE id = ? AND conductor_id = ? AND tipo = 'regalo_a_saldo'`,
    )
    .bind(d.cargaId, d.conductorId)
    .first<{ id: string; monto: number; pais: string; moneda: string }>();
  if (!carga)
    throw new ErrorDatos('Ese traspaso a saldo no existe para este conductor.', 'cargaId', 404);
  const monto = Number(carga.monto);
  const antes = await saldoLibro(db, d.conductorId, 'prepago', carga.pais, carga.moneda);
  const [libro] = await db.batch([
    // Sale del saldo SOLO si alcanza y si este traspaso no se devolvió antes (referencia única).
    db
      .prepare(
        `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, autor_id)
         SELECT ?1, ?2, 'prepago', ?3, ?4, ?5, 'devolucion_a_ganancias', ?6, ?7
          WHERE (SELECT COALESCE(SUM(monto), 0) FROM libro
                  WHERE cuenta_id = ?2 AND bolsillo = 'prepago' AND pais = ?3 AND moneda = ?4) >= ?8`,
      )
      .bind(
        crypto.randomUUID(),
        d.conductorId,
        carga.pais,
        carga.moneda,
        -monto,
        refLibro(carga.id),
        d.autorId,
        monto,
      ),
    // Entra a sus ganancias solo si la pata del saldo existe, y una sola vez.
    db
      .prepare(
        `INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia)
         SELECT ?1, ?2, ?3, 'ajuste', ?4
          WHERE EXISTS (SELECT 1 FROM libro WHERE referencia = ?5)
            AND NOT EXISTS (SELECT 1 FROM movimientos WHERE referencia = ?4)`,
      )
      .bind(crypto.randomUUID(), d.conductorId, monto, refMovimiento(carga.id), refLibro(carga.id)),
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         SELECT ?1, 'conductor.devolver_a_ganancias', ?2, ?3, ?4
          WHERE EXISTS (SELECT 1 FROM libro WHERE referencia = ?5 AND autor_id = ?1)
            AND NOT EXISTS (SELECT 1 FROM auditoria_admin
                             WHERE accion = 'conductor.devolver_a_ganancias' AND objeto = ?2)`,
      )
      .bind(
        d.autorId,
        `${d.conductorId}:${carga.id}`,
        JSON.stringify({ saldo: antes }),
        JSON.stringify({ monto, moneda: carga.moneda, motivo: d.motivo, traspaso: carga.id }),
        refLibro(carga.id),
      ),
  ]);
  if (!libro?.meta.changes) {
    const ya = await db
      .prepare('SELECT 1 FROM libro WHERE referencia = ?')
      .bind(refLibro(carga.id))
      .first();
    throw new ErrorDatos(
      ya
        ? 'Ese traspaso ya se devolvió a sus ganancias. No se puede repetir.'
        : 'Su saldo disponible no alcanza para devolver ese traspaso. No se movió nada.',
      'cargaId',
      409,
    );
  }
  return {
    monto,
    moneda: carga.moneda,
    saldo: await saldoLibro(db, d.conductorId, 'prepago', carga.pais, carga.moneda),
    dinero: await dineroDeConductor(db, d.conductorId),
  };
}

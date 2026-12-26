import type { Env } from './env';
import { contarViajeClienteConductor } from './clientesConductor';
import { cobroRetenido } from './cobroRetenido';
import { revisarReferidos } from './programaReferidos';
import { REGLA_PROMO, contarViajePromo } from './promoCarreras';
import { contarViajeFidelidad } from './saldoRegalos';

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR (26 dic 2026) — todos los países. Lo que un viaje terminado suma a los
 * premios: referidos, regalo por viajes, promo de carreras y la ganancia de quien trajo al cliente. Con
 * el cobro en revisión (o rechazado) no suma nada; al aprobarlo se llama otra vez, con la hora en que
 * terminó. Cada pieza cuenta un viaje una sola vez. Nunca frena el cierre ni la decisión del equipo.
 */
export async function contarViajeParaPremios(
  env: Env | undefined,
  db: D1Database,
  p: { operacionId: string; conductorId: string },
) {
  try {
    if (await cobroRetenido(db, p.operacionId)) return;
    const v = await db
      .prepare(
        `SELECT o.cliente_id, v.terminado_en FROM operaciones o LEFT JOIN viajes v ON v.operacion_id = o.id
          WHERE o.id = ?`,
      )
      .bind(p.operacionId)
      .first<{ cliente_id: string; terminado_en: string | null }>();
    const cuando = v?.terminado_en ? new Date(`${v.terminado_en.replace(' ', 'T')}Z`) : new Date();
    // C-REFERIDOS-EQUIPOS: si el conductor o el pasajero son invitados, se revisa su premio.
    for (const quien of [p.conductorId, v?.cliente_id])
      if (quien)
        await revisarReferidos(db, quien).catch((e: unknown) =>
          console.error('viajes: premio de referidos', e),
        );
    // C-SALDO-FIDELIDAD: cuenta para el regalo por viajes de su ciudad (si está encendido).
    await contarViajeFidelidad(env, db, p);
    // C-PROMO-CARRERAS: la carrera pagada cuenta para el premio (si la promo corría al terminar).
    await contarViajePromo(env, db, p, cuando);
    // C-REFERIDOS-CLIENTES-CONDUCTOR: el conductor que trajo al pasajero gana su parte de la comisión.
    await contarViajeClienteConductor(env, db, p.operacionId, cuando);
  } catch (e) {
    console.error('viajes: no se pudo contar el viaje para los premios', p.operacionId, e);
  }
}

/**
 * El pasajero avisó con el viaje ya contado: deja de contar para el regalo por viajes y la promo (si se
 * aprueba, se vuelve a contar). Los viajes que ya dieron un regalo no se tocan: ese regalo no se quita.
 */
export async function descontarViajeDeRegalos(db: D1Database, operacionId: string) {
  await db
    .prepare(
      `DELETE FROM saldo_fidelidad_viajes
        WHERE (operacion_id = 'promo:' || ?1 AND regla_id = ?2)
           OR (operacion_id = ?1 AND NOT EXISTS (
                SELECT 1 FROM saldo_fidelidad_viajes x JOIN saldo_cliente_lotes l
                    ON l.movimiento_ref = 'fidelidad:' || x.regla_id || ':' || x.cliente_id || ':' || x.numero
                 WHERE x.regla_id = saldo_fidelidad_viajes.regla_id
                   AND x.cliente_id = saldo_fidelidad_viajes.cliente_id
                   AND x.numero >= saldo_fidelidad_viajes.numero))`,
    )
    .bind(operacionId, REGLA_PROMO)
    .run();
}

/**
 * El equipo rechazó el cobro: además, sale lo anotado a quien trajo al cliente (deja libre su tope y el
 * presupuesto). Si ya se le había acreditado, se compensa con lo siguiente que gane: no se le cobra.
 */
export async function descontarViajeDePremios(db: D1Database, operacionId: string) {
  await descontarViajeDeRegalos(db, operacionId);
  await db
    .prepare('DELETE FROM ganancias_clientes_conductor WHERE operacion_id = ?')
    .bind(operacionId)
    .run();
}

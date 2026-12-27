import type { Env } from './env';
import { contarViajeClienteConductor } from './clientesConductor';
import { cobroRetenido } from './cobroRetenido';
import { confirmarInvitada } from './fundador';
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

/** Se carga al usarla: arriba cerraría un círculo de módulos (metas → WhatsApp → rutas → aquí). */
const metas = () => import('./metasBono');

/**
 * El equipo aprobó el cobro: recién ahora el viaje cuenta para todo. También lo llama el reloj si el
 * servidor se cayó a mitad. Cada pieza tiene su llave: repetirla no paga dos veces. Nunca lanza.
 */
export async function contarCobroAprobado(
  env: Env | undefined,
  db: D1Database,
  p: { operacionId: string; conductorId: string },
) {
  await confirmarInvitada(db, p.operacionId).catch((e: unknown) =>
    console.error('cobro aprobado: puntos de la carrera invitada', p.operacionId, String(e)),
  );
  await contarViajeParaPremios(env, db, p);
  await metas()
    .then((m) => m.pagarMetasDelViaje(env, db, p.operacionId))
    .catch((e: unknown) =>
      console.error('cobro aprobado: bono por meta', p.operacionId, String(e)),
    );
}

/** Cuántos viajes aprobados repara una pasada del reloj, y las filas que puede escribir cada uno. */
export const LOTE_PREMIOS_APROBADOS = 10;
export const PRESUPUESTO_PREMIOS_APROBADOS = LOTE_PREMIOS_APROBADOS * 40;

/**
 * La red (cada hora): cobros aprobados en el último día a los que les falta algún premio de un programa
 * encendido, por si el servidor se cayó justo después de aprobar. Sin nada que reparar, es una lectura.
 * Un viaje al que no le toca un premio (tope lleno, pagado con regalo) puede salir en la lista: se vuelve
 * a mirar sin escribir. Por eso el orden es al azar: esos nunca le tapan el turno a los demás.
 */
export async function repararPremiosAprobados(env: Env | undefined, db: D1Database) {
  const { SQL_META_DEL_VIAJE } = await metas();
  const { results } = await db
    .prepare(
      `SELECT r.operacion_id, r.conductor_id
         FROM cobros_viaje_revision r JOIN operaciones o ON o.id = r.operacion_id
        WHERE r.estado = 'aprobado' AND r.creado_en > datetime('now', '-90 days')
          AND r.resuelto_en > datetime('now', '-1 day') AND r.resuelto_en < datetime('now', '-5 minutes')
          AND (EXISTS (SELECT 1 FROM fundador_viajes f WHERE f.operacion_id = o.id
                         AND f.estado = 'terminado' AND f.sin_puntos = 1 AND f.conductor_id IS NOT NULL)
            OR (EXISTS (SELECT 1 FROM saldo_reglas_regalo g WHERE g.tipo = 'fidelidad' AND g.zona_id = o.zona_id
                          AND g.encendida = 1 AND g.cada_viajes > 0)
                AND NOT EXISTS (SELECT 1 FROM saldo_fidelidad_viajes x WHERE x.operacion_id = o.id))
            OR (EXISTS (SELECT 1 FROM config c WHERE c.clave = 'promo_carreras')
                AND NOT EXISTS (SELECT 1 FROM saldo_fidelidad_viajes x WHERE x.operacion_id = 'promo:' || o.id))
            OR (EXISTS (SELECT 1 FROM clientes_de_conductor v WHERE v.cliente_id = o.cliente_id AND v.estado = 'activo')
                AND NOT EXISTS (SELECT 1 FROM ganancias_clientes_conductor g WHERE g.operacion_id = o.id))
            OR EXISTS (SELECT 1 FROM metas_bono m WHERE ${SQL_META_DEL_VIAJE}))
        ORDER BY random() LIMIT ${LOTE_PREMIOS_APROBADOS}`,
    )
    .all<{ operacion_id: string; conductor_id: string }>();
  for (const r of results)
    await contarCobroAprobado(env, db, {
      operacionId: r.operacion_id,
      conductorId: r.conductor_id,
    });
  return results.length;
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

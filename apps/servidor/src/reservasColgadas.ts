/**
 * C-RESERVA-VIAJE-DEVUELTA (16 dic 2026, aprobado por Gerencia; dinero de conductores) — todos los
 * países. La reparación del reloj: lo que un conductor tiene apartado de una operación que ya no es
 * suya (viaje o pedido de comida cancelado, sin conductor, no se presentó, o que tomó otro) y lleva
 * más de 10 minutos así, vuelve a su dueño con la misma devolución idempotente de siempre.
 *
 * C-RESERVA-POR-VUELTA: y al revés, la comisión que sigue apartada de un viaje que ESE conductor
 * terminó hace más de 10 minutos (la petición de «terminar» se cortó) se cobra, como en el cierre.
 *
 * SOLO lo apartado desde que el arreglo corre en producción (`corteReservasColgadas`). Lo de antes
 * (los 0,69 USD del 15 dic en El Vigía) espera el sí de Richard: se devuelve a mano, una por una,
 * con la ruta de soporte `POST /datos/admin/reservas-colgadas/devolver` (nunca sola).
 */
import {
  MINUTOS_RESERVA_COLGADA,
  cobrarReservaViaje,
  corteReservasColgadas,
  devolverReservaViaje,
  leerCorteReservas,
  reservasSinViaje,
} from './finanzas/conductor';
import { SIN_COBRO_RETENIDO } from './cobroRetenido';
import { cerrarReservasPorCancelacion } from './internacional/cobroDirecto';
import { liberarSiNoEsSuyo, reservaVigente } from './internacional/libro';

/** Cuántas arregla como mucho en una vuelta (cada una son dos filas del libro). */
export const LOTE_RESERVAS_COLGADAS = 50;
/**
 * C-RESERVA-SIN-VENTANA: cuántos días hacia atrás mira como mucho, aunque el corte sea más viejo. Lo
 * que siga apartado más tiempo ya estuvo en rojo en la salud todo ese tiempo (`saludReservasColgadas`).
 */
export const DIAS_VENTANA_RESERVAS = 30;
/** La salud avisa lo que la reparación ya tendría que haber arreglado: corre cada media hora. */
export const MINUTOS_SALUD_RESERVAS = 60;

type Colgada =
  | { tipo: 'viaje'; operacionId: string; conductorId: string }
  | { tipo: 'comida'; pedidoId: string; repartidorId: string };

/**
 * Cada fila de lo apartado desde el corte (`?1`, nunca más de DIAS_VENTANA_RESERVAS días), por FECHA
 * con el índice parcial `libro_reservado_fecha` (C-LECTURAS-VUELTA-RUTAS: nunca todas las reservas
 * de la historia), con su viaje o su pedido. El viaje sale de la referencia
 * «reserva_viaje:<viaje>:<conductor>:…» (por rango, sin LIKE); el pedido, de su columna.
 */
const FILAS_APARTADAS = `SELECT
         CASE WHEN l.referencia >= 'reserva_viaje:' AND l.referencia < 'reserva_viaje;'
              THEN substr(l.referencia, 15, instr(substr(l.referencia, 15), ':') - 1) END AS op,
         CASE WHEN l.referencia >= 'reserva_viaje:' AND l.referencia < 'reserva_viaje;'
              THEN NULL ELSE l.pedido_id END AS pedido,
         l.cuenta_id, l.monto, l.creado_en
    FROM libro l INDEXED BY libro_reservado_fecha
   WHERE l.bolsillo = 'reservado'
     AND l.creado_en >= max(?1, datetime('now', '-${DIAS_VENTANA_RESERVAS} days'))`;

/**
 * Fuera lo que sigue siendo suyo y en curso (no hay nada que arreglar todavía): su viaje sin terminar
 * (ni cancelado, ni sin conductor, ni «no se presentó»), su viaje con el cobro en revisión del equipo
 * (C-INICIO-IMPOSIBLE-DE-OLVIDAR: la comisión espera con él) o su pedido sin cancelar. Las mismas reglas
 * que confirman cada una abajo, dentro de la consulta: lo que siguen haciendo, por mucho que sea, no
 * ocupa el lote de lo que sí hay que arreglar.
 */
const NO_SIGUE_EN_CURSO = `NOT EXISTS (
         SELECT 1 FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
          WHERE g.op IS NOT NULL AND o.id = g.op AND o.conductor_id = g.cuenta_id
            AND o.estado_general NOT IN ('terminada', 'cancelada', 'sin_conductor')
            AND v.estado <> 'no_show')
     AND (g.op IS NULL OR ${SIN_COBRO_RETENIDO('g.op')})
     AND NOT EXISTS (
         SELECT 1 FROM pedidos p
          WHERE g.pedido IS NOT NULL AND p.id = g.pedido AND p.repartidor_id = g.cuenta_id
            AND p.estado <> 'cancelado')`;

/**
 * C-RESERVA-SIN-VENTANA (16 dic 2026, hallazgo del revisor de la F0-1): la vuelta sumaba solo las 500
 * filas más nuevas y lo colgado más viejo, con unos ciento cincuenta viajes después, quedaba fuera
 * para siempre. Ahora la base suma cada viaje o pedido de la ventana y devuelve solo lo que sigue
 * apartado (suma positiva) y ya no está en curso, de lo más viejo a lo más nuevo, hasta el lote.
 * Cada candidata se confirma después por su clave (viaje o pedido): una devolución de los últimos
 * minutos que quede fuera de la ventana solo hace que se pida devolver otra vez, y es idempotente.
 */
export async function candidatasColgadas(
  db: D1Database,
  desde: string,
  minutos = MINUTOS_RESERVA_COLGADA,
): Promise<Colgada[]> {
  const { results } = await db
    .prepare(
      `SELECT g.op, g.pedido, g.cuenta_id FROM (
         SELECT r.op, r.pedido, r.cuenta_id, MIN(r.creado_en) AS primera
           FROM (${FILAS_APARTADAS} AND l.creado_en < datetime('now', ?2)) r
          WHERE r.op IS NOT NULL OR r.pedido IS NOT NULL
          GROUP BY r.op, r.pedido, r.cuenta_id
         HAVING SUM(r.monto) > 0) g
        WHERE ${NO_SIGUE_EN_CURSO}
        ORDER BY g.primera
        LIMIT ?3`,
    )
    .bind(desde, `-${minutos} minutes`, LOTE_RESERVAS_COLGADAS)
    .all<{ op: string | null; pedido: string | null; cuenta_id: string }>();
  return results.map((f): Colgada =>
    f.op != null
      ? { tipo: 'viaje', operacionId: f.op, conductorId: f.cuenta_id }
      : { tipo: 'comida', pedidoId: f.pedido ?? '', repartidorId: f.cuenta_id },
  );
}

/** Lo que la pieza `reservasColgadas` pone en rojo (?1 el corte, ?2 los minutos): la salud y su causa. */
export const SQL_RESERVAS_SIN_ARREGLAR = `SELECT g.op AS operacion, g.pedido AS pedido, g.desde AS desde FROM (
         SELECT r.op, r.pedido, r.cuenta_id, MIN(r.creado_en) AS desde
           FROM (${FILAS_APARTADAS}) r
          WHERE r.op IS NOT NULL OR r.pedido IS NOT NULL
          GROUP BY r.op, r.pedido, r.cuenta_id
         HAVING SUM(r.monto) > 0
            AND MAX(CASE WHEN r.monto > 0 THEN r.creado_en END) < datetime('now', ?2)) g
        WHERE ${NO_SIGUE_EN_CURSO}
          AND NOT EXISTS (SELECT 1 FROM operaciones o
                           WHERE g.op IS NOT NULL AND o.id = g.op
                             AND o.actualizado_en >= datetime('now', ?2))
          AND NOT EXISTS (SELECT 1 FROM pedidos p
                           WHERE g.pedido IS NOT NULL AND p.id = g.pedido
                             AND p.cancelado_en >= datetime('now', ?2))`;

/**
 * C-RESERVA-SIN-VENTANA: la pieza `reservasColgadas` de la salud. Rojo si algo sigue apartado de un
 * viaje o un pedido que ya no está en curso y la reparación no lo arregló en más de una hora (dos
 * vueltas del reloj): ni se devolvió ni se cobró. Cuenta desde que dejó de ser suyo (el viaje que se
 * actualizó o el pedido que se canceló hace menos de una hora todavía tiene tiempo). Es pieza de
 * operación: se ve en rojo y avisa, sin tumbar el sitio. Solo lee (nada escribe por mirar).
 */
export async function saludReservasColgadas(db: D1Database): Promise<'ok' | 'error'> {
  const vieja = await db
    .prepare(`${SQL_RESERVAS_SIN_ARREGLAR} LIMIT 1`)
    .bind(await leerCorteReservas(db), `-${MINUTOS_SALUD_RESERVAS} minutes`)
    .first();
  return vieja ? 'error' : 'ok';
}

/** ¿El pedido ya no es de ese repartidor (o se canceló)? Por su clave. */
async function pedidoAjeno(db: D1Database, pedidoId: string, repartidorId: string) {
  const p = await db
    .prepare('SELECT estado, repartidor_id FROM pedidos WHERE id = ?')
    .bind(pedidoId)
    .first<{ estado: string; repartidor_id: string | null }>();
  if (!p) return null;
  if (p.estado === 'cancelado') return { cancelado: true };
  return p.repartidor_id !== repartidorId ? { cancelado: false } : null;
}

/** ¿Ese conductor terminó el viaje hace más de N minutos? Por su clave. */
async function viajeTerminadoPor(db: D1Database, operacionId: string, conductorId: string) {
  return db
    .prepare(
      `SELECT 1 FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
        WHERE o.id = ?1 AND o.conductor_id = ?2 AND v.estado = 'terminado'
          AND o.actualizado_en < datetime('now', ?3)
          AND ${SIN_COBRO_RETENIDO('o.id')}`,
    )
    .bind(operacionId, conductorId, `-${MINUTOS_RESERVA_COLGADA} minutes`)
    .first();
}

/** La vuelta del reloj. Devuelve cuántas reservas devolvió (viajes y comida) y cuántas cobró. */
export async function repararReservasColgadas(db: D1Database) {
  const desde = await corteReservasColgadas(db);
  let viajes = 0;
  let comida = 0;
  let cobradas = 0;
  for (const c of await candidatasColgadas(db, desde)) {
    if (c.tipo === 'viaje') {
      // Se confirma con la misma regla de siempre: el viaje ya no es suyo y la reserva es del corte.
      const sigue = (
        await reservasSinViaje(db, {
          operacionId: c.operacionId,
          desde,
          minutos: MINUTOS_RESERVA_COLGADA,
        })
      ).some((r) => r.conductorId === c.conductorId);
      if (sigue) {
        if ((await devolverReservaViaje(db, c.operacionId, c.conductorId, 'reparada_colgada')) > 0)
          viajes++;
      } else if (
        (await viajeTerminadoPor(db, c.operacionId, c.conductorId)) &&
        (await cobrarReservaViaje(db, c.operacionId, c.conductorId)) > 0
      )
        cobradas++;
      continue;
    }
    const ajeno = await pedidoAjeno(db, c.pedidoId, c.repartidorId);
    if (!ajeno || (await reservaVigente(db, c.pedidoId, c.repartidorId)).monto <= 0) continue;
    if (ajeno.cancelado) await cerrarReservasPorCancelacion(db, c.pedidoId);
    else await liberarSiNoEsSuyo(db, c.pedidoId, c.repartidorId, 'reparada_colgada');
    if ((await reservaVigente(db, c.pedidoId, c.repartidorId)).monto <= 0) comida++;
  }
  return { viajes, comida, cobradas, desde };
}

/**
 * Para soporte: los viajes con comisión colgada de ANTES del corte (los que la reparación no toca),
 * para devolverlos uno por uno con la ruta de admin. Nadie la corre sin el sí de Richard.
 */
export async function reservasColgadasAnteriores(db: D1Database) {
  return reservasSinViaje(db, {
    antesDe: await leerCorteReservas(db),
    minutos: MINUTOS_RESERVA_COLGADA,
    limite: 200,
  });
}

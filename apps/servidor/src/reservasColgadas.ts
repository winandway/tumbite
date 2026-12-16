/**
 * C-RESERVA-VIAJE-DEVUELTA (16 dic 2026, aprobado por Gerencia; dinero de conductores) — todos los
 * países. La reparación del reloj: lo que un conductor tiene apartado de una operación que ya no es
 * suya (viaje o pedido de comida cancelado, sin conductor, no se presentó, o que tomó otro) y lleva
 * más de 10 minutos así, vuelve a su dueño con la misma devolución idempotente de siempre.
 *
 * SOLO lo apartado desde que el arreglo corre en producción (`corteReservasColgadas`). Lo de antes
 * (los 0,69 USD del 15 dic en El Vigía) espera el sí de Richard: se devuelve a mano, una por una,
 * con la ruta de soporte `POST /datos/admin/reservas-colgadas/devolver` (nunca sola).
 */
import {
  MINUTOS_RESERVA_COLGADA,
  corteReservasColgadas,
  devolverReservaViaje,
  leerCorteReservas,
  reservasSinViaje,
} from './finanzas/conductor';
import { cerrarReservasPorCancelacion } from './internacional/cobroDirecto';
import { liberarReserva, reservaVigente } from './internacional/libro';

/** Cuántas revisa como mucho en una vuelta (cada una son dos filas del libro). */
export const LOTE_RESERVAS_COLGADAS = 50;

/** Reservas de comida de repartidores que ya no tienen el pedido (o el pedido se canceló). */
export async function reservasComidaColgadas(
  db: D1Database,
  o: { desde: string | null; minutos: number | null; limite?: number },
): Promise<{ pedidoId: string; repartidorId: string; cancelado: boolean }[]> {
  const { results } = await db
    .prepare(
      `SELECT l.pedido_id AS pedidoId, l.cuenta_id AS repartidorId,
              (p.estado = 'cancelado') AS cancelado
         FROM libro l JOIN pedidos p ON p.id = l.pedido_id
        -- Por el índice único de la referencia: solo las reservas de comida, nunca el libro entero.
        WHERE l.referencia >= 'reserva:' AND l.referencia < 'reserva;'
          AND l.bolsillo = 'reservado' AND substr(l.referencia, -10) = ':reservado'
          AND (p.estado = 'cancelado'
               OR (p.estado <> 'entregado' AND (p.repartidor_id IS NULL OR p.repartidor_id <> l.cuenta_id))
               OR (p.estado = 'entregado' AND p.repartidor_id <> l.cuenta_id))
          AND (?1 IS NULL OR l.creado_en >= ?1)
          AND (?2 IS NULL OR l.creado_en < datetime('now', ?2))
        LIMIT ?3`,
    )
    .bind(
      o.desde,
      o.minutos == null ? null : `-${o.minutos} minutes`,
      o.limite ?? LOTE_RESERVAS_COLGADAS,
    )
    .all<{ pedidoId: string; repartidorId: string; cancelado: number }>();
  const colgadas: { pedidoId: string; repartidorId: string; cancelado: boolean }[] = [];
  for (const f of results)
    if ((await reservaVigente(db, f.pedidoId, f.repartidorId)).monto > 0)
      colgadas.push({ ...f, cancelado: Number(f.cancelado) === 1 });
  return colgadas;
}

/** Cierra una reserva de comida colgada: cancelado = la regla de cancelación; si no, se libera. */
async function cerrarComida(
  db: D1Database,
  r: { pedidoId: string; repartidorId: string; cancelado: boolean },
) {
  if (r.cancelado) await cerrarReservasPorCancelacion(db, r.pedidoId);
  else await liberarReserva(db, r.pedidoId, r.repartidorId, 'reparada_colgada');
  return (await reservaVigente(db, r.pedidoId, r.repartidorId)).monto <= 0;
}

/** La vuelta del reloj. Devuelve cuántas reservas arregló (viajes y comida). */
export async function repararReservasColgadas(db: D1Database) {
  const desde = await corteReservasColgadas(db);
  let viajes = 0;
  for (const r of await reservasSinViaje(db, {
    desde,
    minutos: MINUTOS_RESERVA_COLGADA,
    limite: LOTE_RESERVAS_COLGADAS,
  }))
    if ((await devolverReservaViaje(db, r.operacionId, r.conductorId, 'reparada_colgada')) > 0)
      viajes++;
  let comida = 0;
  for (const r of await reservasComidaColgadas(db, { desde, minutos: MINUTOS_RESERVA_COLGADA }))
    if (await cerrarComida(db, r)) comida++;
  return { viajes, comida, desde };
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

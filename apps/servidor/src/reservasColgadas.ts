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

/** Cuántas arregla como mucho en una vuelta (cada una son dos filas del libro). */
export const LOTE_RESERVAS_COLGADAS = 50;
/** Cuántas filas de lo apartado mira como mucho en una vuelta (la ventana desde el corte). */
const FILAS_VENTANA = 500;

type Colgada =
  | { tipo: 'viaje'; operacionId: string; conductorId: string }
  | { tipo: 'comida'; pedidoId: string; repartidorId: string };

/**
 * UNA pasada por lo apartado desde el corte y de más de N minutos, por FECHA con el índice parcial
 * `libro_reservado_fecha` (C-LECTURAS-VUELTA-RUTAS: nunca todas las reservas de la historia). De ahí
 * salen las candidatas; cada una se confirma después por su clave (viaje o pedido). Una devolución
 * de los últimos minutos que quede fuera de la ventana solo hace que se pida devolver otra vez, y
 * la devolución es idempotente.
 */
export async function candidatasColgadas(
  db: D1Database,
  desde: string,
  minutos = MINUTOS_RESERVA_COLGADA,
): Promise<Colgada[]> {
  const { results } = await db
    .prepare(
      `SELECT l.cuenta_id, l.monto, l.referencia, l.pedido_id FROM libro l INDEXED BY libro_reservado_fecha
        WHERE l.bolsillo = 'reservado' AND l.creado_en >= ?1 AND l.creado_en < datetime('now', ?2)
        LIMIT ?3`,
    )
    .bind(desde, `-${minutos} minutes`, FILAS_VENTANA)
    .all<{
      cuenta_id: string;
      monto: number;
      referencia: string | null;
      pedido_id: string | null;
    }>();
  const viajes = new Map<string, { operacionId: string; conductorId: string; suma: number }>();
  const comida = new Map<string, Colgada>();
  for (const f of results) {
    const ref = f.referencia ?? '';
    if (ref.startsWith('reserva_viaje:')) {
      const operacionId = ref.slice('reserva_viaje:'.length).split(':')[0] ?? '';
      const clave = `${operacionId}|${f.cuenta_id}`;
      const v = viajes.get(clave) ?? { operacionId, conductorId: f.cuenta_id, suma: 0 };
      v.suma += Number(f.monto);
      viajes.set(clave, v);
    } else if (ref.startsWith('reserva:') && ref.endsWith(':reservado') && f.pedido_id)
      comida.set(`${f.pedido_id}|${f.cuenta_id}`, {
        tipo: 'comida',
        pedidoId: f.pedido_id,
        repartidorId: f.cuenta_id,
      });
  }
  return [
    ...[...viajes.values()]
      .filter((v) => v.suma > 0)
      .map((v): Colgada => ({
        tipo: 'viaje',
        operacionId: v.operacionId,
        conductorId: v.conductorId,
      })),
    ...comida.values(),
  ].slice(0, LOTE_RESERVAS_COLGADAS);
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

/** La vuelta del reloj. Devuelve cuántas reservas arregló (viajes y comida). */
export async function repararReservasColgadas(db: D1Database) {
  const desde = await corteReservasColgadas(db);
  let viajes = 0;
  let comida = 0;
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
      if (
        sigue &&
        (await devolverReservaViaje(db, c.operacionId, c.conductorId, 'reparada_colgada')) > 0
      )
        viajes++;
      continue;
    }
    const ajeno = await pedidoAjeno(db, c.pedidoId, c.repartidorId);
    if (!ajeno || (await reservaVigente(db, c.pedidoId, c.repartidorId)).monto <= 0) continue;
    if (ajeno.cancelado) await cerrarReservasPorCancelacion(db, c.pedidoId);
    else await liberarReserva(db, c.pedidoId, c.repartidorId, 'reparada_colgada');
    if ((await reservaVigente(db, c.pedidoId, c.repartidorId)).monto <= 0) comida++;
  }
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

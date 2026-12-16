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
import { cerrarReservasPorCancelacion } from './internacional/cobroDirecto';
import { liberarSiNoEsSuyo, reservaVigente } from './internacional/libro';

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
 *
 * C-RESERVA-POR-VUELTA: se leen SIEMPRE las filas más nuevas (el corte es fijo y lo apartado desde
 * entonces solo crece), y de ahí se arregla primero lo que lleva más tiempo. Solo es candidato lo que
 * suma algo apartado, en los viajes y en la comida.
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
        ORDER BY l.creado_en DESC LIMIT ?3`,
    )
    .bind(desde, `-${minutos} minutes`, FILAS_VENTANA)
    .all<{
      cuenta_id: string;
      monto: number;
      referencia: string | null;
      pedido_id: string | null;
    }>();
  const sumas = new Map<string, { suma: number; colgada: Colgada }>();
  // De la más vieja a la más nueva: con más candidatas que el lote, primero lo que más lleva.
  for (const f of [...results].reverse()) {
    const ref = f.referencia ?? '';
    const colgada: Colgada | null = ref.startsWith('reserva_viaje:')
      ? { tipo: 'viaje', operacionId: ref.split(':')[1] ?? '', conductorId: f.cuenta_id }
      : f.pedido_id
        ? { tipo: 'comida', pedidoId: f.pedido_id, repartidorId: f.cuenta_id }
        : null;
    if (!colgada) continue;
    const clave = `${colgada.tipo === 'viaje' ? colgada.operacionId : colgada.pedidoId}|${f.cuenta_id}`;
    const s = sumas.get(clave) ?? { suma: 0, colgada };
    s.suma += Number(f.monto);
    sumas.set(clave, s);
  }
  const conSaldo = [...sumas.values()].filter((s) => s.suma > 0).map((s) => s.colgada);
  // Antes del tope, fuera lo que sigue siendo suyo y en curso: muchos viajes o pedidos en marcha no
  // tapan a los que sí hay que arreglar.
  const enCurso = await siguenEnCurso(db, conSaldo);
  return conSaldo.filter((c) => !enCurso.has(claveColgada(c))).slice(0, LOTE_RESERVAS_COLGADAS);
}

const claveColgada = (c: Colgada) =>
  c.tipo === 'viaje' ? `${c.operacionId}|${c.conductorId}` : `${c.pedidoId}|${c.repartidorId}`;

/**
 * C-RESERVA-POR-VUELTA: de esas, cuáles siguen siendo de su conductor y en curso (no hay nada que
 * arreglar todavía). Las mismas reglas que confirman cada una abajo, en UNA llamada para todas.
 */
async function siguenEnCurso(db: D1Database, colgadas: Colgada[]): Promise<Set<string>> {
  const viajes = colgadas.flatMap((c) => (c.tipo === 'viaje' ? [c.operacionId] : []));
  const pedidos = colgadas.flatMap((c) => (c.tipo === 'comida' ? [c.pedidoId] : []));
  if (!viajes.length && !pedidos.length) return new Set();
  const [ops, peds] = await db.batch<{ id: string; cuenta: string }>([
    db
      .prepare(
        `SELECT o.id, o.conductor_id AS cuenta FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
          WHERE o.id IN (SELECT value FROM json_each(?1)) AND o.conductor_id IS NOT NULL
            AND o.estado_general NOT IN ('terminada', 'cancelada', 'sin_conductor') AND v.estado <> 'no_show'`,
      )
      .bind(JSON.stringify(viajes)),
    db
      .prepare(
        `SELECT id, repartidor_id AS cuenta FROM pedidos
          WHERE id IN (SELECT value FROM json_each(?1)) AND repartidor_id IS NOT NULL AND estado <> 'cancelado'`,
      )
      .bind(JSON.stringify(pedidos)),
  ]);
  return new Set(
    [...(ops?.results ?? []), ...(peds?.results ?? [])].map((f) => `${f.id}|${f.cuenta}`),
  );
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
          AND o.actualizado_en < datetime('now', ?3)`,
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

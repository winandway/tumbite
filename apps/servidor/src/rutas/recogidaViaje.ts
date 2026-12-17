import { Hono } from 'hono';
import {
  CAMBIOS_RECOGIDA_MAXIMOS,
  ESTADOS_MOVER_RECOGIDA,
  type PuntoViaje,
  RADIO_MOVER_RECOGIDA_M,
  type RecogidaCambiada,
  distanciaKm,
  esServicioDeEnvio,
  esquemaMoverRecogida,
} from '@tumbite/compartido';
import type { Env } from '../env';
import { nuevoId } from '../cripto';
import { notificar } from '../notificaciones';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { sectoresEnSegundoPlano } from '../sectorPunto';

/**
 * C-MOVER-RECOGIDA (9 dic 2026, orden de Gerencia tras un viaje en la UNEG de Ciudad Guayana) — todos
 * los países, Moto y Carro.
 *
 * Lo que pasaba: el pasajero pidió con el pin a unos 450 m de donde estaba y solo pudo corregirlo por
 * el chat («Uneg de la avenida Atlántico»). El conductor siguió el pin viejo, dio vueltas 18 minutos y,
 * al tocar «Llegué», el pasajero canceló. La app no dejaba mover la recogida después de pedir.
 *
 * Como «Edit pickup» de Uber (ficha docs/investigaciones-rea/2026-12-09-mover-recogida.md):
 * - El pasajero mueve el pin UNA vez, dentro de un círculo de RADIO_MOVER_RECOGIDA_M alrededor del
 *   punto con que pidió (el de la cotización, que nunca se mueve). Fuera del círculo: 409 con qué hacer.
 * - Solo con el viaje buscando conductor o con el conductor en camino. Con «Llegué» el pin queda fijo
 *   (409): si el pasajero se va a otro lado, cancela y paga la cancelación, como hoy.
 * - El precio no cambia (dentro del círculo el recorrido es casi el mismo).
 * - Se cambia el punto del VIAJE (`viajes.origen_*`): de ahí leen el mapa y la navegación del
 *   conductor, la hora de llegada, «Llegué» y «no se presentó». La cotización guarda el punto original.
 * - El conductor recibe un aviso al celular y una franja en la pantalla del viaje.
 * - Queda en `cambios_viaje` (tipo 'recogida', de dónde a dónde en `destino_json`).
 */
export const recogidaViaje = new Hono<{ Bindings: Env; Variables: Variables }>();

export const RECOGIDA_FUERA_DEL_CIRCULO =
  'Ese punto está demasiado lejos de donde pediste el viaje. Elige un punto dentro del círculo o cancela y pide otro viaje.';
export const RECOGIDA_FIJA =
  'Tu conductor ya llegó al punto de recogida: ya no se puede mover. Escríbele por el chat.';
export const RECOGIDA_YA_MOVIDA =
  'Ya moviste el punto de recogida de este viaje. Si necesitas otro cambio, escríbele a tu conductor por el chat.';
export const RECOGIDA_CAMBIO_ALGO =
  'El viaje cambió mientras movías el punto. Revísalo y vuelve a intentarlo.';
export const RECOGIDA_ENVIO =
  'Un envío no admite mover el punto de recogida. Si necesitas otro, cancela y pide otro envío.';
export const RECOGIDA_NO_ADMITE = 'Este viaje ya no admite mover el punto de recogida.';

type ViajeRecogida = {
  id: string;
  cliente_id: string;
  conductor_id: string | null;
  servicio_id: string;
  estado: string;
  origen_lat: number;
  origen_lng: number;
  origen_direccion: string | null;
  pedido_lat: number;
  pedido_lng: number;
  total: number;
  cambios: number;
};

async function viajeRecogida(db: D1Database, id: string) {
  return db
    .prepare(
      `SELECT o.id, o.cliente_id, o.conductor_id, o.servicio_id, v.estado,
              v.origen_lat, v.origen_lng, v.origen_direccion,
              q.origen_lat AS pedido_lat, q.origen_lng AS pedido_lng, q.total,
              (SELECT COUNT(*) FROM cambios_viaje c
                WHERE c.operacion_id = o.id AND c.tipo = 'recogida') AS cambios
         FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
         JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
        WHERE o.id = ?`,
    )
    .bind(id)
    .first<ViajeRecogida>();
}

/** ¿El pasajero todavía puede mover la recogida? (la app muestra o esconde el botón). */
export function puedeMoverRecogida(v: { estado: string; cambios: number }) {
  return (
    (ESTADOS_MOVER_RECOGIDA as readonly string[]).includes(v.estado) &&
    Number(v.cambios) < CAMBIOS_RECOGIDA_MAXIMOS
  );
}

/** Mueve la recogida. Devuelve false si era el mismo punto (no hay nada que avisar). */
async function moverRecogida(
  db: D1Database,
  v: ViajeRecogida,
  clienteId: string,
  nueva: PuntoViaje,
): Promise<boolean> {
  if (esServicioDeEnvio(v.servicio_id)) throw new ErrorDatos(RECOGIDA_ENVIO, 'recogida', 422);
  const actual = { lat: Number(v.origen_lat), lng: Number(v.origen_lng) };
  if (Math.abs(actual.lat - nueva.lat) < 1e-6 && Math.abs(actual.lng - nueva.lng) < 1e-6)
    return false;
  if (!(ESTADOS_MOVER_RECOGIDA as readonly string[]).includes(v.estado))
    throw new ErrorDatos(
      v.estado === 'conductor_llego' || v.estado === 'en_curso'
        ? RECOGIDA_FIJA
        : RECOGIDA_NO_ADMITE,
      'recogida',
      409,
    );
  if (Number(v.cambios) >= CAMBIOS_RECOGIDA_MAXIMOS)
    throw new ErrorDatos(RECOGIDA_YA_MOVIDA, 'recogida', 409);
  const pedido = { lat: Number(v.pedido_lat), lng: Number(v.pedido_lng) };
  if (distanciaKm(pedido, nueva) * 1000 > RADIO_MOVER_RECOGIDA_M)
    throw new ErrorDatos(RECOGIDA_FUERA_DEL_CIRCULO, 'recogida', 409);
  const cambioId = nuevoId();
  const bitacora = JSON.stringify({
    antes: { lat: actual.lat, lng: actual.lng, direccion: v.origen_direccion ?? '' },
    despues: { lat: nueva.lat, lng: nueva.lng, direccion: nueva.direccion },
  });
  const [ins] = await db.batch([
    // El cambio nace solo si nada se movió entre la lectura y aquí: el mismo punto, el viaje antes de
    // «Llegué» y sin otro cambio de recogida. Lo demás cuelga de esta fila.
    db
      .prepare(
        `INSERT INTO cambios_viaje (id, operacion_id, actor, actor_id, total_antes, total_despues,
            tipo, destino_json)
         SELECT ?1, ?2, 'cliente', ?3, ?4, ?4, 'recogida', ?5
          WHERE EXISTS (SELECT 1 FROM viajes w WHERE w.operacion_id = ?2
                          AND w.origen_lat = ?6 AND w.origen_lng = ?7
                          AND w.estado IN ('buscando', 'asignado'))
            AND (SELECT COUNT(*) FROM cambios_viaje WHERE operacion_id = ?2 AND tipo = 'recogida') < ?8`,
      )
      .bind(
        cambioId,
        v.id,
        clienteId,
        Number(v.total),
        bitacora,
        actual.lat,
        actual.lng,
        CAMBIOS_RECOGIDA_MAXIMOS,
      ),
    db
      .prepare(
        `UPDATE viajes SET origen_lat = ?, origen_lng = ?, origen_direccion = ?
          WHERE operacion_id = ? AND EXISTS (SELECT 1 FROM cambios_viaje WHERE id = ?)`,
      )
      .bind(nueva.lat, nueva.lng, nueva.direccion, v.id, cambioId),
  ]);
  if (!ins?.meta.changes) throw new ErrorDatos(RECOGIDA_CAMBIO_ALGO, 'recogida', 409);
  return true;
}

/** El último cambio de recogida de un viaje, para la franja del conductor (null si no hubo). */
export async function ultimoCambioRecogida(
  db: D1Database,
  operacionId: string,
): Promise<RecogidaCambiada | null> {
  const f = await db
    .prepare(
      `SELECT id, destino_json, creado_en FROM cambios_viaje
        WHERE operacion_id = ? AND tipo = 'recogida' ORDER BY rowid DESC LIMIT 1`,
    )
    .bind(operacionId)
    .first<{ id: string; destino_json: string | null; creado_en: string }>();
  if (!f) return null;
  let d: { antes?: { direccion?: string }; despues?: { direccion?: string } } = {};
  try {
    d = JSON.parse(String(f.destino_json ?? '{}')) as typeof d;
  } catch (e) {
    console.error('recogida: bitácora ilegible', operacionId, e);
  }
  return {
    id: String(f.id),
    antes: String(d.antes?.direccion ?? ''),
    despues: String(d.despues?.direccion ?? ''),
    en: String(f.creado_en),
  };
}

/** Lo que la app del pasajero necesita para «Mover el punto de recogida» (null: no aplica). */
export async function recogidaParaPasajero(db: D1Database, operacionId: string) {
  const v = await viajeRecogida(db, operacionId);
  if (!v || esServicioDeEnvio(v.servicio_id)) return null;
  return {
    movible: puedeMoverRecogida(v),
    centro: { lat: Number(v.pedido_lat), lng: Number(v.pedido_lng) },
    radioM: RADIO_MOVER_RECOGIDA_M,
  };
}

/** El pasajero mueve el punto de recogida (una vez, dentro del círculo, antes de «Llegué»). */
recogidaViaje.post('/viajes/:id/recogida', async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  const d = await leerCuerpo(c, esquemaMoverRecogida);
  const v = await viajeRecogida(db, c.req.param('id'));
  if (!v || v.cliente_id !== u.id) throw new ErrorDatos('Ese viaje no existe.', undefined, 404);
  const movida = await moverRecogida(db, v, u.id, d.recogida);
  // C-SECTOR-EN-OFERTA: la recogida nueva con su sector (Google solo si hace falta).
  if (movida) await sectoresEnSegundoPlano(c.env, db, v.id);
  if (movida && v.conductor_id)
    await notificar(c.env, db, { id: v.conductor_id, app: 'repartidor' }, (i) => ({
      titulo:
        i === 'en' ? 'Your rider moved the pickup point' : 'Tu pasajero movió el punto de recogida',
      cuerpo:
        i === 'en'
          ? `New pickup: ${d.recogida.direccion}. Your map and navigation already point there.`
          : `Recogida nueva: ${d.recogida.direccion}. Tu mapa y tu navegación ya apuntan ahí.`,
      datos: { tipo: 'viaje', viajeId: v.id },
    })).catch((e: unknown) => console.error('recogida: aviso al conductor', e));
  return c.json({ recogida: d.recogida, movida });
});

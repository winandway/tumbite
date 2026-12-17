import { Hono } from 'hono';
import { esServicioDeEnvio } from '@tumbite/compartido';
import {
  type DesgloseViaje,
  type DestinoCambiado,
  type PuntoViaje,
  esquemaCambiarDestino,
  referenciaConTasa,
} from '@tumbite/compartido';
import type { Env } from '../env';
import { nuevoId } from '../cripto';
import { exigirPuntoEnElPais } from '../destinoEnElPais';
import { reajustarReservaViaje, servicioFinancieroViaje } from '../finanzas/conductor';
import { enIdiomaDePeticion, idiomaDeLaPeticion } from '../mensajesEn';
import { notificar } from '../notificaciones';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import {
  CAMBIABLE,
  type ViajeParaCambiar,
  paradasDe,
  precioDelRecorrido,
  viajeParaCambiar,
} from './paradasViaje';
import { tasaDeOperacion } from './tasasReferencia';
import { sectoresEnSegundoPlano } from '../sectorPunto';

/**
 * C-CAMBIAR-DESTINO (2 dic 2026, orden de Richard por Gerencia) — todos los países, Moto y Carro.
 * El pasajero cambia el destino final con el viaje pedido, aceptado, con el conductor en camino o ya
 * en marcha, como «Change destination» de Uber y «Editar ruta» de DiDi
 * (docs/investigaciones-rea/2026-12-02-cambiar-destino.md). El mismo patrón de C-VIAJE-PARADAS:
 *
 * - `confirmar: false` devuelve el precio nuevo y no guarda nada.
 * - `confirmar: true` con `totalVisto` igual al que calcula el servidor lo aplica. El precio sale de
 *   la tarifa y el multiplicador COPIADOS en la cotización del viaje: la app nunca manda un precio.
 * - Todo va en un lote que solo corre si nada se movió entre el cálculo y el guardado (mismo precio,
 *   mismo destino, mismas paradas y el viaje sigue activo). Confirmar dos veces no repite el cambio.
 * - Las paradas que faltan se conservan y entran en el precio.
 * - Con tarjeta el precio no pasa de lo autorizado (igual que las paradas); bajar sí, y al terminar se
 *   captura el total nuevo. En efectivo, pago móvil, Yape o Plin, el conductor cobra el total nuevo.
 * - El conductor recibe un aviso y su pantalla del viaje (mapa y navegación) apunta al destino nuevo.
 * - Cada cambio queda en `cambios_viaje` (tipo 'destino', de dónde a dónde, precio antes y después).
 */
export const destinoViaje = new Hono<{ Bindings: Env; Variables: Variables }>();

/** Cambios de destino que el pasajero puede APLICAR en un viaje (cada uno pide una ruta). */
export const CAMBIOS_DESTINO_MAXIMOS = 5;

export const SIN_DESTINO_PRECIO_ZONA =
  'Este viaje tiene precio de la zona: no admite cambiar el destino. Si necesitas ir a otro lugar, pide otro viaje.';

const MOTIVO_TARJETA_DESTINO =
  'Con tarjeta, el precio no puede subir después de pedir el viaje. Elige un destino que no suba el precio o pide otro viaje.';

/** Dos puntos iguales (el mismo destino elegido otra vez). */
const mismoPunto = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
  Math.abs(a.lat - b.lat) < 1e-6 && Math.abs(a.lng - b.lng) < 1e-6;

export type CambioDestino = {
  totalActual: number;
  totalNuevo: number;
  diferencia: number;
  moneda: string;
  desglose: DesgloseViaje;
  distanciaM: number;
  duracionS: number;
  /** false: no se puede aplicar (con su motivo en palabras). */
  permitido: boolean;
  motivo: string | null;
  aplicado: boolean;
};

export async function cambiarDestino(
  env: Env,
  db: D1Database,
  v: ViajeParaCambiar,
  actor: { tipo: 'cliente'; id: string },
  nuevo: PuntoViaje,
  opciones: { confirmar: boolean; totalVisto?: number },
): Promise<CambioDestino> {
  if (!CAMBIABLE.has(v.estado))
    throw new ErrorDatos('Este viaje ya no admite cambiar el destino.', undefined, 409);
  if (esServicioDeEnvio(v.servicio_id))
    throw new ErrorDatos(
      'Un envío no admite cambiar la dirección de entrega. Si necesitas otra, cancela y pide otro envío.',
      'destino',
      422,
    );
  // C-PRECIO-ZONA: el precio de la zona es de ESE trayecto (decisión del 24 nov 2026).
  if (v.precio_zona != null) throw new ErrorDatos(SIN_DESTINO_PRECIO_ZONA, 'destino', 409);
  if (opciones.confirmar && opciones.totalVisto == null)
    throw new ErrorDatos('Mira el precio nuevo antes de confirmar.', 'totalVisto', 422);
  const actual = { lat: Number(v.destino_lat), lng: Number(v.destino_lng) };
  const totalActual = Number(v.total);
  // El mismo destino otra vez (doble toque, respuesta perdida): no hay nada que cambiar.
  if (mismoPunto(actual, nuevo)) {
    const hecho = await db
      .prepare(
        "SELECT total_despues FROM cambios_viaje WHERE operacion_id = ? AND tipo = 'destino' ORDER BY rowid DESC LIMIT 1",
      )
      .bind(v.id)
      .first<{ total_despues: number }>();
    if (opciones.confirmar && hecho && Number(hecho.total_despues) !== totalActual)
      throw new ErrorDatos(
        'El precio del viaje cambió. Revísalo y confirma otra vez.',
        'totalVisto',
        409,
      );
    return {
      totalActual,
      totalNuevo: totalActual,
      diferencia: 0,
      moneda: v.moneda,
      desglose: { total: totalActual } as DesgloseViaje,
      distanciaM: 0,
      duracionS: 0,
      permitido: true,
      motivo: null,
      aplicado: opciones.confirmar,
    };
  }
  // La cobertura: el mismo país del viaje (C-DESTINO-EN-EL-PAIS), como al cotizar.
  await exigirPuntoEnElPais(env, db, { id: v.zona_id, pais: v.pais }, nuevo, 'destino');
  // Las paradas que siguen en pie (hechas, en curso y por hacer) se conservan y entran en el precio.
  const paradas = await paradasDe(db, v.id);
  const todas = paradas.map((p) => ({ lat: p.lat, lng: p.lng, direccion: p.direccion }));
  const origen = { lat: Number(v.origen_lat), lng: Number(v.origen_lng) };
  const { ruta, desglose, tarifaNueva } = await precioDelRecorrido(
    env,
    db,
    v,
    origen,
    nuevo,
    todas,
    'El destino está demasiado lejos para este servicio.',
    'destino',
  );
  const topeTarjeta = v.autorizado == null ? totalActual : Number(v.autorizado);
  const motivo =
    v.metodo_pago === 'tarjeta' && desglose.total > topeTarjeta ? MOTIVO_TARJETA_DESTINO : null;
  const resultado: CambioDestino = {
    totalActual,
    totalNuevo: desglose.total,
    diferencia: desglose.total - totalActual,
    moneda: v.moneda,
    desglose,
    distanciaM: ruta.distanciaM,
    duracionS: ruta.duracionS,
    permitido: motivo == null,
    motivo,
    aplicado: false,
  };
  if (!opciones.confirmar) return resultado;
  if (motivo) throw new ErrorDatos(motivo, 'destino', 409);
  const hechos = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM cambios_viaje WHERE operacion_id = ? AND tipo = 'destino' AND actor = 'cliente'",
    )
    .bind(v.id)
    .first<{ n: number }>();
  if (Number(hechos?.n ?? 0) >= CAMBIOS_DESTINO_MAXIMOS)
    throw new ErrorDatos(
      'Ya cambiaste el destino de este viaje muchas veces. Si necesitas otro cambio, díselo a tu conductor.',
      'destino',
      409,
    );
  if (opciones.totalVisto !== desglose.total)
    throw new ErrorDatos(
      'El precio con ese destino cambió. Revísalo y confirma otra vez.',
      'totalVisto',
      409,
    );
  const cambioId = nuevoId();
  const hecho = 'EXISTS (SELECT 1 FROM cambios_viaje WHERE id = ?)';
  const bitacora = JSON.stringify({
    antes: { lat: actual.lat, lng: actual.lng, direccion: v.destino_direccion },
    despues: { lat: nuevo.lat, lng: nuevo.lng, direccion: nuevo.direccion },
  });
  const ultimoOrden = Math.max(0, ...paradas.map((p) => p.orden));
  await db.batch([
    // El cambio nace solo si nada se movió entre el cálculo y aquí: mismo precio, mismo destino,
    // mismas paradas y el viaje sigue activo. Todo lo demás cuelga de esta fila.
    db
      .prepare(
        `INSERT INTO cambios_viaje (id, operacion_id, actor, actor_id, total_antes, total_despues,
            paradas_json, tipo, destino_json)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, 'destino', ?8
          WHERE EXISTS (SELECT 1 FROM cotizaciones_viaje q JOIN viajes w ON w.cotizacion_id = q.id
                         WHERE q.id = ?9 AND q.total = ?5 AND w.operacion_id = ?2
                           AND w.destino_lat = ?10 AND w.destino_lng = ?11
                           AND w.estado IN ('buscando', 'asignado', 'conductor_llego', 'en_curso'))
            AND (SELECT COUNT(*) FROM paradas_viaje WHERE operacion_id = ?2 AND estado != 'quitada') = ?12
            AND (SELECT COALESCE(MAX(orden), 0) FROM paradas_viaje WHERE operacion_id = ?2) = ?13`,
      )
      .bind(
        cambioId,
        v.id,
        actor.tipo,
        actor.id,
        totalActual,
        desglose.total,
        JSON.stringify(todas),
        bitacora,
        v.cot_id,
        actual.lat,
        actual.lng,
        paradas.length,
        // Las quitadas también cuentan para el último número (nunca se reutiliza).
        await ultimoNumeroParada(db, v.id, ultimoOrden),
      ),
    db
      .prepare(
        `UPDATE viajes SET destino_lat = ?, destino_lng = ?, destino_direccion = ?
          WHERE operacion_id = ? AND ${hecho}`,
      )
      .bind(nuevo.lat, nuevo.lng, nuevo.direccion, v.id, cambioId),
    db
      .prepare(
        `UPDATE cotizaciones_viaje SET destino_lat = ?, destino_lng = ?, destino_direccion = ?,
            distancia_m = ?, duracion_s = ?, desglose_json = ?, total = ?, fuente_distancia = ?
          WHERE id = ? AND ${hecho}`,
      )
      .bind(
        nuevo.lat,
        nuevo.lng,
        nuevo.direccion,
        ruta.distanciaM,
        ruta.duracionS,
        JSON.stringify(desglose),
        desglose.total,
        ruta.fuente,
        v.cot_id,
        cambioId,
      ),
    // C-HORA-LLEGADA: la hora de llegada guardada era al destino viejo; se vuelve a calcular.
    db
      .prepare(`DELETE FROM llegadas_estimadas WHERE clave = ? AND ${hecho}`)
      .bind(`viaje:${v.id}`, cambioId),
  ]);
  const quedo = await db.prepare('SELECT 1 FROM cambios_viaje WHERE id = ?').bind(cambioId).first();
  if (!quedo)
    throw new ErrorDatos(
      'El viaje cambió mientras lo calculábamos. Vuelve a intentarlo.',
      undefined,
      409,
    );
  // La comisión apartada del conductor se pone al día con el precio nuevo (nunca frena el cambio).
  if (v.conductor_id && desglose.total !== totalActual) {
    const movido = await reajustarReservaViaje(db, {
      servicio: servicioFinancieroViaje(v.servicio_id),
      pais: v.pais,
      ciudad: v.zona_id,
      moneda: v.moneda,
      operacionId: v.id,
      conductorId: v.conductor_id,
      // C-QUIEN-PAGA-VIAJES: la comisión, sobre el precio del viaje (sin la tarifa de servicio).
      valor: desglose.total - tarifaNueva,
      cambioId,
    }).catch((e: unknown) => {
      console.error('destino: reajuste de la comisión apartada', v.id, e);
      return null;
    });
    if (movido === 0 && desglose.total > totalActual)
      console.warn('destino: la comisión apartada no subió con el precio', v.id);
  }
  return { ...resultado, aplicado: true };
}

/** El número más alto de parada del viaje, contando las quitadas (el lote lo compara). */
async function ultimoNumeroParada(db: D1Database, id: string, minimo: number) {
  const f = await db
    .prepare('SELECT COALESCE(MAX(orden), 0) AS n FROM paradas_viaje WHERE operacion_id = ?')
    .bind(id)
    .first<{ n: number }>();
  return Math.max(minimo, Number(f?.n ?? 0));
}

/** El último cambio de destino de un viaje, para la franja del conductor (null si no hubo). */
export async function ultimoCambioDestino(
  db: D1Database,
  operacionId: string,
): Promise<DestinoCambiado | null> {
  const f = await db
    .prepare(
      `SELECT id, total_antes, total_despues, destino_json, creado_en FROM cambios_viaje
        WHERE operacion_id = ? AND tipo = 'destino' ORDER BY rowid DESC LIMIT 1`,
    )
    .bind(operacionId)
    .first<{
      id: string;
      total_antes: number;
      total_despues: number;
      destino_json: string | null;
      creado_en: string;
    }>();
  if (!f) return null;
  let d: { antes?: { direccion?: string }; despues?: { direccion?: string } } = {};
  try {
    d = JSON.parse(String(f.destino_json ?? '{}')) as typeof d;
  } catch (e) {
    console.error('destino: bitácora ilegible', operacionId, e);
  }
  return {
    id: String(f.id),
    antes: String(d.antes?.direccion ?? ''),
    despues: String(d.despues?.direccion ?? ''),
    totalAntes: Number(f.total_antes),
    totalDespues: Number(f.total_despues),
    en: String(f.creado_en),
  };
}

/** El pasajero ve cuánto costaría (confirmar = false) o aplica el destino nuevo. */
destinoViaje.post('/viajes/:id/destino', async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  const d = await leerCuerpo(c, esquemaCambiarDestino);
  const v = await viajeParaCambiar(db, c.req.param('id'));
  if (!v || v.cliente_id !== u.id) throw new ErrorDatos('Ese viaje no existe.', undefined, 404);
  const yaEra = mismoPunto(
    { lat: Number(v.destino_lat), lng: Number(v.destino_lng) },
    { lat: d.destino.lat, lng: d.destino.lng },
  );
  const cambio = await cambiarDestino(c.env, db, v, { tipo: 'cliente', id: u.id }, d.destino, {
    confirmar: d.confirmar,
    ...(d.totalVisto != null ? { totalVisto: d.totalVisto } : {}),
  });
  // C-SECTOR-EN-OFERTA: el destino nuevo con su sector (Google solo si hace falta).
  if (cambio.aplicado && !yaEra) await sectoresEnSegundoPlano(c.env, db, v.id);
  // El aviso sale una vez: no cuando se confirma otra vez el mismo destino.
  if (cambio.aplicado && !yaEra && v.conductor_id)
    await notificar(c.env, db, { id: v.conductor_id, app: 'repartidor' }, (i) => ({
      titulo: i === 'en' ? 'The rider changed the destination' : 'El pasajero cambió el destino',
      cuerpo:
        i === 'en'
          ? `New destination: ${d.destino.direccion}. Open the ride to see the route and the new price.`
          : `Destino nuevo: ${d.destino.direccion}. Abre el viaje para ver la ruta y el precio nuevo.`,
      datos: { tipo: 'viaje', viajeId: v.id },
    })).catch((e: unknown) => console.error('destino: aviso al conductor', e));
  const idioma = idiomaDeLaPeticion((n) => c.req.header(n));
  return c.json({
    cambio: {
      ...cambio,
      motivo: cambio.motivo == null ? null : enIdiomaDePeticion(cambio.motivo, idioma),
    },
    destino: cambio.aplicado ? d.destino : null,
    // C-BS-EN-MANO: el precio nuevo en bolívares con la tasa FIJADA del viaje.
    referencia: referenciaConTasa(
      cambio.totalNuevo,
      await tasaDeOperacion(db, v.pais, v.moneda, { tasa: v.ref_tasa, fecha: v.ref_fecha }),
    ),
  });
});

import type { PuntosEsperaDelViaje } from '@tumbite/compartido';
import { aplicarEspecial } from '../tarifasEspeciales';
import { Hono } from 'hono';
import { esServicioDeEnvio } from '@tumbite/compartido';
import { CODIGO_VIAJE_NO_ES_TUYO } from '../unViajeUnConductor';
import {
  kmMaximoDe,
  type DesgloseViaje,
  type ParadaViaje,
  type PuntoViaje,
  RADIO_LLEGADA_M,
  type ServicioViaje,
  cargoEsperaParadas,
  conRecargoDelViaje,
  cotizarViaje,
  esquemaCambiarParadas,
  esquemaTarifaViaje,
  llego,
  paradaDelPaso,
  perfilPasajeros,
  referenciaConTasa,
  esQuienPaga,
} from '@tumbite/compartido';
import type { Env } from '../env';
import { nuevoId } from '../cripto';
import { alerta } from '../regalosDivoox';
import { leerPasoSinSenal } from '../viajeSinSenal';
import { reajustarReservaViaje, servicioFinancieroViaje } from '../finanzas/conductor';
import { SQL_QUIEN_PAGA, SQL_TARIFA_SERVICIO, tarifaServicioViaje } from '../finanzas/quienPaga';
import { notificar } from '../notificaciones';
import { rutaParaCotizar } from '../rutaPorCalles';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { tasaDeOperacion } from './tasasReferencia';
import { exigirParadasValidas } from './viajesPasajero';

/**
 * C-VIAJE-PARADAS (14 nov 2026, todos los países): paradas intermedias de un viaje, como «Agregar
 * parada» de Uber y «Editar ruta» de DiDi (docs/investigaciones-rea/2026-11-14-carro-paradas-
 * categorias-dinamica.md).
 *
 * - Al pedir: las paradas van en la cotización (precio fijo de todo el recorrido) y nacen con el viaje.
 * - Con el viaje pedido: el pasajero puede agregar, cambiar o quitar las paradas que FALTAN. El
 *   servidor recalcula el precio con la MISMA tarifa y el MISMO multiplicador de su cotización (nunca
 *   acepta un precio de la app), se lo muestra y solo lo aplica cuando la persona lo confirma.
 * - El conductor marca «Llegué a la parada» (tiene que estar ahí) y «Seguir». La espera de más en cada
 *   parada se cobra por minuto, como la de la recogida. No puede terminar con paradas pendientes; si
 *   el pasajero ya no va a parar, toca «Saltar parada» (el precio solo puede bajar).
 * - Con tarjeta el precio no puede subir después de pedir: la autorización es por el precio exacto.
 */
export const paradasViaje = new Hono<{ Bindings: Env; Variables: Variables }>();

/**
 * Cambios de paradas que el pasajero puede APLICAR en un viaje. Acota las consultas de ruta (cada
 * cambio pide una) y los números de parada (cada cambio usa números nuevos; las quitadas se quedan
 * como historia). Mirar el precio sin aplicar va por el límite de intentos de la ruta (app.ts).
 */
export const CAMBIOS_PARADAS_MAXIMOS = 10;

/** Estados del viaje en que el pasajero puede cambiar sus paradas. */
export const CAMBIABLE = new Set(['buscando', 'asignado', 'conductor_llego', 'en_curso']);
const MINUTOS_UBICACION_PARADA = 2;

type FilaParada = {
  orden: number;
  lat: number;
  lng: number;
  direccion: string;
  estado: ParadaViaje['estado'];
  espera_s: number | null;
  llego_en: string | null;
};

/** Las paradas de un viaje que siguen en pie (las quitadas no), en orden, con su espera. */
export async function paradasDe(db: D1Database, operacionId: string) {
  const { results } = await db
    .prepare(
      `SELECT orden, lat, lng, direccion, estado, llego_en,
              CASE WHEN llego_en IS NULL THEN NULL ELSE
                CAST((julianday(COALESCE(salio_en, datetime('now'))) - julianday(llego_en)) * 86400 AS INTEGER) END AS espera_s
         FROM paradas_viaje WHERE operacion_id = ? AND estado != 'quitada' ORDER BY orden`,
    )
    .bind(operacionId)
    .all<FilaParada>();
  return results.map((p) => ({
    orden: Number(p.orden),
    lat: Number(p.lat),
    lng: Number(p.lng),
    direccion: String(p.direccion),
    estado: p.estado,
    esperaS: p.espera_s == null ? null : Number(p.espera_s),
    llegoEn: p.llego_en,
  }));
}

/** Lo que se cobra por la espera de más en las paradas de un viaje (0 sin paradas). */
export async function cargoParadasDe(
  db: D1Database,
  operacionId: string,
  tarifa: Parameters<typeof cargoEsperaParadas>[0],
): Promise<number> {
  const paradas = await paradasDe(db, operacionId);
  return cargoEsperaParadas(
    tarifa,
    paradas.flatMap((p) => (p.esperaS == null ? [] : [p.esperaS])),
  );
}

/** ¿Le queda alguna parada por hacer (o está detenido en una)? Con eso el viaje no se termina. */
export async function paradaSinCerrar(db: D1Database, operacionId: string): Promise<boolean> {
  const f = await db
    .prepare(
      "SELECT 1 AS hay FROM paradas_viaje WHERE operacion_id = ? AND estado IN ('pendiente', 'en_parada') LIMIT 1",
    )
    .bind(operacionId)
    .first<{ hay: number }>();
  return Boolean(f);
}

export type ViajeParaCambiar = {
  id: string;
  cliente_id: string;
  conductor_id: string | null;
  servicio_id: string;
  zona_id: string;
  pais: string;
  estado: string;
  metodo_pago: string;
  origen_lat: number;
  origen_lng: number;
  destino_lat: number;
  destino_lng: number;
  /** C-CAMBIAR-DESTINO: la dirección del destino (para la bitácora del cambio). */
  destino_direccion: string;
  cot_id: string;
  total: number;
  moneda: string;
  tarifa_json: string;
  multiplicador_pb: number;
  ref_tasa: number | null;
  ref_fecha: string | null;
  autorizado: number | null;
  /** C-QUIEN-PAGA-VIAJES: la tarifa de servicio del pasajero y quién paga, guardados al nacer. */
  tarifa_servicio: number;
  quien_paga: string;
  /** C-PRECIO-ZONA: el viaje nació con el precio fijo de la zona (no NULL = sí). */
  precio_zona: number | null;
  /** C-RECARGO-NOCHE: el recargo de noche con que nació el viaje (NULL = de día). */
  especial_json: string | null;
  recargo_noche_pb: number | null;
  /** C-ESPERA-PUNTOS: lo que pagaron los puntos al pedir (JSON del desglose, o NULL). */
  puntos_espera?: string | null;
};

export async function viajeParaCambiar(db: D1Database, id: string) {
  return db
    .prepare(
      `SELECT o.id, o.cliente_id, o.conductor_id, o.servicio_id, o.zona_id, z.pais, v.estado, v.metodo_pago,
              v.origen_lat, v.origen_lng, v.destino_lat, v.destino_lng, v.destino_direccion,
              q.id AS cot_id, q.total, q.moneda, q.tarifa_json, q.multiplicador_pb, v.ref_tasa, v.ref_fecha,
              ${SQL_TARIFA_SERVICIO} AS tarifa_servicio, ${SQL_QUIEN_PAGA} AS quien_paga,
              json_extract(q.desglose_json, '$.precioZona') AS precio_zona,
              json_extract(q.desglose_json, '$.recargoNochePb') AS recargo_noche_pb,
              json_extract(q.desglose_json, '$.puntosEspera') AS puntos_espera,
              json_extract(q.desglose_json, '$.especial') AS especial_json,
              (SELECT k.autorizado FROM cobros_viaje k WHERE k.operacion_id = o.id) AS autorizado
         FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
         JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
         JOIN zonas z ON z.id = o.zona_id
        WHERE o.id = ?`,
    )
    .bind(id)
    .first<ViajeParaCambiar>();
}

export type CambioParadas = {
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

export const SIN_CAMBIOS_PRECIO_ZONA =
  'Este viaje tiene precio de la zona: no admite cambios de paradas. Si necesitas otra cosa, pide otro viaje.';

const MOTIVO_TARJETA =
  'Con tarjeta, el precio no puede subir después de pedir el viaje. Agrega tus paradas antes de pedirlo.';

/**
 * El precio nuevo de un viaje ya pedido con otro recorrido (otras paradas u otro destino). Sale de la
 * tarifa y el multiplicador COPIADOS en su cotización, con la noche con que nació y la tarifa de
 * servicio de quien paga en ESE viaje. Lo usan C-VIAJE-PARADAS y C-CAMBIAR-DESTINO.
 */
/** C-ESPERA-PUNTOS: los puntos que pagaron el servicio al pedir (o null). */
function puntosAlPedir(json: string | null | undefined): PuntosEsperaDelViaje | null {
  try {
    const p = JSON.parse(json ?? 'null') as PuntosEsperaDelViaje | null;
    return p && p.puntos > 0 ? p : null;
  } catch {
    return null;
  }
}

export async function precioDelRecorrido(
  env: Env,
  db: D1Database,
  v: ViajeParaCambiar,
  origen: { lat: number; lng: number },
  destino: { lat: number; lng: number },
  todas: readonly PuntoViaje[],
  demasiadoLargo: string,
  campo: 'paradas' | 'destino',
) {
  let tarifa;
  try {
    tarifa = esquemaTarifaViaje.parse(JSON.parse(v.tarifa_json));
  } catch (e) {
    console.error('viaje: copia de tarifa dañada en la cotización', v.id, e);
    throw new ErrorDatos(
      'No pudimos recalcular este viaje. Escríbenos desde Ayuda.',
      undefined,
      409,
    );
  }
  const ruta = await rutaParaCotizar(env, db, v.cliente_id, tarifa, origen, destino, todas);
  if (ruta.distanciaM > kmMaximoDe(v.servicio_id as ServicioViaje, tarifa) * 1000)
    throw new ErrorDatos(demasiadoLargo, campo, 422);
  // C-RECARGO-NOCHE: el precio nuevo lleva la noche con que nació el viaje (la de su cotización o su
  // reserva), no la de la hora en que se cambian las paradas.
  const calculado = cotizarViaje(tarifa, ruta, Number(v.multiplicador_pb));
  const sinTarifa = v.especial_json
    ? aplicarEspecial(calculado, JSON.parse(v.especial_json))
    : conRecargoDelViaje(calculado, Number(v.recargo_noche_pb ?? 0), tarifa);
  // C-QUIEN-PAGA-VIAJES: con el precio nuevo, la tarifa de servicio se recalcula con quién paga en
  // ESTE viaje (el valor con que nació, aunque el panel haya cambiado después).
  const quienPaga = esQuienPaga(v.quien_paga) ? v.quien_paga : 'conductor';
  const tarifaNueva =
    quienPaga === 'conductor'
      ? 0
      : (
          await tarifaServicioViaje(db, {
            servicioId: v.servicio_id,
            pais: v.pais,
            ciudad: v.zona_id,
            moneda: v.moneda,
            precio: sinTarifa.total,
            quienPaga,
          })
        ).tarifaServicio;
  // C-ESPERA-PUNTOS: los puntos que se apartaron al pedir siguen pagando el servicio del precio nuevo
  // (nunca más que ese servicio). Los puntos apartados no cambian.
  const puntos = puntosAlPedir(v.puntos_espera);
  const rebaja = puntos ? Math.min(puntos.monto, tarifaNueva) : 0;
  const desglose: DesgloseViaje =
    quienPaga === 'conductor'
      ? sinTarifa
      : {
          ...sinTarifa,
          precioViaje: sinTarifa.total,
          tarifaServicio: tarifaNueva - rebaja,
          quienPaga,
          total: sinTarifa.total + tarifaNueva - rebaja,
          ...(puntos ? { puntosEspera: { ...puntos, monto: rebaja, servicio: tarifaNueva } } : {}),
        };
  return { ruta, desglose, tarifaNueva: tarifaNueva - rebaja };
}

/**
 * Calcula (y, si se confirma, aplica) el cambio de las paradas que faltan. El precio sale de la
 * tarifa y el multiplicador copiados en la cotización del viaje.
 */
export async function cambiarParadas(
  env: Env,
  db: D1Database,
  v: ViajeParaCambiar,
  actor: { tipo: 'cliente' | 'conductor' | 'soporte'; id: string },
  nuevas: readonly PuntoViaje[],
  opciones: { confirmar: boolean; totalVisto?: number; soloSiNoSube?: boolean },
): Promise<CambioParadas> {
  if (!CAMBIABLE.has(v.estado))
    throw new ErrorDatos('Este viaje ya no admite cambios de paradas.', undefined, 409);
  if (esServicioDeEnvio(v.servicio_id))
    throw new ErrorDatos('Un envío va de un punto a otro, sin paradas.', 'paradas', 422);
  // C-PRECIO-ZONA: el precio de la zona es de ESE trayecto (y la ida y vuelta, de esa vuelta). No se
  // recalcula a mitad de viaje: ni el pasajero agrega o quita paradas ni el conductor salta la vuelta.
  if (v.precio_zona != null) throw new ErrorDatos(SIN_CAMBIOS_PRECIO_ZONA, 'paradas', 409);
  const actuales = await paradasDe(db, v.id);
  const fijas = actuales.filter((p) => p.estado === 'visitada' || p.estado === 'en_parada');
  const maximo = perfilPasajeros(v.pais).carro.paradasMaximas;
  if (fijas.length + nuevas.length > maximo)
    throw new ErrorDatos(
      maximo === 1
        ? 'Un viaje puede llevar una parada como máximo.'
        : `Un viaje puede llevar hasta ${maximo} paradas.`,
      'paradas',
      422,
    );
  await exigirParadasValidas(env, db, v.servicio_id, { id: v.zona_id, pais: v.pais }, nuevas);
  const origen = { lat: Number(v.origen_lat), lng: Number(v.origen_lng) };
  const destino = { lat: Number(v.destino_lat), lng: Number(v.destino_lng) };
  const todas: PuntoViaje[] = [
    ...fijas.map((p) => ({ lat: p.lat, lng: p.lng, direccion: p.direccion })),
    ...nuevas,
  ];
  const { ruta, desglose, tarifaNueva } = await precioDelRecorrido(
    env,
    db,
    v,
    origen,
    destino,
    todas,
    'Con esas paradas el viaje queda demasiado largo.',
    'paradas',
  );
  const totalActual = Number(v.total);
  const sube = desglose.total > totalActual;
  const conTarjeta = v.metodo_pago === 'tarjeta';
  const topeTarjeta = v.autorizado == null ? totalActual : Number(v.autorizado);
  const motivo =
    conTarjeta && desglose.total > topeTarjeta && !opciones.soloSiNoSube ? MOTIVO_TARJETA : null;
  const resultado: CambioParadas = {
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
  if (motivo) throw new ErrorDatos(motivo, 'paradas', 409);
  if (actor.tipo === 'cliente') {
    const hechos = await db
      .prepare(
        "SELECT COUNT(*) AS n FROM cambios_viaje WHERE operacion_id = ? AND actor = 'cliente' AND tipo = 'paradas'",
      )
      .bind(v.id)
      .first<{ n: number }>();
    if (Number(hechos?.n ?? 0) >= CAMBIOS_PARADAS_MAXIMOS)
      throw new ErrorDatos(
        'Ya cambiaste las paradas de este viaje muchas veces. Si necesitas otro cambio, díselo a tu conductor.',
        'paradas',
        409,
      );
  }
  if (opciones.totalVisto != null && opciones.totalVisto !== desglose.total)
    throw new ErrorDatos(
      'El precio con esas paradas cambió. Revísalo y confirma otra vez.',
      'totalVisto',
      409,
    );
  // «Saltar parada» del conductor: el precio solo puede bajar. Si por las calles subiera, se quita la
  // parada y el precio se queda como estaba.
  const mantenerPrecio = Boolean(opciones.soloSiNoSube) && sube;
  const cambioId = nuevoId();
  const ultimoOrden = await db
    .prepare('SELECT COALESCE(MAX(orden), 0) AS n FROM paradas_viaje WHERE operacion_id = ?')
    .bind(v.id)
    .first<{ n: number }>();
  const desde = Number(ultimoOrden?.n ?? 0);
  const hecho = 'EXISTS (SELECT 1 FROM cambios_viaje WHERE id = ?)';
  const totalFinal = mantenerPrecio ? totalActual : desglose.total;
  await db.batch([
    // El cambio nace solo si nada se movió entre el cálculo y aquí: mismo precio, mismas paradas
    // hechas, misma última parada y el viaje sigue activo. Todo lo demás cuelga de esta fila.
    db
      .prepare(
        `INSERT INTO cambios_viaje (id, operacion_id, actor, actor_id, total_antes, total_despues, paradas_json)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7
          WHERE EXISTS (SELECT 1 FROM cotizaciones_viaje q JOIN viajes w ON w.cotizacion_id = q.id
                         WHERE q.id = ?8 AND q.total = ?5 AND w.operacion_id = ?2
                           AND w.estado IN ('buscando', 'asignado', 'conductor_llego', 'en_curso'))
            AND (SELECT COUNT(*) FROM paradas_viaje WHERE operacion_id = ?2
                  AND estado IN ('visitada', 'en_parada')) = ?9
            AND (SELECT COALESCE(MAX(orden), 0) FROM paradas_viaje WHERE operacion_id = ?2) = ?10`,
      )
      .bind(
        cambioId,
        v.id,
        actor.tipo,
        actor.id,
        totalActual,
        totalFinal,
        JSON.stringify(todas),
        v.cot_id,
        fijas.length,
        desde,
      ),
    db
      .prepare(
        `UPDATE paradas_viaje SET estado = 'quitada' WHERE operacion_id = ? AND estado = 'pendiente' AND ${hecho}`,
      )
      .bind(v.id, cambioId),
    ...nuevas.map((p, i) =>
      db
        .prepare(
          `INSERT INTO paradas_viaje (operacion_id, orden, lat, lng, direccion)
           SELECT ?, ?, ?, ?, ? WHERE ${hecho}`,
        )
        .bind(v.id, desde + 1 + i, p.lat, p.lng, p.direccion, cambioId),
    ),
    mantenerPrecio
      ? db
          .prepare(`UPDATE cotizaciones_viaje SET paradas_json = ? WHERE id = ? AND ${hecho}`)
          .bind(JSON.stringify(todas), v.cot_id, cambioId)
      : db
          .prepare(
            `UPDATE cotizaciones_viaje SET distancia_m = ?, duracion_s = ?, desglose_json = ?, total = ?,
               paradas_json = ?, fuente_distancia = ? WHERE id = ? AND ${hecho}`,
          )
          .bind(
            ruta.distanciaM,
            ruta.duracionS,
            JSON.stringify(desglose),
            desglose.total,
            JSON.stringify(todas),
            ruta.fuente,
            v.cot_id,
            cambioId,
          ),
  ]);
  const quedo = await db.prepare('SELECT 1 FROM cambios_viaje WHERE id = ?').bind(cambioId).first();
  if (!quedo)
    throw new ErrorDatos(
      'El viaje cambió mientras lo calculábamos. Vuelve a intentarlo.',
      undefined,
      409,
    );
  // La comisión apartada del conductor se pone al día con el precio nuevo (nunca frena el cambio).
  if (v.conductor_id && totalFinal !== totalActual) {
    const movido = await reajustarReservaViaje(db, {
      servicio: servicioFinancieroViaje(v.servicio_id),
      pais: v.pais,
      ciudad: v.zona_id,
      moneda: v.moneda,
      operacionId: v.id,
      conductorId: v.conductor_id,
      // C-QUIEN-PAGA-VIAJES: la comisión, sobre el precio del viaje (sin la tarifa de servicio).
      valor: totalFinal - (mantenerPrecio ? Number(v.tarifa_servicio ?? 0) : tarifaNueva),
      cambioId,
    }).catch((e: unknown) => {
      console.error('paradas: reajuste de la comisión apartada', v.id, e);
      return null;
    });
    // El precio subió y no se pudo apartar la diferencia (no alcanzó el saldo): queda dicho.
    if (movido === 0 && totalFinal > totalActual)
      console.warn('paradas: la comisión apartada no subió con el precio', v.id);
  }
  return {
    ...resultado,
    totalNuevo: totalFinal,
    diferencia: totalFinal - totalActual,
    aplicado: true,
  };
}

async function avisarCambio(
  env: Env,
  db: D1Database,
  para: string,
  viajeId: string,
  app: 'cliente' | 'repartidor',
) {
  // C-CUENTA-UNICA-AVISOS: a la app del papel que tiene en este viaje.
  await notificar(env, db, { id: para, app }, (i) => ({
    titulo: i === 'en' ? 'The trip stops changed' : 'Cambiaron las paradas del viaje',
    cuerpo:
      i === 'en' ? 'Open the trip to see the new route.' : 'Abre el viaje para ver la ruta nueva.',
    datos: { tipo: 'viaje', viajeId },
  })).catch((e: unknown) => console.error('paradas: aviso del cambio', e));
}

// ---------------------------------------------------------------- pasajero

/** El pasajero ve cuánto costaría (confirmar = false) o aplica el cambio de sus paradas. */
paradasViaje.post('/viajes/:id/paradas', async (c) => {
  const u = exigir(c, 'cliente');
  const db = base(c);
  const d = await leerCuerpo(c, esquemaCambiarParadas);
  const v = await viajeParaCambiar(db, c.req.param('id'));
  if (!v || v.cliente_id !== u.id) throw new ErrorDatos('Ese viaje no existe.', undefined, 404);
  const cambio = await cambiarParadas(c.env, db, v, { tipo: 'cliente', id: u.id }, d.paradas, {
    confirmar: d.confirmar,
    ...(d.totalVisto != null ? { totalVisto: d.totalVisto } : {}),
  });
  if (cambio.aplicado && v.conductor_id)
    await avisarCambio(c.env, db, v.conductor_id, v.id, 'repartidor');
  return c.json({
    cambio,
    paradas: await paradasDe(db, v.id),
    // C-BS-EN-MANO: el precio nuevo en bolívares con la tasa FIJADA del viaje.
    referencia: referenciaConTasa(
      cambio.totalNuevo,
      await tasaDeOperacion(db, v.pais, v.moneda, { tasa: v.ref_tasa, fecha: v.ref_fecha }),
    ),
  });
});

// ---------------------------------------------------------------- conductor

async function viajeDelConductor(db: D1Database, id: string, conductorId: string) {
  const v = await viajeParaCambiar(db, id);
  if (!v || v.conductor_id !== conductorId)
    // C-UN-VIAJE-UN-CONDUCTOR: quien ya no es el dueño recibe el código de la pantalla roja.
    throw new ErrorDatos(
      'Esta carrera ya no es tuya. No vayas a la recogida.',
      undefined,
      409,
      CODIGO_VIAJE_NO_ES_TUYO,
    );
  return v;
}

function ordenDe(texto: string): number {
  const n = Number(texto);
  if (!Number.isInteger(n) || n < 1 || n > 99)
    throw new ErrorDatos('Esa parada no existe.', undefined, 404);
  return n;
}

/**
 * «Llegué a la parada», «Seguir» y «Saltar parada». Cada paso es repetible: si ya se hizo, responde
 * igual (doble toque, respuesta perdida).
 *
 * C-PASO-GUARDADO-ANTES (23 dic 2026): el paso guardado sin conexión se valida con la lectura del GPS
 * de ESE momento y vale su hora (de ahí sale la espera de la parada), como los demás pasos del viaje.
 * Sin una lectura que sirva (no hay, es vieja o viene de una app de ubicación falsa) y sin estar ahí
 * según el servidor, la parada se cierra para no trabar el viaje, pero SIN hora de llegada: no cobra
 * espera, y queda la alerta para el equipo.
 */
paradasViaje.post(
  '/conductor/operaciones/:id/paradas/:orden/:paso{llegue|seguir|saltar}',
  async (c) => {
    const u = exigir(c, 'repartidor');
    const db = base(c);
    const paso = c.req.param('paso');
    const orden = ordenDe(c.req.param('orden'));
    const v = await viajeDelConductor(db, c.req.param('id'), u.id);
    if (v.estado !== 'en_curso')
      throw new ErrorDatos('Este paso ya no corresponde. Actualiza la pantalla.', undefined, 409);
    const paradas = await paradasDe(db, v.id);
    const cuerpo: unknown = await c.req.json().catch(() => ({}));
    // Con una parada saltada sin señal, las demás cambian de número: se busca también por su sitio.
    const parada = paradaDelPaso(paradas, orden, (cuerpo as { parada?: unknown } | null)?.parada);
    const responder = async () => c.json({ ok: true, paradas: await paradasDe(db, v.id) });
    const sinSenal = leerPasoSinSenal(cuerpo, 0);
    /** Cuándo deslizó, contado hacia atrás desde ahora. */
    const hace = `-${sinSenal?.demoraS ?? 0} seconds`;
    if (paso === 'llegue') {
      if (parada?.estado === 'en_parada' || parada?.estado === 'visitada') return responder();
      const siguiente = paradas.find((p) => p.estado === 'pendiente');
      if (
        !parada ||
        siguiente?.orden !== parada.orden ||
        paradas.some((p) => p.estado === 'en_parada')
      )
        throw new ErrorDatos(
          'Esa no es la parada que sigue. Actualiza la pantalla.',
          undefined,
          409,
        );
      const guardada = sinSenal?.lectura ?? null;
      const yo =
        guardada ??
        (await db
          .prepare(
            "SELECT lat, lng FROM repartidores WHERE usuario_id = ? AND lat IS NOT NULL AND ubicacion_en > datetime('now', ?)",
          )
          .bind(u.id, `-${MINUTOS_UBICACION_PARADA} minutes`)
          .first<{ lat: number; lng: number }>());
      const enElSitio = llego(yo, { lat: parada.lat, lng: parada.lng }, RADIO_LLEGADA_M);
      const sinPrueba = Boolean(sinSenal && !guardada && !enElSitio);
      if (!enElSitio && !sinPrueba)
        throw new ErrorDatos(
          'Todavía no estás en la parada. Acércate y vuelve a intentarlo.',
          undefined,
          409,
        );
      await db
        .prepare(
          // Nunca antes del paso anterior: el inicio del viaje o la salida de la parada de antes.
          `UPDATE paradas_viaje SET estado = 'en_parada', llego_en = CASE WHEN ?4 = 1 THEN NULL ELSE
              MAX(datetime('now', ?3),
              COALESCE((SELECT iniciado_en FROM viajes WHERE operacion_id = ?1), datetime('now', ?3)),
              COALESCE((SELECT MAX(a.salio_en) FROM paradas_viaje a WHERE a.operacion_id = ?1), datetime('now', ?3))) END
            WHERE operacion_id = ?1 AND orden = ?2 AND estado = 'pendiente'`,
        )
        // La hora de antes vale solo con la lectura de ese momento; sin ella, la de ahora.
        .bind(v.id, parada.orden, guardada ? hace : '-0 seconds', sinPrueba ? 1 : 0)
        .run();
      if (sinSenal)
        await alerta(db, {
          tipo: 'paso_sin_senal',
          operacionId: v.id,
          conductorId: u.id,
          detalle: `Llegada a la parada ${parada.orden} guardada sin conexión${sinPrueba ? ', sin una lectura del GPS que la pruebe (no cobra espera)' : ''}; llegó ${Math.max(1, Math.round(sinSenal.demoraS / 60))} min después.`,
        }).catch((e: unknown) => console.error('viajes: parada sin conexión', v.id, e));
      return responder();
    }
    if (paso === 'seguir') {
      if (parada?.estado === 'visitada') return responder();
      if (parada?.estado !== 'en_parada')
        throw new ErrorDatos('Primero marca que llegaste a la parada.', undefined, 409);
      await db
        .prepare(
          "UPDATE paradas_viaje SET estado = 'visitada', salio_en = MAX(datetime('now', ?3), COALESCE(llego_en, datetime('now', ?3))) WHERE operacion_id = ?1 AND orden = ?2 AND estado = 'en_parada'",
        )
        .bind(v.id, parada.orden, hace)
        .run();
      return responder();
    }
    // Saltar: el pasajero ya no va a parar ahí. Se quita y el precio se recalcula (solo puede bajar).
    if (!parada) return responder(); // ya se había quitado
    if (parada.estado !== 'pendiente')
      throw new ErrorDatos('Esa parada ya se hizo. Toca «Seguir».', undefined, 409);
    const quedan = paradas
      .filter((p) => p.estado === 'pendiente' && p.orden !== parada.orden)
      .map((p) => ({ lat: p.lat, lng: p.lng, direccion: p.direccion }));
    const cambio = await cambiarParadas(c.env, db, v, { tipo: 'conductor', id: u.id }, quedan, {
      confirmar: true,
      soloSiNoSube: true,
    });
    await avisarCambio(c.env, db, v.cliente_id, v.id, 'cliente');
    return c.json({ ok: true, cambio, paradas: await paradasDe(db, v.id) });
  },
);

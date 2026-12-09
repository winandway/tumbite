import {
  type DesgloseViaje,
  type TarifaViaje,
  conRecargoDelViaje,
  cotizarViaje,
  distanciaKm,
  esQuienPaga,
  esquemaTarifaViaje,
} from '@tumbite/compartido';
import { tarifaServicioViaje } from './finanzas/quienPaga';
import { conPrecioZona, rutaPrecioPara } from './precioZona';
import { viajeParaCambiar } from './rutas/paradasViaje';

/**
 * C-FIN-ANTICIPADO (9 dic 2026, orden de Gerencia tras tres viajes de Ciudad Guayana) — todos los
 * países, Moto y Carro.
 *
 * Lo que pasaba: el pasajero se bajó antes del destino, el conductor lo confirmó en la app («¿El
 * pasajero se bajó antes del destino?» → Sí) y aun así:
 * - el viaje pagado con Saldo Divoox quedaba «en revisión» y al conductor no se le pagaba, porque la
 *   regla del viaje real (viajeReal.ts) no miraba esa confirmación: «lejos del destino» y «demasiado
 *   corto» salían siempre;
 * - al pasajero se le cobraba el precio entero cotizado.
 *
 * Como Uber y DiDi (ficha docs/investigaciones-rea/2026-12-09-fin-anticipado.md): el viaje termina
 * donde se bajó el pasajero y se cobra lo recorrido; a revisión va solo lo raro.
 *
 * El precio al bajarse antes:
 * - La tarifa COPIADA en la cotización del viaje (con su multiplicador y su noche) sobre lo recorrido:
 *   la distancia que midió el servidor o, si el GPS se cortó, la línea recta de la recogida al punto
 *   de fin por el factor de calle de la ciudad (lo mayor de las dos); el tiempo real del viaje. Con la
 *   tarifa mínima de la ciudad.
 * - Precio fijo de sector (tabulador de la zona, como Ciudad Guayana): un precio de sector NO se
 *   prorratea por kilómetro. Se busca el sector donde se bajó (recogida → punto de fin); si existe, se
 *   cobra el precio de ESE sector con la misma regla de la cotización (en las ciudades de tabulador
 *   exacto, el del tabulador); si no hay sector, la tarifa de la ciudad sobre lo recorrido, con su
 *   mínimo. Es lo que hace DiDi con su precio cerrado: si el viaje cambia, cobra el de lo realizado.
 * - NUNCA más que el precio con que se pidió: bajarse antes no le sube el viaje a nadie.
 * - La tarifa de servicio del pasajero (si la paga él) se recalcula con el precio nuevo y con quién
 *   pagaba en ESE viaje, como en C-CAMBIAR-DESTINO.
 */

export type RecorridoReal = {
  /** Lo que midió el servidor con las ubicaciones del conductor (metros). */
  medidoM: number;
  /** Segundos de «iniciar» a «terminar». */
  duracionS: number;
  origen: { lat: number; lng: number };
  fin: { lat: number; lng: number } | null;
};

/** La distancia que se cobra: la medida o, si el GPS se cortó, la línea recta por el factor de calle. */
export function distanciaCobrable(t: Pick<TarifaViaje, 'factorCallePb'>, r: RecorridoReal) {
  const recta = r.fin ? distanciaKm(r.origen, r.fin) * 1000 : 0;
  const porCalle = Math.round((recta * t.factorCallePb) / 10_000);
  return Math.max(Math.round(r.medidoM), porCalle);
}

/**
 * El precio del viaje (sin la tarifa de servicio) cuando el pasajero se bajó antes. Pura.
 * `sector`: el precio fijo del sector donde se bajó (null si no cae en ninguno o el viaje no tenía
 * precio de sector).
 */
export function precioAlBajarseAntes(p: {
  tarifa: TarifaViaje;
  multiplicadorPb: number;
  recargoNochePb: number;
  recorrido: RecorridoReal;
  precioOriginal: number;
  sector: { id: string; precio: number; exacto: boolean } | null;
}): DesgloseViaje {
  const ruta = {
    distanciaM: distanciaCobrable(p.tarifa, p.recorrido),
    duracionS: Math.max(0, Math.round(p.recorrido.duracionS)),
  };
  const calculado = cotizarViaje(p.tarifa, ruta, p.multiplicadorPb);
  const deDia = p.sector
    ? conPrecioZona(calculado, p.sector.precio, p.tarifa.umbralPrecioZonaPb, {
        id: p.sector.id,
        exacto: p.sector.exacto,
      })
    : calculado;
  const conNoche = conRecargoDelViaje(deDia, p.recargoNochePb, p.tarifa);
  if (conNoche.total <= p.precioOriginal) return conNoche;
  return { ...conNoche, total: p.precioOriginal };
}

/**
 * El total nuevo (con la tarifa de servicio) de un viaje que terminó con «el pasajero se bajó antes».
 * Null: no hay con qué calcular (sin cotización o tarifa dañada); entonces se cobra como siempre.
 */
export async function totalAlBajarseAntes(
  db: D1Database,
  operacionId: string,
): Promise<{ total: number; precioViaje: number; tarifaServicio: number } | null> {
  const v = await viajeParaCambiar(db, operacionId);
  if (!v || v.total == null) return null;
  const f = await db
    .prepare(
      `SELECT COALESCE(distancia_m_real, 0) AS medido, fin_lat, fin_lng,
              CAST((julianday(COALESCE(terminado_en, 'now')) - julianday(iniciado_en)) * 86400 AS INTEGER) AS duracion
         FROM viajes WHERE operacion_id = ?`,
    )
    .bind(operacionId)
    .first<{
      medido: number;
      fin_lat: number | null;
      fin_lng: number | null;
      duracion: number | null;
    }>();
  if (!f) return null;
  let tarifa: TarifaViaje;
  try {
    tarifa = esquemaTarifaViaje.parse(JSON.parse(v.tarifa_json));
  } catch (e) {
    console.error('fin anticipado: copia de tarifa dañada', operacionId, e);
    return null;
  }
  const precioOriginal = Number(v.total) - Number(v.tarifa_servicio ?? 0);
  const origen = { lat: Number(v.origen_lat), lng: Number(v.origen_lng) };
  const fin =
    f.fin_lat != null && f.fin_lng != null
      ? { lat: Number(f.fin_lat), lng: Number(f.fin_lng) }
      : null;
  // Solo un viaje que nació con precio de sector busca el sector donde se bajó: en uno calculado (o de
  // otra categoría) el precio de sector nunca aplicó.
  const ruta =
    v.precio_zona != null && fin
      ? await rutaPrecioPara(db, v.servicio_id, { id: v.zona_id }, v.moneda, origen, fin)
      : null;
  const sinTarifa = precioAlBajarseAntes({
    tarifa,
    multiplicadorPb: Number(v.multiplicador_pb ?? 10_000),
    recargoNochePb: Number(v.recargo_noche_pb ?? 0),
    recorrido: { medidoM: Number(f.medido), duracionS: Number(f.duracion ?? 0), origen, fin },
    precioOriginal,
    sector: ruta ? { id: ruta.id, precio: ruta.precio, exacto: ruta.exacto === true } : null,
  });
  const quienPaga = esQuienPaga(v.quien_paga) ? v.quien_paga : 'conductor';
  const tarifaServicio =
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
  const total = Math.min(Number(v.total), sinTarifa.total + tarifaServicio);
  return { total, precioViaje: sinTarifa.total, tarifaServicio: total - sinTarifa.total };
}

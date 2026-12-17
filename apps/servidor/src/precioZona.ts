import { Hono } from 'hono';
import { esServicioDeEnvio } from '@tumbite/compartido';
import { z } from 'zod';
import {
  type DesgloseViaje,
  type QuienPaga,
  SERVICIOS_VIAJE,
  type TarifaViaje,
  type FranjaPrecio,
  calcularComision,
  cuentaDelConductor,
  NOCHE_DESDE_H,
  NOCHE_HASTA_H,
  distanciaKm,
  recargoNocheDe,
  repartirComision,
} from '@tumbite/compartido';
import type { Env } from './env';
import { nuevoId } from './cripto';
import { type Variables, base, exigir } from './sesion';
import { ErrorDatos, leerCuerpo } from './validar';
import { quienPagaViaje } from './finanzas/quienPaga';
import { servicioFinancieroViaje } from './finanzas/conductor';
import { politicaVigente } from './finanzas/politicas';
import { filaATarifa, madrugadaDeCiudad, tarifaActiva } from './rutas/viajesPasajero';
import { olvidarLugaresDe } from './lugaresPropios';

/**
 * C-PRECIO-ZONA (24 nov 2026, Richard): «etiquetas de ruta». En los pueblos la gente cobra un precio
 * fijo acostumbrado entre lugares cercanos (por km saldría 70; todos cobran 50). El equipo escribe la
 * ruta en el panel y el pasajero paga el MENOR entre ese precio y el calculado, siempre que la
 * diferencia pase del umbral de la tarifa (10 % por defecto): así un precio casi igual no cambia la
 * etiqueta del viaje por unos centavos. Comisión, pago al conductor, tarifa de servicio y regalos
 * salen del precio final (el total de la cotización, el único número que viaja al pedir).
 *
 * Solo para la categoría estándar y viajes sin paradas: con paradas la ruta ya no es la acostumbrada.
 * La ruta va en un sentido (desde → hasta); la vuelta es otra línea en el panel.
 */

/** Umbral por defecto: el precio de la zona manda si es al menos un 10 % más barato. */
export const UMBRAL_PRECIO_ZONA_PB = 1000;

export type FilaRutaPrecio = {
  id: string;
  zona_id: string;
  servicio_id: string;
  moneda: string;
  desde_lat: number | null;
  desde_lng: number | null;
  desde_radio_km: number | null;
  desde_nombre: string | null;
  hasta_lat: number;
  hasta_lng: number;
  hasta_radio_km: number;
  hasta_nombre: string;
  precio: number;
  precio_ida_vuelta: number | null;
  activa: number;
  /** C-TABULADOR-VIGIA: la vía o grupo (NULL = sin grupo) y si el punto hay que revisarlo. */
  grupo?: string | null;
  revisar?: number | null;
  /** C-LISTA-PRECIOS: el precio de noche de la ruta, si la lista lo trae (NULL = el de día con el recargo). */
  precio_noche?: number | null;
  /** C-TARIFA-MADRUGADA: el precio de madrugada de la ruta (NULL = el de la noche o el recargo). */
  precio_madrugada?: number | null;
  creada_por: string | null;
  creada_en: string;
  actualizada_por: string | null;
  actualizada_en: string;
};

type Punto = { lat: number; lng: number };

const dentro = (p: Punto, centro: Punto, radioKm: number) => distanciaKm(p, centro) <= radioKm;

/** ¿La recogida y el destino caen en esta ruta? (la zona de la recogida ya es la de la ruta). */
export function caeEnRuta(f: FilaRutaPrecio, origen: Punto, destino: Punto): boolean {
  if (f.activa !== 1) return false;
  if (!dentro(destino, { lat: f.hasta_lat, lng: f.hasta_lng }, f.hasta_radio_km)) return false;
  if (f.desde_lat == null || f.desde_lng == null || f.desde_radio_km == null) return true;
  return dentro(origen, { lat: f.desde_lat, lng: f.desde_lng }, f.desde_radio_km);
}

/**
 * Tope de rutas activas por zona y servicio que se miran al cotizar (una lectura). El tabulador de El
 * Vigía trae unas 130 (ida y regreso); el tope deja lugar a las que el equipo agregue a mano.
 */
export const TOPE_RUTAS_POR_ZONA = 200;

/**
 * C-TABULADOR-SECTORES: en una ciudad con tabulador exacto, cada punta del viaje es del sector MÁS
 * CERCANO que la contiene (los círculos se tocan: el núcleo de Alta Vista mide 2 km y Villa Asia está a
 * 1,5). El viaje cobra fijo si una punta es el núcleo (el sector que está en la salida, o ningún sector)
 * y la otra es un sector: de ida o de vuelta. Las rutas de toda la ciudad (sin salida, como Upata) valen
 * desde cualquier punto. Lo que tiene el punto por revisar no cuenta: ni cobra ni tapa a otro.
 */
export function rutaExacta(
  filas: readonly FilaRutaPrecio[],
  origen: Punto,
  destino: Punto,
  /**
   * C-TABULADOR-NUCLEO (17 dic 2026): el grupo de la hoja que es la ciudad misma («Carreras cortas» en
   * El Vigía). Sus lugares cuentan como el núcleo: de una carrera corta a La Blanca se cobra La Blanca.
   */
  grupoNucleo: string | null = null,
): FilaRutaPrecio | null {
  const vivas = filas.filter((f) => f.activa === 1 && f.revisar !== 1);
  const salidas = vivas.filter((f) => f.desde_lat != null && f.desde_lng != null);
  /**
   * C-TABULADOR-NUCLEO: la fila de regreso de un lugar al núcleo («La Blanca → casco urbano», con el
   * círculo grande de la ciudad como llegada) no es un sector: la ida del mismo lugar ya cobra los dos
   * sentidos. Si contara, el círculo de 4 km del casco tapaba a los lugares de La Blanca.
   */
  const esRegresoAlNucleo = (f: FilaRutaPrecio) =>
    // La llegada es el círculo grande (el núcleo) y la salida el lugar chico: es la vuelta, no la ida.
    f.hasta_radio_km > Number(f.desde_radio_km) &&
    distanciaKm(
      { lat: f.hasta_lat, lng: f.hasta_lng },
      { lat: Number(f.desde_lat), lng: Number(f.desde_lng) },
    ) >= 0.3 &&
    salidas.some(
      (o) =>
        o !== f &&
        distanciaKm(
          { lat: f.hasta_lat, lng: f.hasta_lng },
          { lat: Number(o.desde_lat), lng: Number(o.desde_lng) },
        ) < 0.3 &&
        distanciaKm(
          { lat: Number(f.desde_lat), lng: Number(f.desde_lng) },
          { lat: o.hasta_lat, lng: o.hasta_lng },
        ) < 0.3,
    );
  const conSalida = salidas.filter((f) => !esRegresoAlNucleo(f));
  const cercano = (p: Punto) => {
    let mejor: { f: FilaRutaPrecio; d: number } | null = null;
    for (const f of conSalida) {
      const d = distanciaKm(p, { lat: f.hasta_lat, lng: f.hasta_lng });
      if (d > f.hasta_radio_km) continue;
      if (!mejor || d < mejor.d || (d === mejor.d && f.precio < mejor.f.precio)) mejor = { f, d };
    }
    return mejor?.f ?? null;
  };
  /** ¿El sector es el de la salida (su punto cae en el centro del núcleo)? */
  const esNucleo = (f: FilaRutaPrecio) =>
    (grupoNucleo != null && f.grupo === grupoNucleo) ||
    distanciaKm(
      { lat: f.hasta_lat, lng: f.hasta_lng },
      { lat: Number(f.desde_lat), lng: Number(f.desde_lng) },
    ) < 0.3;
  const enNucleo = (p: Punto, ruta: FilaRutaPrecio) => {
    const s = cercano(p);
    const centro = { lat: Number(ruta.desde_lat), lng: Number(ruta.desde_lng) };
    if (distanciaKm(p, centro) > Number(ruta.desde_radio_km)) return false;
    if (s) return esNucleo(s);
    // C-TABULADOR-NUCLEO: con un núcleo de grupo, una calle sin lugar es de la ciudad solo si está más
    // cerca del centro que del lugar del otro lado (una calle de La Blanca no paga el fijo de La Blanca).
    return (
      grupoNucleo == null ||
      distanciaKm(p, centro) <= distanciaKm(p, { lat: ruta.hasta_lat, lng: ruta.hasta_lng })
    );
  };
  // Toda la ciudad → un lugar (Upata): el más cercano que contiene el destino.
  const deToda = vivas
    .filter((f) => f.desde_lat == null && caeEnRuta(f, origen, destino))
    .sort(
      (a, b) =>
        distanciaKm(destino, { lat: a.hasta_lat, lng: a.hasta_lng }) -
        distanciaKm(destino, { lat: b.hasta_lat, lng: b.hasta_lng }),
    )[0];
  if (deToda) return deToda;
  const alDestino = cercano(destino);
  if (alDestino && enNucleo(origen, alDestino)) return alDestino;
  const delOrigen = cercano(origen);
  if (delOrigen && enNucleo(destino, delOrigen)) return delOrigen;
  return null;
}

/**
 * La ruta activa del servicio en la zona en la que caen la recogida y el destino (la más barata si
 * caen en varias), o null. Una sola lectura por el índice de la zona (y, con ella, si la ciudad cobra
 * el tabulador exacto: C-TABULADOR-SECTORES).
 */
export async function rutaPrecioPara(
  db: D1Database,
  servicio: string,
  zona: { id: string },
  moneda: string,
  origen: Punto,
  destino: Punto,
): Promise<(FilaRutaPrecio & { exacto?: boolean }) | null> {
  const [rutas, ciudad, delServicio, nucleo] = await db.batch([
    db
      .prepare(
        `SELECT * FROM rutas_precio_zona WHERE zona_id = ? AND servicio_id = ? AND activa = 1
          AND moneda = ? ORDER BY precio, creada_en LIMIT ${TOPE_RUTAS_POR_ZONA}`,
      )
      .bind(zona.id, servicio, moneda),
    db.prepare('SELECT exacto FROM tabulador_ciudades WHERE zona_id = ?').bind(zona.id),
    // C-TABULADOR-EXACTO-SERVICIO: el exacto de UN servicio en la ciudad (el carro de El Vigía).
    db
      .prepare('SELECT exacto FROM tabulador_exacto_servicio WHERE zona_id = ? AND servicio_id = ?')
      .bind(zona.id, servicio),
    // C-TABULADOR-NUCLEO: el grupo de la hoja que es la ciudad misma (solo cuenta con el exacto).
    db
      .prepare('SELECT grupo FROM tabulador_nucleo WHERE zona_id = ? AND servicio_id = ?')
      .bind(zona.id, servicio),
  ]);
  const filas = (rutas?.results ?? []) as FilaRutaPrecio[];
  const exacto =
    (ciudad?.results?.[0] as { exacto?: number } | undefined)?.exacto === 1 ||
    (delServicio?.results?.[0] as { exacto?: number } | undefined)?.exacto === 1;
  const grupoNucleo = (nucleo?.results?.[0] as { grupo?: string } | undefined)?.grupo ?? null;
  const elegida = exacto
    ? rutaExacta(filas, origen, destino, grupoNucleo)
    : (filas.find((f) => caeEnRuta(f, origen, destino)) ?? null);
  if (!elegida) return null;
  // C-LISTA-PRECIOS: el precio de noche solo del lugar elegido (una fila), nunca unido a todas las
  // rutas de la zona: eso leía una fila más por ruta y rompía el presupuesto (C-TABULADOR-VIGIA).
  // C-TARIFA-MADRUGADA: el de madrugada, en la MISMA consulta.
  const franjas = await db
    .prepare(
      `SELECT (SELECT precio FROM rutas_precio_noche WHERE ruta_id = ?1) AS noche,
              (SELECT precio FROM rutas_precio_madrugada WHERE ruta_id = ?1) AS madrugada`,
    )
    .bind(elegida.id)
    .first<{ noche: number | null; madrugada: number | null }>();
  const conFranjas = {
    ...elegida,
    ...(franjas?.noche != null ? { precio_noche: franjas.noche } : {}),
    ...(franjas?.madrugada != null ? { precio_madrugada: franjas.madrugada } : {}),
  };
  return exacto ? { ...conFranjas, exacto: true } : conFranjas;
}

/**
 * El precio final (sin la tarifa de servicio): el de la zona si es más barato que el calculado por
 * al menos el umbral; si no, el calculado de siempre. Las piezas del cálculo quedan en 0 para que
 * el desglose sume el total (las apps de antes ven solo el total).
 */
export function conPrecioZona(
  calculado: DesgloseViaje,
  precio: number,
  umbralPb: number | undefined,
  extra: { id: string; idaVuelta?: boolean; exacto?: boolean; minimo?: number },
): DesgloseViaje {
  const umbral = umbralPb ?? UMBRAL_PRECIO_ZONA_PB;
  // C-CARRERA-MINIMA (Richard, 12 dic 2026): un precio fijo de la zona nunca baja del mínimo de la
  // tarifa de su ciudad (ni la lista, ni el tabulador, ni la encuesta).
  precio = Math.max(precio, extra.minimo ?? 0);
  // C-TABULADOR-SECTORES: con tabulador exacto, el precio del tabulador SIEMPRE (más caro o más barato).
  if (extra.exacto) return soloPrecioZona(calculado, precio, extra);
  // Más caro, igual o más barato por menos del umbral: el calculado de siempre (el pasajero paga el menor).
  if ((calculado.total - precio) * 10_000 < umbral * calculado.total) return calculado;
  if (precio >= calculado.total) return calculado;
  return soloPrecioZona(calculado, precio, extra);
}

/**
 * C-LISTA-PRECIOS: de noche, una ruta con su propio precio de noche (lo trae la lista de la ciudad) cobra
 * ese precio en vez del de día con el recargo. Solo si de día ganó esa ruta (el pasajero pagaba su precio
 * fijo) y el de noche es mayor: la diferencia queda como recargo de noche (así los recálculos de paradas y
 * espera siguen igual). Pura: lleva su prueba.
 *
 * C-TARIFA-MADRUGADA (17 dic 2026): en la madrugada, la ruta con precio de madrugada cobra ESE precio (el
 * de noche, si no lo tiene; y si tampoco, el recargo de la ciudad). `franja` es la de la hora del viaje.
 */
export function conPrecioNocheRuta(
  deDia: DesgloseViaje,
  conNoche: DesgloseViaje,
  ruta: { id: string; precio_noche?: number | null; precio_madrugada?: number | null } | null,
  franja: boolean | FranjaPrecio,
  idaVuelta = false,
  /** C-TARIFA-MADRUGADA: ¿es de noche para la ciudad? (la madrugada cae casi siempre dentro). */
  esNocheCiudad: boolean = franja === true || franja === 'noche',
): DesgloseViaje {
  const f: FranjaPrecio = franja === true ? 'noche' : franja === false ? 'dia' : franja;
  if (f === 'dia' || !ruta || idaVuelta || deDia.precioZonaId !== ruta.id) return conNoche;
  const precio =
    f === 'madrugada' && ruta.precio_madrugada != null
      ? ruta.precio_madrugada
      : esNocheCiudad && ruta.precio_noche != null
        ? ruta.precio_noche
        : null;
  if (precio == null) return conNoche;
  const recargo = precio - deDia.total;
  if (recargo <= 0) return deDia;
  return {
    ...deDia,
    total: precio,
    recargoNoche: recargo,
    recargoNochePb: Math.round((recargo * 10_000) / Math.max(1, deDia.total)),
  };
}

function soloPrecioZona(
  calculado: DesgloseViaje,
  precio: number,
  extra: { id: string; idaVuelta?: boolean },
): DesgloseViaje {
  return {
    base: 0,
    distancia: 0,
    tiempo: 0,
    ajusteMinimo: 0,
    dinamico: 0,
    cargoFijo: 0,
    redondeo: 0,
    total: precio,
    precioZona: precio,
    calculado: calculado.total,
    precioZonaId: extra.id,
    ...(extra.idaVuelta ? { idaVuelta: 1 } : {}),
  };
}

/** C-TABULADOR-VIGIA: lo que paga el pasajero, lo de Divoox y lo que le queda al conductor. */
export type RepartoRuta = {
  pasajero: number;
  comision: number;
  conductor: number;
  /** De noche (null si la ciudad no tiene tarifa nocturna). */
  noche: { pasajero: number; comision: number; conductor: number } | null;
  /** C-TARIFA-MADRUGADA: en la madrugada (null si no hay precio ni recargo de madrugada). */
  madrugada?: { pasajero: number; comision: number; conductor: number } | null;
};

/**
 * El reparto de UN precio con la comisión real (la política vigente de la ciudad) y quién la paga en
 * esa ciudad: las mismas piezas que usa la cotización (`tarifaServicioViaje`) y la app del conductor
 * (`cuentaDelConductor`). Puro: la política y la tarifa ya vienen leídas.
 */
export function repartoDePrecio(
  precio: number,
  ctx: {
    quienPaga: QuienPaga;
    regla: Parameters<typeof calcularComision>[0] | null;
    descuentoPb?: number;
    tarifa: TarifaViaje | null;
  },
  /** C-LISTA-PRECIOS y C-TARIFA-MADRUGADA: los precios propios de la ruta de noche y de madrugada. */
  franjas: { noche?: number | null; madrugada?: number | null } = {},
): RepartoRuta {
  const uno = (p: number) => {
    const comision = ctx.regla
      ? calcularComision(ctx.regla, { unidades: 1, valor: p, descuentoPb: ctx.descuentoPb ?? 0 })
      : 0;
    const { tarifaServicio } = repartirComision(comision, ctx.quienPaga);
    const pasajero = p + tarifaServicio;
    return {
      pasajero,
      comision,
      conductor: cuentaDelConductor({ total: pasajero, comision, tarifaServicio }).tuyo,
    };
  };
  const dia = uno(precio);
  // La noche: el precio de noche de la ruta (si es mayor) o el mismo recargo de la cotización.
  const recargo = ctx.tarifa ? recargoNocheDe(precio, ctx.tarifa) : 0;
  const precioNoche =
    franjas.noche != null && franjas.noche > precio
      ? franjas.noche
      : recargo > 0
        ? precio + recargo
        : null;
  // C-TARIFA-MADRUGADA: el de madrugada de la ruta, o el recargo de madrugada de la ciudad, o la noche.
  const recargoMadrugada =
    ctx.tarifa?.recargoMadrugadaPb != null
      ? recargoNocheDe(precio, {
          recargoNochePb: ctx.tarifa.recargoMadrugadaPb,
          redondeo: ctx.tarifa.redondeo,
        })
      : null;
  const precioMadrugada =
    franjas.madrugada != null && franjas.madrugada > precio
      ? franjas.madrugada
      : recargoMadrugada != null
        ? precio + recargoMadrugada
        : null;
  return {
    ...dia,
    noche: precioNoche != null ? uno(precioNoche) : null,
    // Sin madrugada propia ni de la ciudad, la clave no va (el panel muestra día y noche como siempre).
    ...(precioMadrugada != null && precioMadrugada > precio
      ? { madrugada: uno(precioMadrugada) }
      : {}),
  };
}

type ContextoReparto = Parameters<typeof repartoDePrecio>[1];

/** El contexto del reparto de una zona y un servicio (unas cuatro lecturas, una vez por zona). */
export async function contextoReparto(
  db: D1Database,
  zonaId: string,
  servicio: string,
): Promise<ContextoReparto> {
  const zona = await db
    .prepare('SELECT id, pais, moneda FROM zonas WHERE id = ?')
    .bind(zonaId)
    .first<{ id: string; pais: string; moneda: string }>();
  const fila = await tarifaActiva(db, servicio, zonaId);
  if (!zona) return { quienPaga: 'conductor', regla: null, tarifa: null };
  const pol = await politicaVigente(db, {
    servicio: servicioFinancieroViaje(servicio),
    tipoCuenta: 'conductor',
    pais: zona.pais,
    ciudad: zona.id,
    moneda: fila?.moneda ?? zona.moneda,
  });
  return {
    // Envíos y las apps de antes van siempre con «conductor» (como la cotización).
    quienPaga: esServicioDeEnvio(servicio)
      ? 'conductor'
      : await quienPagaViaje(db, zona.pais, zona.id, servicio),
    regla: pol && pol.modalidad === 'prepago' ? pol.regla : null,
    descuentoPb: pol?.descuentoPb ?? 0,
    tarifa: fila
      ? { ...filaATarifa(fila), ...(await madrugadaDeCiudad(db, zonaId, servicio)) }
      : null,
  };
}

function rutaPublica(f: FilaRutaPrecio, reparto?: RepartoRuta) {
  return {
    id: f.id,
    zona: f.zona_id,
    servicio: f.servicio_id,
    moneda: f.moneda,
    desde:
      f.desde_lat == null || f.desde_lng == null || f.desde_radio_km == null
        ? null
        : {
            lat: f.desde_lat,
            lng: f.desde_lng,
            radioKm: f.desde_radio_km,
            nombre: f.desde_nombre ?? '',
          },
    hasta: {
      lat: f.hasta_lat,
      lng: f.hasta_lng,
      radioKm: f.hasta_radio_km,
      nombre: f.hasta_nombre,
    },
    precio: f.precio,
    precioIdaVuelta: f.precio_ida_vuelta,
    // C-LISTA-PRECIOS y C-TARIFA-MADRUGADA: los precios propios de noche y de madrugada (null = el recargo).
    precioNoche: f.precio_noche ?? null,
    precioMadrugada: f.precio_madrugada ?? null,
    activa: f.activa === 1,
    grupo: f.grupo ?? null,
    revisar: f.revisar === 1,
    ...(reparto ? { reparto } : {}),
    creadaPor: f.creada_por,
    creadaEn: f.creada_en,
    actualizadaEn: f.actualizada_en,
  };
}

const lugar = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  radioKm: z.number().min(0.05).max(30),
  nombre: z.string().trim().min(2).max(120),
});
const precio = z.number().int().min(1).max(100_000_000);
const esquemaRuta = z.object({
  zona: z.string().trim().min(2).max(40),
  servicio: z.enum(SERVICIOS_VIAJE),
  /** null = la zona entera. */
  desde: lugar.nullable(),
  hasta: lugar,
  precio,
  precioIdaVuelta: precio.nullable().optional(),
  /** C-TABULADOR-VIGIA: la vía o grupo de la ruta (vacío = sin grupo). */
  grupo: z.string().trim().max(60).nullable().optional(),
  /**
   * C-LISTA-PRECIOS y C-TARIFA-MADRUGADA: el precio propio de noche y el de madrugada (null = quitarlo y
   * volver al recargo de la ciudad; sin el campo = no cambia).
   */
  precioNoche: precio.nullable().optional(),
  precioMadrugada: precio.nullable().optional(),
});

export const preciosZona = new Hono<{ Bindings: Env; Variables: Variables }>();

preciosZona.get('/admin/viajes/precios-zona', async (c) => {
  exigir(c, 'admin');
  const q = z
    .object({ zona: z.string().max(40).optional(), servicio: z.enum(SERVICIOS_VIAJE).optional() })
    .parse(c.req.query());
  const { results } = await base(c)
    .prepare(
      `SELECT r.*, n.precio AS precio_noche, m.precio AS precio_madrugada FROM rutas_precio_zona r
         LEFT JOIN rutas_precio_noche n ON n.ruta_id = r.id
         LEFT JOIN rutas_precio_madrugada m ON m.ruta_id = r.id
        WHERE (?1 IS NULL OR r.zona_id = ?1) AND (?2 IS NULL OR r.servicio_id = ?2)
        ORDER BY r.activa DESC, r.zona_id, r.servicio_id, r.hasta_nombre LIMIT 300`,
    )
    .bind(q.zona ?? null, q.servicio ?? null)
    .all<FilaRutaPrecio>();
  // C-TABULADOR-VIGIA: cuánto le queda al conductor, con la comisión real de cada ciudad.
  const db = base(c);
  const contextos = new Map<string, ContextoReparto>();
  for (const f of results) {
    const k = `${f.zona_id}|${f.servicio_id}`;
    if (!contextos.has(k)) contextos.set(k, await contextoReparto(db, f.zona_id, f.servicio_id));
  }
  return c.json({
    rutas: results.map((f) => {
      const ctx = contextos.get(`${f.zona_id}|${f.servicio_id}`);
      return rutaPublica(
        f,
        ctx
          ? repartoDePrecio(f.precio, ctx, { noche: f.precio_noche, madrugada: f.precio_madrugada })
          : undefined,
      );
    }),
  });
});

async function zonaDe(db: D1Database, id: string) {
  const z0 = await db
    .prepare('SELECT id, moneda FROM zonas WHERE id = ?')
    .bind(id.toUpperCase())
    .first<{ id: string; moneda: string }>();
  if (!z0) throw new ErrorDatos('Esa ciudad no existe.', 'zona', 404);
  return z0;
}

function auditoria(
  db: D1Database,
  actor: string,
  accion: string,
  id: string,
  antes: unknown,
  despues: unknown,
) {
  return db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(
      actor,
      accion,
      `precio-zona:${id}`,
      JSON.stringify(antes ?? null),
      JSON.stringify(despues ?? null),
    );
}

/**
 * C-TARIFA-MADRUGADA: el precio de noche y el de madrugada nunca bajan del de día (para cobrar menos de
 * noche se baja el de día). Se dice en palabras y no se guarda nada.
 */
function exigirFranjas(d: {
  precio: number;
  precioNoche?: number | null;
  precioMadrugada?: number | null;
}) {
  if (d.precioNoche != null && d.precioNoche < d.precio)
    throw new ErrorDatos(
      'El precio de noche no puede ser menor que el de día.',
      'precioNoche',
      422,
    );
  if (d.precioMadrugada != null && d.precioMadrugada < d.precio)
    throw new ErrorDatos(
      'El precio de madrugada no puede ser menor que el de día.',
      'precioMadrugada',
      422,
    );
}

/** C-TARIFA-MADRUGADA: las escrituras de los precios de noche y madrugada de una ruta (solo lo que vino). */
function escribirFranjas(
  db: D1Database,
  rutaId: string,
  actor: string,
  d: { precioNoche?: number | null; precioMadrugada?: number | null },
): D1PreparedStatement[] {
  const una = (
    tabla: 'rutas_precio_noche' | 'rutas_precio_madrugada',
    v: number | null | undefined,
  ) =>
    v === undefined
      ? []
      : v === null
        ? [db.prepare(`DELETE FROM ${tabla} WHERE ruta_id = ?`).bind(rutaId)]
        : [
            db
              .prepare(
                `INSERT INTO ${tabla} (ruta_id, precio, actualizado_por) VALUES (?, ?, ?)
                   ON CONFLICT(ruta_id) DO UPDATE SET precio = excluded.precio,
                     actualizado_por = excluded.actualizado_por, actualizado_en = datetime('now')`,
              )
              .bind(rutaId, v, actor),
          ];
  return [
    ...una('rutas_precio_noche', d.precioNoche),
    ...una('rutas_precio_madrugada', d.precioMadrugada),
  ];
}

/** La ruta con sus precios de noche y de madrugada (una lectura). */
async function rutaConFranjas(db: D1Database, id: string) {
  return db
    .prepare(
      `SELECT r.*, n.precio AS precio_noche, m.precio AS precio_madrugada FROM rutas_precio_zona r
         LEFT JOIN rutas_precio_noche n ON n.ruta_id = r.id
         LEFT JOIN rutas_precio_madrugada m ON m.ruta_id = r.id
        WHERE r.id = ?`,
    )
    .bind(id)
    .first<FilaRutaPrecio>();
}

function exigirIdaVuelta(d: { precio: number; precioIdaVuelta?: number | null; servicio: string }) {
  if (d.precioIdaVuelta == null) return;
  if (esServicioDeEnvio(d.servicio))
    throw new ErrorDatos('Un envío no tiene precio de ida y vuelta.', 'precioIdaVuelta', 422);
  if (d.precioIdaVuelta < d.precio)
    throw new ErrorDatos(
      'El precio de ida y vuelta no puede ser menor que el de ida.',
      'precioIdaVuelta',
      422,
    );
}

preciosZona.post('/admin/viajes/precios-zona', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const d = await leerCuerpo(c, esquemaRuta);
  exigirIdaVuelta(d);
  exigirFranjas(d);
  const zona = await zonaDe(db, d.zona);
  const id = nuevoId();
  await db.batch([
    db
      .prepare(
        `INSERT INTO rutas_precio_zona (id, zona_id, servicio_id, moneda, desde_lat, desde_lng, desde_radio_km,
           desde_nombre, hasta_lat, hasta_lng, hasta_radio_km, hasta_nombre, precio, precio_ida_vuelta,
           creada_por, actualizada_por, grupo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        zona.id,
        d.servicio,
        zona.moneda,
        d.desde?.lat ?? null,
        d.desde?.lng ?? null,
        d.desde?.radioKm ?? null,
        d.desde?.nombre ?? null,
        d.hasta.lat,
        d.hasta.lng,
        d.hasta.radioKm,
        d.hasta.nombre,
        d.precio,
        d.precioIdaVuelta ?? null,
        admin.id,
        admin.id,
        d.grupo || null,
      ),
    ...escribirFranjas(db, id, admin.id, d),
    auditoria(db, admin.id, 'viaje.precio_zona.agregar', id, null, d),
  ]);
  const f = await rutaConFranjas(db, id);
  // C-LUGARES-PROPIOS: el buscador de destino de este servidor vuelve a leer la ciudad.
  olvidarLugaresDe(zona.id);
  return c.json({ ruta: f ? rutaPublica(f) : null }, 201);
});

async function rutaExistente(db: D1Database, id: string) {
  const f = await db
    .prepare('SELECT * FROM rutas_precio_zona WHERE id = ?')
    .bind(id)
    .first<FilaRutaPrecio>();
  if (!f) throw new ErrorDatos('Esa ruta no existe.', undefined, 404);
  return f;
}

/** Editar: cambia el lugar o el precio; las cotizaciones ya hechas guardan el precio con que nacieron. */
preciosZona.put('/admin/viajes/precios-zona/:id', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const antes = await rutaExistente(db, c.req.param('id'));
  const antesFranjas = await rutaConFranjas(db, antes.id);
  const d = await leerCuerpo(
    c,
    esquemaRuta.extend({
      activa: z.boolean().optional(),
      /** C-TABULADOR-VIGIA: «el punto ya está bien» sin moverlo (desmarca «revisar»). */
      revisado: z.boolean().optional(),
    }),
  );
  exigirIdaVuelta(d);
  // C-TARIFA-MADRUGADA: lo que no vino se compara con lo guardado (subir el de día por encima del de noche
  // guardado también se dice).
  exigirFranjas({
    precio: d.precio,
    precioNoche: d.precioNoche === undefined ? antesFranjas?.precio_noche : d.precioNoche,
    precioMadrugada:
      d.precioMadrugada === undefined ? antesFranjas?.precio_madrugada : d.precioMadrugada,
  });
  const zona = await zonaDe(db, d.zona);
  // C-TABULADOR-VIGIA: corregir el punto (o el radio) en el mapa desmarca «revisar».
  const movida =
    antes.hasta_lat !== d.hasta.lat ||
    antes.hasta_lng !== d.hasta.lng ||
    antes.hasta_radio_km !== d.hasta.radioKm ||
    (antes.desde_lat ?? null) !== (d.desde?.lat ?? null) ||
    (antes.desde_lng ?? null) !== (d.desde?.lng ?? null);
  const revisar = movida || d.revisado === true ? 0 : (antes.revisar ?? 0);
  await db.batch([
    db
      .prepare(
        `UPDATE rutas_precio_zona SET zona_id = ?, servicio_id = ?, moneda = ?, desde_lat = ?, desde_lng = ?,
           desde_radio_km = ?, desde_nombre = ?, hasta_lat = ?, hasta_lng = ?, hasta_radio_km = ?, hasta_nombre = ?,
           precio = ?, precio_ida_vuelta = ?, activa = ?, actualizada_por = ?, actualizada_en = datetime('now'),
           grupo = ?, revisar = ?
         WHERE id = ?`,
      )
      .bind(
        zona.id,
        d.servicio,
        zona.moneda,
        d.desde?.lat ?? null,
        d.desde?.lng ?? null,
        d.desde?.radioKm ?? null,
        d.desde?.nombre ?? null,
        d.hasta.lat,
        d.hasta.lng,
        d.hasta.radioKm,
        d.hasta.nombre,
        d.precio,
        d.precioIdaVuelta ?? null,
        d.activa === undefined ? antes.activa : d.activa ? 1 : 0,
        admin.id,
        d.grupo === undefined ? (antes.grupo ?? null) : d.grupo || null,
        revisar,
        antes.id,
      ),
    ...escribirFranjas(db, antes.id, admin.id, d),
    auditoria(
      db,
      admin.id,
      'viaje.precio_zona.editar',
      antes.id,
      rutaPublica(antesFranjas ?? antes),
      d,
    ),
  ]);
  olvidarLugaresDe(antes.zona_id);
  olvidarLugaresDe(zona.id);
  const f = (await rutaConFranjas(db, antes.id)) ?? (await rutaExistente(db, antes.id));
  return c.json({ ruta: rutaPublica(f) });
});

/** Apagar (nunca se borra: el registro queda para la auditoría y para encenderla otra vez). */
preciosZona.post('/admin/viajes/precios-zona/:id/apagar', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const antes = await rutaExistente(db, c.req.param('id'));
  if (antes.activa === 1)
    await db.batch([
      db
        .prepare(
          "UPDATE rutas_precio_zona SET activa = 0, actualizada_por = ?, actualizada_en = datetime('now') WHERE id = ?",
        )
        .bind(admin.id, antes.id),
      auditoria(db, admin.id, 'viaje.precio_zona.apagar', antes.id, rutaPublica(antes), {
        activa: false,
      }),
    ]);
  olvidarLugaresDe(antes.zona_id);
  return c.json({ ruta: rutaPublica(await rutaExistente(db, antes.id)) });
});

/**
 * C-TARIFA-MADRUGADA y C-TABULADOR-NUCLEO (17 dic 2026, Richard: «estos precios tenemos que ajustarlos en
 * una parte… que se actualice en tiempo real»): cómo cobra un servicio en una ciudad, en vivo y sin
 * publicar código. Tres llaves, cada una con su «volver atrás» en el mismo lugar:
 * - `exacto`: cobrar la hoja tal cual (C-TABULADOR-EXACTO-SERVICIO), también si el kilómetro da menos.
 * - `grupoNucleo`: el grupo de la hoja que es la ciudad misma (sus lugares son el núcleo).
 * - `madrugada`: las horas de la madrugada y su recargo (null = en la madrugada cobra la noche).
 */
const esquemaCobro = z.object({
  zona: z.string().trim().min(2).max(40),
  servicio: z.enum(SERVICIOS_VIAJE),
  exacto: z.boolean().optional(),
  grupoNucleo: z.string().trim().min(1).max(60).nullable().optional(),
  madrugada: z
    .object({
      recargoPb: z.number().int().min(0).max(20_000).nullable(),
      desdeH: z.number().int().min(0).max(23),
      hastaH: z.number().int().min(0).max(23),
    })
    .nullable()
    .optional(),
});

async function cobroDe(db: D1Database, zonaId: string, servicio: string) {
  const [exacto, nucleo, madrugada, grupos, ciudad] = await db.batch([
    db
      .prepare('SELECT exacto FROM tabulador_exacto_servicio WHERE zona_id = ? AND servicio_id = ?')
      .bind(zonaId, servicio),
    db
      .prepare('SELECT grupo FROM tabulador_nucleo WHERE zona_id = ? AND servicio_id = ?')
      .bind(zonaId, servicio),
    db
      .prepare(
        'SELECT recargo_pb, desde_h, hasta_h FROM tarifas_madrugada WHERE zona_id = ? AND servicio_id = ?',
      )
      .bind(zonaId, servicio),
    db
      .prepare(
        `SELECT DISTINCT grupo FROM rutas_precio_zona WHERE zona_id = ? AND servicio_id = ? AND activa = 1
           AND grupo IS NOT NULL ORDER BY grupo`,
      )
      .bind(zonaId, servicio),
    db.prepare('SELECT exacto FROM tabulador_ciudades WHERE zona_id = ?').bind(zonaId),
  ]);
  const primera = <T>(r: D1Result | undefined) => (r?.results?.[0] as T | undefined) ?? null;
  const m = primera<{ recargo_pb: number | null; desde_h: number; hasta_h: number }>(madrugada);
  const fila = await tarifaActiva(db, servicio, zonaId);
  return {
    zona: zonaId,
    servicio,
    exacto: primera<{ exacto: number }>(exacto)?.exacto === 1,
    /** El exacto de toda la ciudad (Guayana): manda aunque el del servicio esté apagado. */
    exactoCiudad: primera<{ exacto: number }>(ciudad)?.exacto === 1,
    grupoNucleo: primera<{ grupo: string }>(nucleo)?.grupo ?? null,
    grupos: ((grupos?.results ?? []) as { grupo: string }[]).map((g) => g.grupo),
    madrugada: m ? { recargoPb: m.recargo_pb, desdeH: m.desde_h, hastaH: m.hasta_h } : null,
    /** La noche de la tarifa de la ciudad, para leer las dos franjas juntas. */
    noche: fila
      ? {
          recargoPb: fila.recargo_noche_pb ?? null,
          desdeH: fila.noche_desde_h ?? NOCHE_DESDE_H,
          hastaH: fila.noche_hasta_h ?? NOCHE_HASTA_H,
        }
      : null,
  };
}

preciosZona.get('/admin/viajes/cobro-ciudad', async (c) => {
  exigir(c, 'admin');
  const q = z
    .object({ zona: z.string().trim().min(2).max(40), servicio: z.enum(SERVICIOS_VIAJE) })
    .parse(c.req.query());
  const zona = await zonaDe(base(c), q.zona);
  return c.json({ cobro: await cobroDe(base(c), zona.id, q.servicio) });
});

preciosZona.put('/admin/viajes/cobro-ciudad', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const d = await leerCuerpo(c, esquemaCobro);
  const zona = await zonaDe(db, d.zona);
  const antes = await cobroDe(db, zona.id, d.servicio);
  if (d.grupoNucleo != null && !antes.grupos.includes(d.grupoNucleo))
    throw new ErrorDatos('Ese grupo no tiene rutas encendidas en esta ciudad.', 'grupoNucleo', 422);
  if (d.madrugada && d.madrugada.desdeH === d.madrugada.hastaH)
    throw new ErrorDatos(
      'La madrugada tiene que empezar y terminar a horas distintas.',
      'madrugada',
      422,
    );
  const escrituras: D1PreparedStatement[] = [];
  if (d.exacto !== undefined)
    escrituras.push(
      db
        .prepare(
          `INSERT INTO tabulador_exacto_servicio (zona_id, servicio_id, exacto, actualizado_por) VALUES (?, ?, ?, ?)
             ON CONFLICT(zona_id, servicio_id) DO UPDATE SET exacto = excluded.exacto,
               actualizado_por = excluded.actualizado_por, actualizado_en = datetime('now')`,
        )
        .bind(zona.id, d.servicio, d.exacto ? 1 : 0, admin.id),
    );
  if (d.grupoNucleo !== undefined)
    escrituras.push(
      d.grupoNucleo === null
        ? db
            .prepare('DELETE FROM tabulador_nucleo WHERE zona_id = ? AND servicio_id = ?')
            .bind(zona.id, d.servicio)
        : db
            .prepare(
              `INSERT INTO tabulador_nucleo (zona_id, servicio_id, grupo, actualizado_por) VALUES (?, ?, ?, ?)
                 ON CONFLICT(zona_id, servicio_id) DO UPDATE SET grupo = excluded.grupo,
                   actualizado_por = excluded.actualizado_por, actualizado_en = datetime('now')`,
            )
            .bind(zona.id, d.servicio, d.grupoNucleo, admin.id),
    );
  if (d.madrugada !== undefined)
    escrituras.push(
      d.madrugada === null
        ? db
            .prepare('DELETE FROM tarifas_madrugada WHERE zona_id = ? AND servicio_id = ?')
            .bind(zona.id, d.servicio)
        : db
            .prepare(
              `INSERT INTO tarifas_madrugada (zona_id, servicio_id, recargo_pb, desde_h, hasta_h, actualizado_por)
                 VALUES (?, ?, ?, ?, ?, ?)
                 ON CONFLICT(zona_id, servicio_id) DO UPDATE SET recargo_pb = excluded.recargo_pb,
                   desde_h = excluded.desde_h, hasta_h = excluded.hasta_h,
                   actualizado_por = excluded.actualizado_por, actualizado_en = datetime('now')`,
            )
            .bind(
              zona.id,
              d.servicio,
              d.madrugada.recargoPb,
              d.madrugada.desdeH,
              d.madrugada.hastaH,
              admin.id,
            ),
    );
  if (!escrituras.length) return c.json({ cobro: antes });
  await db.batch([
    ...escrituras,
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        admin.id,
        'viaje.cobro_ciudad.cambiar',
        `cobro-ciudad:${zona.id}:${d.servicio}`,
        JSON.stringify(antes),
        JSON.stringify(d),
      ),
  ]);
  olvidarLugaresDe(zona.id);
  return c.json({ cobro: await cobroDe(db, zona.id, d.servicio) });
});

/**
 * C-GRUPO-SECTORES (17 dic 2026, Richard: «Caño Seco 1, 2 y 3, La Blanca, 12 de Octubre, Aroa… vendrían
 * siendo lo mismo, 5 por la noche, después de las 9, y 3 por el día»; «esto va a pasar cada rato») —
 * todos los países, todos los servicios. Un grupo de sectores con UN precio, como las zonas del
 * tabulador de Guayana y las tarifas fijas por zona de Uber: se cargan de una vez (ida desde la salida y,
 * si se pide, la vuelta), con su precio de día, de noche y de madrugada, y el mismo precio queda en
 * todas las rutas del grupo. Desde el panel, al instante, sin publicar código. No toca la comisión ni el
 * bono del conductor: solo el precio de la ruta.
 */
const esquemaGrupo = z.object({
  zona: z.string().trim().min(2).max(40),
  servicio: z.enum(SERVICIOS_VIAJE),
  grupo: z.string().trim().min(2).max(60),
  /** La salida del grupo (el casco de la ciudad). */
  desde: lugar,
  precio,
  precioNoche: precio.nullable().optional(),
  precioMadrugada: precio.nullable().optional(),
  /** También la vuelta de cada sector a la salida (como la hoja de El Vigía). */
  idaYVuelta: z.boolean().default(true),
  sectores: z.array(lugar).max(150).default([]),
});

/** Clave de un nombre para encontrar su ruta: sin mayúsculas ni espacios de más. */
const claveNombre = (s: string | null | undefined) =>
  (s ?? '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('es');

export type ResumenGrupo = { nuevas: number; cambiadas: number; iguales: number };

/**
 * Las escrituras del grupo, sin escribir nada (pura sobre las filas que ya hay). Cada sector: su ida
 * (salida → sector) y su vuelta (sector → salida), buscadas por nombre; las demás rutas del grupo toman
 * el mismo precio. Una ruta que ya está igual no se escribe (la nube no se come el dinero).
 */
export function planGrupo(
  actuales: readonly FilaRutaPrecio[],
  d: z.infer<typeof esquemaGrupo>,
): {
  nuevas: { desde: z.infer<typeof lugar>; hasta: z.infer<typeof lugar> }[];
  cambios: { fila: FilaRutaPrecio; desde: z.infer<typeof lugar>; hasta: z.infer<typeof lugar> }[];
  resumen: ResumenGrupo;
} {
  const vivas = actuales.filter((f) => f.activa === 1);
  const salida = claveNombre(d.desde.nombre);
  const buscar = (de: string, a: string) =>
    vivas.find((f) => claveNombre(f.desde_nombre) === de && claveNombre(f.hasta_nombre) === a);
  const nuevas: ReturnType<typeof planGrupo>['nuevas'] = [];
  const cambios: ReturnType<typeof planGrupo>['cambios'] = [];
  const tocadas = new Set<string>();
  const resumen: ResumenGrupo = { nuevas: 0, cambiadas: 0, iguales: 0 };
  const igual = (f: FilaRutaPrecio, desde: z.infer<typeof lugar>, hasta: z.infer<typeof lugar>) =>
    f.precio === d.precio &&
    (f.grupo ?? null) === d.grupo &&
    (f.revisar ?? 0) === 0 &&
    f.desde_lat === desde.lat &&
    f.desde_lng === desde.lng &&
    f.desde_radio_km === desde.radioKm &&
    f.hasta_lat === hasta.lat &&
    f.hasta_lng === hasta.lng &&
    f.hasta_radio_km === hasta.radioKm &&
    (d.precioNoche === undefined || (f.precio_noche ?? null) === d.precioNoche) &&
    (d.precioMadrugada === undefined || (f.precio_madrugada ?? null) === d.precioMadrugada);
  const poner = (
    f: FilaRutaPrecio | undefined,
    desde: z.infer<typeof lugar>,
    hasta: z.infer<typeof lugar>,
  ) => {
    if (!f) {
      nuevas.push({ desde, hasta });
      resumen.nuevas++;
      return;
    }
    tocadas.add(f.id);
    if (igual(f, desde, hasta)) resumen.iguales++;
    else {
      cambios.push({ fila: f, desde, hasta });
      resumen.cambiadas++;
    }
  };
  const vistos = new Set<string>();
  for (const s of d.sectores) {
    const k = claveNombre(s.nombre);
    if (k === salida || vistos.has(k)) continue;
    vistos.add(k);
    poner(buscar(salida, k), d.desde, s);
    if (d.idaYVuelta) poner(buscar(k, salida), s, d.desde);
  }
  // El resto del grupo toma el mismo precio (su lugar no se mueve).
  for (const f of vivas) {
    if (tocadas.has(f.id) || f.grupo !== d.grupo || f.desde_lat == null) continue;
    const desde = {
      lat: f.desde_lat,
      lng: Number(f.desde_lng),
      radioKm: Number(f.desde_radio_km),
      nombre: f.desde_nombre ?? '',
    };
    const hasta = {
      lat: f.hasta_lat,
      lng: f.hasta_lng,
      radioKm: f.hasta_radio_km,
      nombre: f.hasta_nombre,
    };
    poner(f, desde, hasta);
  }
  return { nuevas, cambios, resumen };
}

preciosZona.put('/admin/viajes/grupo-sectores', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const d = await leerCuerpo(c, esquemaGrupo);
  exigirFranjas(d);
  const zona = await zonaDe(db, d.zona);
  const { results: actuales } = await db
    .prepare(
      `SELECT r.*, n.precio AS precio_noche, m.precio AS precio_madrugada FROM rutas_precio_zona r
         LEFT JOIN rutas_precio_noche n ON n.ruta_id = r.id
         LEFT JOIN rutas_precio_madrugada m ON m.ruta_id = r.id
        WHERE r.zona_id = ? AND r.servicio_id = ? AND r.activa = 1 LIMIT 1000`,
    )
    .bind(zona.id, d.servicio)
    .all<FilaRutaPrecio>();
  const { nuevas, cambios, resumen } = planGrupo(actuales, d);
  const franjas = { precioNoche: d.precioNoche, precioMadrugada: d.precioMadrugada };
  const escrituras: D1PreparedStatement[] = [];
  for (const n of nuevas) {
    const id = nuevoId();
    escrituras.push(
      db
        .prepare(
          `INSERT INTO rutas_precio_zona (id, zona_id, servicio_id, moneda, desde_lat, desde_lng, desde_radio_km,
             desde_nombre, hasta_lat, hasta_lng, hasta_radio_km, hasta_nombre, precio, creada_por, actualizada_por,
             grupo)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id,
          zona.id,
          d.servicio,
          zona.moneda,
          n.desde.lat,
          n.desde.lng,
          n.desde.radioKm,
          n.desde.nombre,
          n.hasta.lat,
          n.hasta.lng,
          n.hasta.radioKm,
          n.hasta.nombre,
          d.precio,
          admin.id,
          admin.id,
          d.grupo,
        ),
      ...escribirFranjas(db, id, admin.id, franjas),
    );
  }
  for (const x of cambios) {
    escrituras.push(
      db
        .prepare(
          `UPDATE rutas_precio_zona SET precio = ?, grupo = ?, revisar = 0, desde_lat = ?, desde_lng = ?,
             desde_radio_km = ?, desde_nombre = ?, hasta_lat = ?, hasta_lng = ?, hasta_radio_km = ?, hasta_nombre = ?,
             actualizada_por = ?, actualizada_en = datetime('now')
           WHERE id = ?`,
        )
        .bind(
          d.precio,
          d.grupo,
          x.desde.lat,
          x.desde.lng,
          x.desde.radioKm,
          x.desde.nombre,
          x.hasta.lat,
          x.hasta.lng,
          x.hasta.radioKm,
          x.hasta.nombre,
          admin.id,
          x.fila.id,
        ),
      ...escribirFranjas(db, x.fila.id, admin.id, franjas),
    );
  }
  if (escrituras.length) {
    escrituras.push(
      auditoria(
        db,
        admin.id,
        'viaje.grupo_sectores.guardar',
        `${zona.id}:${d.servicio}:${d.grupo}`,
        {
          cambiadas: cambios.map((x) => ({
            id: x.fila.id,
            precio: x.fila.precio,
            noche: x.fila.precio_noche ?? null,
          })),
        },
        { ...d, resumen },
      ),
    );
    await db.batch(escrituras);
    olvidarLugaresDe(zona.id);
  }
  return c.json({ resumen });
});

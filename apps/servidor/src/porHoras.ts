import {
  type CotizacionPorHoras,
  type DesgloseViaje,
  type FranjaPorHoras,
  type HoraCobrada,
  LIMITES_POR_HORAS,
  type OpcionesPorHoras,
  type PreciosPorHoras,
  type ServicioPorHoras,
  type ServicioPorHorasVivo,
  TARIFA_POR_HORAS_REGLAS,
  type TarifaPorHoras,
  cargoTiempoExtra,
  esServicioPorHoras,
  estadoDelReloj,
  formatearMonto,
  franjaDe,
  horasCobradas,
  horasValidas,
  inicioDelReloj,
  sumaHoras,
  FUNCION_DRIVER_POR_HORAS,
  precioDeFranja,
} from '@tumbite/compartido';
import type { Env } from './env';
import { nuevoId } from './cripto';
import { ErrorDatos } from './validar';
import { tarifaServicioViaje } from './finanzas/quienPaga';
import { reajustarReservaViaje, servicioFinancieroViaje } from './finanzas/conductor';
import { notificar } from './notificaciones';

/**
 * C-POR-HORAS (14 dic 2026, aprobado por Richard) — todos los países, encendido por ciudad. La pieza
 * del servidor del servicio por horas: la tarifa de cada ciudad y vehículo (tabla `tarifas_por_horas`,
 * editable en el panel), los precios por hora (lo del conductor más el servicio de Divoox de la ciudad),
 * la cotización cerrada, el reloj que ven el cliente y el conductor, «Agregar 1 hora», el aviso de los
 * 15 minutos y el cobro por minuto al pasar la cortesía. Las reglas puras viven en
 * packages/compartido/src/porHoras.ts.
 */

type FilaTarifa = {
  zona_id: string;
  servicio_id: string;
  activo: number;
  moneda: string;
  ganancia_dia: number;
  ganancia_noche: number;
  noche_desde_h: number;
  noche_hasta_h: number;
  horas_max: number;
  cortesia_min: number;
  aviso_min: number;
  espera_min: number;
};

const aTarifa = (f: FilaTarifa): TarifaPorHoras => ({
  servicio: f.servicio_id as ServicioPorHoras,
  activo: Number(f.activo) === 1,
  moneda: f.moneda,
  gananciaDia: Number(f.ganancia_dia),
  gananciaNoche: Number(f.ganancia_noche),
  nocheDesdeH: Number(f.noche_desde_h),
  nocheHastaH: Number(f.noche_hasta_h),
  horasMax: Math.min(LIMITES_POR_HORAS.horasMaxTecho, Number(f.horas_max)),
  cortesiaMin: Number(f.cortesia_min),
  avisoMin: Number(f.aviso_min),
  esperaMin: Number(f.espera_min),
});

/** La tarifa por horas de una ciudad y vehículo (encendida o no), o null si no tiene. */
export async function tarifaPorHoras(
  db: D1Database,
  zonaId: string,
  servicio: string,
): Promise<TarifaPorHoras | null> {
  if (!esServicioPorHoras(servicio)) return null;
  const f = await db
    .prepare('SELECT * FROM tarifas_por_horas WHERE zona_id = ? AND servicio_id = ?')
    .bind(zonaId, servicio)
    .first<FilaTarifa>();
  return f ? aTarifa(f) : null;
}

/** Las tarifas por horas de una ciudad (para el panel), encendidas o no. */
export async function tarifasPorHorasDeZona(
  db: D1Database,
  zonaId: string,
): Promise<TarifaPorHoras[]> {
  const { results } = await db
    .prepare('SELECT * FROM tarifas_por_horas WHERE zona_id = ? ORDER BY servicio_id')
    .bind(zonaId)
    .all<FilaTarifa>();
  return results.map(aTarifa);
}

type ZonaPorHoras = { id: string; pais: string; zonaHoraria: string };

/**
 * El precio de una hora de cada franja: lo del conductor y lo que paga el cliente (lo del conductor más
 * el servicio de Divoox de la ciudad, el mismo de los viajes: 15 % en El Vigía → 12,00 + 1,80 = 13,80).
 * El servicio lo paga el cliente en una línea aparte, como en los viajes de Venezuela.
 */
export async function preciosPorHoras(
  db: D1Database,
  zona: ZonaPorHoras,
  t: TarifaPorHoras,
): Promise<PreciosPorHoras> {
  const precio = async (conductor: number) => {
    const s = await tarifaServicioViaje(db, {
      servicioId: t.servicio,
      pais: zona.pais,
      ciudad: zona.id,
      moneda: t.moneda,
      precio: conductor,
      quienPaga: 'cliente',
    });
    return { conductor, cliente: conductor + s.tarifaServicio };
  };
  const dia = await precio(t.gananciaDia);
  const noche = t.gananciaNoche === t.gananciaDia ? dia : await precio(t.gananciaNoche);
  return { dia, noche };
}

/** Lo que la app necesita para pintar la opción «Por horas» (null si no está encendida aquí). */
export async function opcionesPorHoras(
  db: D1Database,
  zona: ZonaPorHoras,
  servicio: string,
  ahora: Date = new Date(),
): Promise<OpcionesPorHoras | null> {
  const t = await tarifaPorHoras(db, zona.id, servicio);
  if (!t?.activo) return null;
  return {
    disponible: true,
    servicio: t.servicio,
    moneda: t.moneda,
    precios: await preciosPorHoras(db, zona, t),
    franjaAhora: franjaDe(ahora, zona.zonaHoraria, t),
    nocheDesdeH: t.nocheDesdeH,
    nocheHastaH: t.nocheHastaH,
    horasMax: t.horasMax,
    cortesiaMin: t.cortesiaMin,
    avisoMin: t.avisoMin,
    zonaHoraria: zona.zonaHoraria,
  };
}

/**
 * La cotización cerrada de N horas desde ahora: cada hora con la franja en que empieza. El desglose
 * sigue la forma de los viajes (precio del viaje = lo del conductor; servicio de Divoox aparte; paga el
 * cliente), así el reparto, la comisión, el saldo y el efectivo funcionan por el camino de siempre.
 */
export async function cotizarPorHoras(
  db: D1Database,
  zona: ZonaPorHoras,
  servicio: string,
  horas: number,
  ahora: Date = new Date(),
): Promise<{ porHoras: CotizacionPorHoras; desglose: DesgloseViaje; moneda: string }> {
  const t = await tarifaPorHoras(db, zona.id, servicio);
  if (!t?.activo)
    throw new ErrorDatos(
      'El servicio por horas todavía no está disponible en tu ciudad.',
      'porHoras',
      409,
    );
  if (!horasValidas(horas, t.horasMax))
    throw new ErrorDatos(`Elige de 1 a ${t.horasMax} horas.`, 'porHoras', 422);
  const precios = await preciosPorHoras(db, zona, t);
  const detalle = horasCobradas({
    inicio: ahora,
    horas,
    zonaHoraria: zona.zonaHoraria,
    precios,
    tarifa: t,
  });
  const suma = sumaHoras(detalle);
  const porHoras: CotizacionPorHoras = {
    horas,
    detalle,
    precios,
    franjaAhora: franjaDe(ahora, zona.zonaHoraria, t),
    conductor: suma.conductor,
    cliente: suma.cliente,
    nocheDesdeH: t.nocheDesdeH,
    nocheHastaH: t.nocheHastaH,
    horasMax: t.horasMax,
    cortesiaMin: t.cortesiaMin,
    avisoMin: t.avisoMin,
    esperaMin: t.esperaMin,
  };
  const desglose: DesgloseViaje = {
    base: 0,
    distancia: 0,
    tiempo: suma.conductor,
    ajusteMinimo: 0,
    dinamico: 0,
    cargoFijo: 0,
    redondeo: 0,
    total: suma.cliente,
    precioViaje: suma.conductor,
    tarifaServicio: suma.cliente - suma.conductor,
    quienPaga: 'cliente',
    porHoras,
  };
  return { porHoras, desglose, moneda: t.moneda };
}

/** El servicio por horas guardado en un desglose (o null: viaje de siempre). */
export function porHorasDelDesglose(json: string | null | undefined): CotizacionPorHoras | null {
  try {
    const p = (JSON.parse(json ?? '{}') as DesgloseViaje).porHoras;
    return p && typeof p.horas === 'number' ? p : null;
  } catch (e) {
    console.error('por horas: desglose dañado', e);
    return null;
  }
}

/** SQL: la operación `o` es un servicio por horas. */
export const SQL_ES_POR_HORAS = (op: string) =>
  `EXISTS (SELECT 1 FROM viajes_por_horas ph WHERE ph.operacion_id = ${op})`;

/**
 * Sentencia que hace nacer el servicio por horas del viaje en el MISMO lote que el viaje: copia las
 * horas y los precios de la cotización. No hace nada si la cotización no es por horas.
 */
export function sentenciaNacerPorHoras(db: D1Database, op: string, cotizacionId: string) {
  return db
    .prepare(
      `INSERT OR IGNORE INTO viajes_por_horas (operacion_id, servicio_id, horas, detalle_json, precios_json,
         noche_desde_h, noche_hasta_h, horas_max, cortesia_min, aviso_min, espera_min)
       SELECT ?1, q.servicio_id, json_extract(q.desglose_json, '$.porHoras.horas'),
              json_extract(q.desglose_json, '$.porHoras.detalle'), json_extract(q.desglose_json, '$.porHoras.precios'),
              json_extract(q.desglose_json, '$.porHoras.nocheDesdeH'), json_extract(q.desglose_json, '$.porHoras.nocheHastaH'),
              json_extract(q.desglose_json, '$.porHoras.horasMax'), json_extract(q.desglose_json, '$.porHoras.cortesiaMin'),
              json_extract(q.desglose_json, '$.porHoras.avisoMin'), json_extract(q.desglose_json, '$.porHoras.esperaMin')
         FROM cotizaciones_viaje q
        WHERE q.id = ?2 AND q.operacion_id = ?1 AND json_extract(q.desglose_json, '$.porHoras.horas') IS NOT NULL
          AND EXISTS (SELECT 1 FROM viajes WHERE operacion_id = ?1)`,
    )
    .bind(op, cotizacionId);
}

type FilaVivo = {
  operacion_id: string;
  servicio_id: string;
  horas: number;
  horas_agregadas: number;
  detalle_json: string;
  precios_json: string;
  noche_desde_h: number;
  noche_hasta_h: number;
  horas_max: number;
  cortesia_min: number;
  aviso_min: number;
  espera_min: number;
  aviso_enviado_en: string | null;
  extra_minutos: number;
  extra_cliente: number;
  extra_conductor: number;
  total_al_subir: number | null;
  llego_en: string | null;
  iniciado_en: string | null;
  terminado_en: string | null;
  estado: string;
  moneda: string | null;
  zona_horaria: string | null;
};

const fecha = (s: string | null | undefined) => (s ? new Date(`${s.replace(' ', 'T')}Z`) : null);

async function leerVivo(db: D1Database, operacionId: string): Promise<FilaVivo | null> {
  return db
    .prepare(
      `SELECT ph.*, v.llego_en, v.iniciado_en, v.terminado_en, v.estado, q.moneda, z.zona_horaria
         FROM viajes_por_horas ph JOIN viajes v ON v.operacion_id = ph.operacion_id
         JOIN operaciones o ON o.id = ph.operacion_id
         LEFT JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
         LEFT JOIN zonas z ON z.id = o.zona_id
        WHERE ph.operacion_id = ?`,
    )
    .bind(operacionId)
    .first<FilaVivo>();
}

function leerPrecios(json: string): PreciosPorHoras | null {
  try {
    const p = JSON.parse(json) as PreciosPorHoras;
    return p?.dia && p.noche ? p : null;
  } catch {
    console.error('por horas: precios dañados');
    return null;
  }
}

function leerDetalle(json: string): HoraCobrada[] {
  try {
    const d = JSON.parse(json) as unknown;
    return Array.isArray(d) ? (d as HoraCobrada[]) : [];
  } catch {
    console.error('por horas: detalle dañado');
    return [];
  }
}

/** El reloj: arranca al subir el cliente o a los `espera_min` de la llegada (nunca en el futuro). */
function inicioDe(f: FilaVivo, ahora: Date): Date | null {
  const i = inicioDelReloj({
    llegoEn: fecha(f.llego_en),
    iniciadoEn: fecha(f.iniciado_en),
    esperaMin: Number(f.espera_min),
  });
  return i && i.getTime() <= ahora.getTime() ? i : null;
}

/** Lo que cuesta la hora siguiente: empieza donde termina lo pagado (o, sin reloj, desde ahora). */
function horaSiguiente(f: FilaVivo, inicio: Date | null, ahora: Date) {
  const precios = leerPrecios(f.precios_json);
  const total = Number(f.horas) + Number(f.horas_agregadas);
  if (!precios || total >= Number(f.horas_max)) return null;
  const [h] = horasCobradas({
    inicio: inicio ?? ahora,
    horas: 1,
    desde: total,
    zonaHoraria: f.zona_horaria ?? 'UTC',
    precios,
    tarifa: { nocheDesdeH: Number(f.noche_desde_h), nocheHastaH: Number(f.noche_hasta_h) },
  });
  return h ?? null;
}

/** El cargo por el tiempo pasado de la cortesía, a la hora de la franja en que terminó lo pagado. */
function extraDe(f: FilaVivo, inicio: Date | null, hasta: Date) {
  const precios = leerPrecios(f.precios_json);
  const total = Number(f.horas) + Number(f.horas_agregadas);
  if (!inicio || !precios) return { minutos: 0, conductor: 0, cliente: 0 };
  const fin = new Date(inicio.getTime() + total * 3_600_000);
  const pasadoS = Math.max(0, Math.floor((hasta.getTime() - fin.getTime()) / 1000));
  const franja: FranjaPorHoras = franjaDe(fin, f.zona_horaria ?? 'UTC', {
    nocheDesdeH: Number(f.noche_desde_h),
    nocheHastaH: Number(f.noche_hasta_h),
  });
  return cargoTiempoExtra({
    pasadoS,
    cortesiaMin: Number(f.cortesia_min),
    precioHora: precioDeFranja(precios, franja),
  });
}

/** El servicio por horas de un viaje, como lo ven el cliente y el conductor (null si no es por horas). */
export async function servicioPorHorasVivo(
  db: D1Database,
  operacionId: string,
  ahora: Date = new Date(),
): Promise<ServicioPorHorasVivo | null> {
  const f = await leerVivo(db, operacionId);
  if (!f) return null;
  // Terminado: el reloj se queda donde terminó (y el cargo, el que se cobró).
  const hasta = fecha(f.terminado_en) ?? ahora;
  const inicio = inicioDe(f, hasta);
  const total = Number(f.horas) + Number(f.horas_agregadas);
  const siguiente = f.terminado_en ? null : horaSiguiente(f, inicio, hasta);
  return {
    horas: Number(f.horas),
    horasAgregadas: Number(f.horas_agregadas),
    horasTotales: total,
    horasMax: Number(f.horas_max),
    moneda: f.moneda ?? 'USD',
    reloj: estadoDelReloj({
      ahora: hasta,
      inicio,
      horasTotales: total,
      avisoMin: Number(f.aviso_min),
      cortesiaMin: Number(f.cortesia_min),
    }),
    agregarHora: siguiente
      ? { conductor: siguiente.conductor, cliente: siguiente.cliente, franja: siguiente.franja }
      : null,
    extra: f.terminado_en
      ? {
          minutos: Number(f.extra_minutos),
          conductor: Number(f.extra_conductor),
          cliente: Number(f.extra_cliente),
        }
      : extraDe(f, inicio, hasta),
    cortesiaMin: Number(f.cortesia_min),
    avisoMin: Number(f.aviso_min),
    cobradoAlSubir: f.total_al_subir == null ? null : Number(f.total_al_subir),
  };
}

/**
 * C-POR-HORAS: el conductor cobró en mano al subir (efectivo o pago móvil): se guarda el total cerrado
 * de ese momento. Una sola vez (la primera). Desde ahí lo que cobra en mano es solo lo que se sume.
 */
export async function anotarCobradoAlSubir(db: D1Database, operacionId: string): Promise<void> {
  await db
    .prepare(
      `UPDATE viajes_por_horas SET total_al_subir = (
         SELECT q.total FROM viajes v JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
          WHERE v.operacion_id = ?1)
        WHERE operacion_id = ?1 AND total_al_subir IS NULL`,
    )
    .bind(operacionId)
    .run();
}

/** C-POR-HORAS: el total que ya se cobró en mano al subir (null: viaje de siempre o no se cobró). */
export async function totalCobradoAlSubir(
  db: D1Database,
  operacionId: string,
): Promise<number | null> {
  const f = await db
    .prepare('SELECT total_al_subir FROM viajes_por_horas WHERE operacion_id = ?')
    .bind(operacionId)
    .first<{ total_al_subir: number | null }>();
  return f?.total_al_subir == null ? null : Number(f.total_al_subir);
}

/** ¿Este viaje es por horas? (una lectura por índice). */
export async function esPorHoras(db: D1Database, operacionId: string): Promise<boolean> {
  return Boolean(
    await db
      .prepare('SELECT 1 FROM viajes_por_horas WHERE operacion_id = ?')
      .bind(operacionId)
      .first(),
  );
}

/**
 * «Agregar 1 hora» desde el viaje, con el precio que el cliente vio. Sube el total cerrado del viaje
 * (la cotización), deja el cambio en `cambios_viaje` (tipo «por_horas») y pone al día la comisión
 * apartada del conductor. Todo cuelga del cambio: si algo se movió entre medio, no pasa nada.
 * Con Saldo Divoox, el saldo apartado al pedir no crece: la hora agregada se paga en mano.
 */
export async function agregarHora(
  db: D1Database,
  p: { operacionId: string; clienteId: string; totalVisto?: number | null; ahora?: Date },
) {
  const ahora = p.ahora ?? new Date();
  const v = await db
    .prepare(
      `SELECT o.cliente_id, o.conductor_id, o.servicio_id, o.zona_id, z.pais, v.estado, v.cotizacion_id,
              q.total, q.desglose_json, q.moneda
         FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
         JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
         LEFT JOIN zonas z ON z.id = o.zona_id WHERE o.id = ?`,
    )
    .bind(p.operacionId)
    .first<{
      cliente_id: string;
      conductor_id: string | null;
      servicio_id: string;
      zona_id: string;
      pais: string | null;
      estado: string;
      cotizacion_id: string;
      total: number;
      desglose_json: string;
      moneda: string;
    }>();
  if (!v || v.cliente_id !== p.clienteId)
    throw new ErrorDatos('Ese viaje no existe.', undefined, 404);
  const f = await leerVivo(db, p.operacionId);
  if (!f) throw new ErrorDatos('Este viaje no es por horas.', 'porHoras', 409);
  if (!['asignado', 'conductor_llego', 'en_curso'].includes(v.estado))
    throw new ErrorDatos('Este servicio ya terminó.', 'porHoras', 409);
  const inicio = inicioDe(f, ahora);
  const hora = horaSiguiente(f, inicio, ahora);
  if (!hora)
    throw new ErrorDatos(
      `Ya tienes el máximo de ${f.horas_max} horas en este servicio.`,
      'porHoras',
      409,
    );
  const totalAntes = Number(v.total);
  const totalDespues = totalAntes + hora.cliente;
  if (p.totalVisto != null && p.totalVisto !== totalDespues)
    throw new ErrorDatos(
      'El precio de la hora cambió. Revísalo y confirma otra vez.',
      'totalVisto',
      409,
    );
  let desglose: DesgloseViaje;
  try {
    desglose = JSON.parse(v.desglose_json) as DesgloseViaje;
  } catch {
    throw new ErrorDatos('No pudimos leer el precio del viaje. Escríbenos.', undefined, 409);
  }
  const detalle = [...leerDetalle(f.detalle_json), hora];
  const conductor = Number(desglose.precioViaje ?? 0) + hora.conductor;
  const nuevo: DesgloseViaje = {
    ...desglose,
    tiempo: conductor,
    precioViaje: conductor,
    tarifaServicio: totalDespues - conductor,
    total: totalDespues,
    ...(desglose.porHoras
      ? {
          porHoras: {
            ...desglose.porHoras,
            detalle,
            conductor,
            cliente: totalDespues,
          },
        }
      : {}),
  };
  const cambioId = nuevoId();
  const hecho = 'EXISTS (SELECT 1 FROM cambios_viaje WHERE id = ?)';
  await db.batch([
    // Nace solo si nada se movió: mismo total, mismas horas y el viaje sigue activo.
    db
      .prepare(
        `INSERT INTO cambios_viaje (id, operacion_id, actor, actor_id, total_antes, total_despues, tipo)
         SELECT ?1, ?2, 'cliente', ?3, ?4, ?5, 'por_horas'
          WHERE EXISTS (SELECT 1 FROM cotizaciones_viaje q JOIN viajes w ON w.cotizacion_id = q.id
                         WHERE q.id = ?6 AND q.total = ?4 AND w.operacion_id = ?2
                           AND w.estado IN ('asignado', 'conductor_llego', 'en_curso'))
            AND EXISTS (SELECT 1 FROM viajes_por_horas WHERE operacion_id = ?2 AND horas_agregadas = ?7
                         AND horas + horas_agregadas < horas_max)`,
      )
      .bind(
        cambioId,
        p.operacionId,
        p.clienteId,
        totalAntes,
        totalDespues,
        v.cotizacion_id,
        Number(f.horas_agregadas),
      ),
    db
      .prepare(
        `UPDATE viajes_por_horas SET horas_agregadas = horas_agregadas + 1, detalle_json = ?, aviso_enviado_en = NULL
          WHERE operacion_id = ? AND ${hecho}`,
      )
      .bind(JSON.stringify(detalle), p.operacionId, cambioId),
    db
      .prepare(
        `UPDATE cotizaciones_viaje SET total = ?, desglose_json = ? WHERE id = ? AND ${hecho}`,
      )
      .bind(totalDespues, JSON.stringify(nuevo), v.cotizacion_id, cambioId),
  ]);
  if (!(await db.prepare('SELECT 1 FROM cambios_viaje WHERE id = ?').bind(cambioId).first()))
    throw new ErrorDatos(
      'El servicio cambió mientras lo calculábamos. Vuelve a intentarlo.',
      undefined,
      409,
    );
  // La comisión apartada del conductor se pone al día con el precio nuevo (nunca frena el cambio).
  if (v.conductor_id && v.pais)
    await reajustarReservaViaje(db, {
      servicio: servicioFinancieroViaje(v.servicio_id),
      pais: v.pais,
      ciudad: v.zona_id,
      moneda: v.moneda,
      operacionId: p.operacionId,
      conductorId: v.conductor_id,
      valor: conductor,
      cambioId,
    }).catch((e: unknown) => console.error('por horas: reajuste de la comisión', p.operacionId, e));
  return {
    hora,
    totalNuevo: totalDespues,
    horasTotales: Number(f.horas) + Number(f.horas_agregadas) + 1,
    conductorId: v.conductor_id,
  };
}

/**
 * Al terminar: el tiempo pasado de la cortesía se cobra por minuto. Queda guardado (una vez) y la
 * comisión apartada se pone al día con lo que suma. Devuelve lo que paga el cliente de más (o 0).
 * Si termina antes, no se descuenta nada: se cobran las horas pedidas.
 */
export async function cerrarTiempoExtra(
  db: D1Database,
  p: { operacionId: string; conductorId: string; ahora?: Date },
): Promise<number> {
  const f = await leerVivo(db, p.operacionId);
  if (!f) return 0;
  const hasta = fecha(f.terminado_en) ?? p.ahora ?? new Date();
  const extra = extraDe(f, inicioDe(f, hasta), hasta);
  if (extra.cliente <= 0) return Number(f.extra_cliente);
  const r = await db
    .prepare(
      `UPDATE viajes_por_horas SET extra_minutos = ?, extra_cliente = ?, extra_conductor = ?
        WHERE operacion_id = ? AND extra_cliente = 0`,
    )
    .bind(extra.minutos, extra.cliente, extra.conductor, p.operacionId)
    .run();
  if (r.meta.changes) {
    const o = await db
      .prepare(
        `SELECT o.servicio_id, o.zona_id, z.pais, q.moneda,
                CAST(json_extract(q.desglose_json, '$.precioViaje') AS INTEGER) AS precio
           FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
           JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
           LEFT JOIN zonas z ON z.id = o.zona_id WHERE o.id = ?`,
      )
      .bind(p.operacionId)
      .first<{
        servicio_id: string;
        zona_id: string;
        pais: string | null;
        moneda: string;
        precio: number;
      }>();
    if (o?.pais)
      await reajustarReservaViaje(db, {
        servicio: servicioFinancieroViaje(o.servicio_id),
        pais: o.pais,
        ciudad: o.zona_id,
        moneda: o.moneda,
        operacionId: p.operacionId,
        conductorId: p.conductorId,
        valor: Number(o.precio) + extra.conductor,
        cambioId: `extra-${p.operacionId}`,
      }).catch((e: unknown) =>
        console.error('por horas: comisión del tiempo extra', p.operacionId, e),
      );
  }
  return extra.cliente;
}

/**
 * La recogida y las paradas de un servicio por horas quedan dentro de la ciudad: «Fuera de la ciudad
 * no entra» (kilómetros sin límite dentro).
 */
export async function exigirDentroDeLaCiudad(
  zonaDe: (p: { lat: number; lng: number }) => Promise<{ id: string } | null>,
  zonaId: string,
  puntos: readonly { lat: number; lng: number }[],
): Promise<void> {
  for (const pt of puntos) {
    const z = await zonaDe(pt);
    if (z?.id !== zonaId)
      throw new ErrorDatos(
        'El servicio por horas es dentro de la ciudad. Elige paradas dentro de tu ciudad.',
        'paradas',
        422,
      );
  }
}

/**
 * C-POR-HORAS + C-REGALO-VIAJE-REAL: lo mínimo de un servicio por horas real para que el saldo o el
 * regalo se le acrediten al conductor sin revisión (cotizado contra esto: la mitad en recorrido y el
 * 40 % en tiempo, como un viaje). Menos que eso queda en revisión del equipo; nunca frena el viaje.
 */
/**
 * C-POR-HORAS: paradas de un servicio por horas, contando las ya hechas. «Sin límite» dentro de la
 * ciudad para cualquier uso real (un recorrido de ocho horas); el tope solo frena el abuso.
 */
export const PARADAS_MAXIMAS_POR_HORAS = 30;
/** C-POR-HORAS: cambios de paradas que puede hacer el cliente en un servicio por horas. */
export const CAMBIOS_PARADAS_POR_HORAS = 40;

export const UMBRALES_POR_HORAS = { distanciaM: 1_000, duracionS: 600 } as const;

// ---------------------------------------------------------------- versión de Driver

/**
 * Un servicio por horas solo se le ofrece a un conductor cuya app lo sabe mostrar (reloj y «Ganas X
 * por N horas»): la app nueva lo declara con la cabecera `x-funciones: por-horas` al pedir sus ofertas
 * y queda anotado UNA vez. Las apps de antes nunca lo reciben.
 */
export const FUNCION_POR_HORAS = FUNCION_DRIVER_POR_HORAS;
const declarados = new Set<string>();

export async function anotarFuncionesDriver(
  db: D1Database,
  conductorId: string,
  cabecera: string | undefined,
): Promise<void> {
  if (!(cabecera ?? '').split(',').some((x) => x.trim() === FUNCION_POR_HORAS)) return;
  if (declarados.has(conductorId)) return;
  await db
    .prepare('INSERT OR IGNORE INTO conductores_funciones (conductor_id, funcion) VALUES (?, ?)')
    .bind(conductorId, FUNCION_POR_HORAS)
    .run();
  declarados.add(conductorId);
}

/** De estos conductores, los que tienen la app que sabe mostrar el servicio por horas. */
export async function conductoresConPorHoras(
  db: D1Database,
  ids: readonly string[],
): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const { results } = await db
    .prepare(
      `SELECT conductor_id FROM conductores_funciones WHERE funcion = ? AND conductor_id IN (${ids.map(() => '?').join(',')})`,
    )
    .bind(FUNCION_POR_HORAS, ...ids)
    .all<{ conductor_id: string }>();
  return new Set(results.map((r) => r.conductor_id));
}

// ---------------------------------------------------------------- aviso de los 15 minutos

/**
 * Cada vuelta del reloj: los servicios por horas en curso a los que les quedan `aviso_min` minutos (o
 * menos) y todavía no se avisó, reciben el aviso (cliente y conductor), una vez por final (al agregar
 * una hora se vuelve a avisar con el final nuevo). Sin nada por avisar, una lectura del índice.
 */
export async function avisarPorHorasPorTerminar(
  env: Env,
  db: D1Database,
  ahora: Date = new Date(),
): Promise<number> {
  const { results } = await db
    .prepare(
      `SELECT ph.operacion_id, o.cliente_id, o.conductor_id FROM viajes_por_horas ph
         JOIN viajes v ON v.operacion_id = ph.operacion_id JOIN operaciones o ON o.id = ph.operacion_id
        WHERE ph.aviso_enviado_en IS NULL AND v.estado IN ('conductor_llego', 'en_curso') LIMIT 50`,
    )
    .all<{ operacion_id: string; cliente_id: string; conductor_id: string | null }>();
  let n = 0;
  for (const r of results) {
    const vivo = await servicioPorHorasVivo(db, r.operacion_id, ahora);
    if (!vivo?.reloj.porTerminar) continue;
    const marcado = await db
      .prepare(
        "UPDATE viajes_por_horas SET aviso_enviado_en = datetime('now') WHERE operacion_id = ? AND aviso_enviado_en IS NULL",
      )
      .bind(r.operacion_id)
      .run();
    if (!marcado.meta.changes) continue;
    n++;
    const min = Math.max(1, Math.ceil(vivo.reloj.restanteS / 60));
    const precio = vivo.agregarHora
      ? (i: 'es' | 'en') => formatearMonto(vivo.agregarHora?.cliente ?? 0, vivo.moneda, i)
      : null;
    await notificar(env, db, { id: r.cliente_id, app: 'cliente' }, (i) => ({
      titulo: i === 'en' ? `${min} minutes left` : `Te quedan ${min} minutos`,
      cuerpo: precio
        ? i === 'en'
          ? `Need more time? Add 1 hour for ${precio('en')} from the trip.`
          : `¿Necesitas más tiempo? Agrega 1 hora por ${precio('es')} desde el viaje.`
        : i === 'en'
          ? 'Your hourly service is about to end.'
          : 'Tu servicio por horas está por terminar.',
      datos: { tipo: 'viaje', viajeId: r.operacion_id },
    })).catch((e: unknown) => console.error('por horas: aviso al cliente', e));
    if (r.conductor_id)
      await notificar(env, db, { id: r.conductor_id, app: 'repartidor' }, (i) => ({
        titulo: i === 'en' ? `${min} minutes left` : `Quedan ${min} minutos`,
        cuerpo:
          i === 'en'
            ? 'The hourly service is about to end. The rider can add 1 more hour.'
            : 'El servicio por horas está por terminar. El cliente puede agregar 1 hora más.',
        datos: { tipo: 'viaje', viajeId: r.operacion_id },
      })).catch((e: unknown) => console.error('por horas: aviso al conductor', e));
  }
  return n;
}

export const TAREA_POR_HORAS = {
  nombre: 'por_horas_aviso',
  critica: false,
  // Hasta 50 servicios en curso por vuelta, una marca cada uno.
  escriturasEsperadas: 50,
  correr: (env: Env, db: D1Database) => avisarPorHorasPorTerminar(env, db),
};

// ---------------------------------------------------------------- panel

export const REGLAS_POR_HORAS = TARIFA_POR_HORAS_REGLAS;

/**
 * El panel: guarda la tarifa por horas de una ciudad y vehículo (crea la fila si no existe). Lo de
 * antes y lo de después quedan en `auditoria_admin`. Los precios en centavos de lo que recibe el
 * conductor; nunca más del techo del código ni más horas que el techo (8).
 */
export async function guardarTarifaPorHoras(
  db: D1Database,
  adminId: string,
  zonaId: string,
  servicio: ServicioPorHoras,
  d: {
    activo: boolean;
    gananciaDia: number;
    gananciaNoche: number;
    nocheDesdeH: number;
    nocheHastaH: number;
    horasMax: number;
    cortesiaMin: number;
    avisoMin: number;
    esperaMin: number;
  },
): Promise<TarifaPorHoras | null> {
  const zona = await db
    .prepare('SELECT id, moneda FROM zonas WHERE id = ?')
    .bind(zonaId)
    .first<{ id: string; moneda: string }>();
  if (!zona) throw new ErrorDatos('Esa ciudad no existe.', 'zona', 404);
  for (const g of [d.gananciaDia, d.gananciaNoche])
    if (!Number.isInteger(g) || g <= 0 || g > LIMITES_POR_HORAS.gananciaHoraTecho)
      throw new ErrorDatos('Revisa lo que recibe el conductor por hora.', 'ganancia', 422);
  if (d.horasMax < 1 || d.horasMax > LIMITES_POR_HORAS.horasMaxTecho)
    throw new ErrorDatos('Las horas van de 1 a 8.', 'horasMax', 422);
  const antes = await tarifaPorHoras(db, zonaId, servicio);
  await db.batch([
    db
      .prepare(
        `INSERT INTO tarifas_por_horas (zona_id, servicio_id, activo, moneda, ganancia_dia, ganancia_noche,
           noche_desde_h, noche_hasta_h, horas_max, cortesia_min, aviso_min, espera_min, actualizado_por, actualizado_en)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, datetime('now'))
         ON CONFLICT(zona_id, servicio_id) DO UPDATE SET activo = ?3, ganancia_dia = ?5, ganancia_noche = ?6,
           noche_desde_h = ?7, noche_hasta_h = ?8, horas_max = ?9, cortesia_min = ?10, aviso_min = ?11,
           espera_min = ?12, actualizado_por = ?13, actualizado_en = datetime('now')`,
      )
      .bind(
        zonaId,
        servicio,
        d.activo ? 1 : 0,
        antes?.moneda ?? zona.moneda,
        d.gananciaDia,
        d.gananciaNoche,
        d.nocheDesdeH,
        d.nocheHastaH,
        d.horasMax,
        d.cortesiaMin,
        d.avisoMin,
        d.esperaMin,
        adminId,
      ),
    db
      .prepare(
        "INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, 'tarifa_por_horas', ?, ?, ?)",
      )
      .bind(
        adminId,
        `${zonaId}:${servicio}`,
        antes ? JSON.stringify(antes) : null,
        JSON.stringify(d),
      ),
  ]);
  return tarifaPorHoras(db, zonaId, servicio);
}

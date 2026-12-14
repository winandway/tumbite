import {
  MARGEN_ESPERA_LLEGADA,
  MONEDA_PUNTOS_ESPERA,
  PRESUPUESTO_ESPERA,
  type PuntosEsperaDelViaje,
  REGLA_ESPERA_PUNTOS,
  type ReglaEsperaPuntos,
  puntosParaElServicio,
} from '@tumbite/compartido';

/**
 * C-ESPERA-PUNTOS (13 dic 2026, Richard; candados de Gerencia) — los viajes de personas en dólares con
 * la línea «Servicio Divoox» (Venezuela hoy). El libro `espera_puntos` es la ÚNICA verdad: el saldo es
 * la suma de sus filas y cada fila lleva una referencia única (ganar, usar o devolver dos veces es
 * imposible, aunque el reloj, la app y el cierre del viaje lo intenten a la vez).
 *
 * - GANAR: al terminar el viaje. La espera va desde que el conductor ACEPTA hasta que LLEGA (decisión
 *   final de Richard, 14 dic 2026: buscar conductor no cuenta), con el tope de la llegada estimada y la
 *   regla con que NACIÓ el viaje (`espera_puntos_regla_viaje`, C-ESPERA-PUNTOS-PROMO). Solo si el
 *   conductor marcó «Llegué» con el GPS en el punto (`llegadas_viaje.lejos = 0`) y sin pasar del
 *   presupuesto del mes de su ciudad (C-COBRA-PRESUPUESTO). Cada fila «ganados» guarda lo que valen
 *   esos puntos (un punto es un minuto pagado). Un viaje que no terminó no da nada.
 * - USAR: al pedir el viaje siguiente, los puntos pagan hasta el 100 % del «Servicio Divoox» (la parte
 *   de Divoox: el conductor cobra completo, nunca se toca su precio). Se apartan en la misma sentencia
 *   que comprueba que alcanzan.
 * - DEVOLVER: si el viaje que los usó no se hizo (cancelado, sin conductor, no se presentó o no llegó a
 *   nacer), vuelven enteros.
 *
 * La comisión que paga el conductor baja en lo que pagaron los puntos (`finanzas/conductor.ts`): así lo
 * que cobra en mano (rebajado) menos lo que entrega a Divoox (rebajado igual) es su precio completo.
 */

const M = MARGEN_ESPERA_LLEGADA;

/** Desde cuándo cuentan las esperas (el día que Richard aprobó la regla). */
export const ESPERA_PUNTOS_DESDE = '2026-12-13 00:00:00';

/** Lo que paga un viaje con puntos, guardado en su cotización (0 si no usó). */
export const SQL_PUNTOS_ESPERA_MONTO =
  "COALESCE(CAST(json_extract(q.desglose_json, '$.puntosEspera.monto') AS INTEGER), 0)";

/**
 * El viaje gana puntos si es de personas (no un envío), para ahora (no programado), en dólares y con
 * «Servicio Divoox» (el que paga el pasajero, aunque los puntos lo hayan cubierto).
 */
const SQL_VIAJE_CON_PUNTOS = `q.moneda = '${MONEDA_PUNTOS_ESPERA}'
  AND v.programado_para IS NULL
  AND o.tipo_operacion = 'viaje_pasajero'
  AND COALESCE(CAST(json_extract(q.desglose_json, '$.puntosEspera.servicio') AS INTEGER),
               CAST(json_extract(q.desglose_json, '$.tarifaServicio') AS INTEGER), 0) > 0`;

/**
 * C-COBRA-POR-ESPERAR (14 dic 2026): la llegada estimada del conductor que aceptó, en segundos, con la
 * misma cuenta que `segundosPorKm` (km a la recogida al ofrecérselo × factor de calle ÷ velocidad de la
 * tarifa del viaje, al menos un minuto). NULL si no se guardó a cuántos km estaba.
 */
const SQL_ETA_LLEGADA = `(SELECT CASE WHEN oo.km IS NULL THEN NULL ELSE
      MAX(60, CAST(ROUND((MAX(0, oo.km) * COALESCE(json_extract(q.tarifa_json, '$.factorCallePb'), 13000) / 10000.0)
        / MAX(1, COALESCE(json_extract(q.tarifa_json, '$.velocidadKmh'), 24)) * 3600) AS INTEGER)) END
    FROM ofertas_operacion oo
   WHERE oo.operacion_id = o.id AND oo.conductor_id = o.conductor_id AND oo.estado = 'aceptada')`;

/** El tope de la espera que cuenta (`topeEsperaLlegada`): la estimación × 1,5, y al menos + 3 min. */
const sqlTopeEspera = (eta: string) =>
  `(CASE WHEN ${eta} IS NULL THEN MAX(CAST(ROUND(${M.sinEstimacionS} * ${M.factorPb} / 10000.0) AS INTEGER), ${M.sinEstimacionS} + ${M.minimoS})
         ELSE MAX(CAST(ROUND(${eta} * ${M.factorPb} / 10000.0) AS INTEGER), ${eta} + ${M.minimoS}) END)`;

/**
 * C-COBRA-POR-ESPERAR (14 dic 2026, orden de Richard): los segundos que cuentan de la espera del
 * pasajero, desde que el conductor ACEPTA hasta que LLEGA (o arranca, si no marcó la llegada), con el
 * tope. `hasta` es el final de la espera (el momento de llegar, o «ahora» mientras viene en camino).
 * Antes contaba la búsqueda de conductor: eso está mal y ya no cuenta.
 */
const sqlSegundosEspera = (hasta: string) => `MIN(
    CAST(ROUND((julianday(${hasta}) - julianday(v.asignado_en)) * 86400) AS INTEGER),
    ${sqlTopeEspera(SQL_ETA_LLEGADA)})`;
const SQL_SEGUNDOS_ESPERA = sqlSegundosEspera('COALESCE(v.llego_en, v.iniciado_en)');

/** Cada valor de la regla del viaje, o el de fábrica si el viaje nació antes de guardarla. */
const rv = (col: string, fabrica: number) => `COALESCE(r.${col}, ${fabrica})`;
const F = REGLA_ESPERA_PUNTOS;
const R_ACTIVA = rv('activa', F.activa ? 1 : 0);
const R_SIN = rv('minutos_sin_puntos', F.minutosSinPuntos);
const R_PPM = rv('puntos_por_minuto', F.puntosPorMinuto);
const R_PU = rv('puntos_unidad', F.puntosUnidad);
const R_CU = rv('centavos_unidad', F.centavosUnidad);
const R_TOPE = rv('tope', F.tope);

/** Los puntos de esa espera, en SQL (la misma regla que `puntosPorEspera`, con la del viaje). */
const sqlPuntosDe = (s: string) =>
  `CASE WHEN ${R_ACTIVA} = 1 AND ${s} >= ${R_SIN} * 60
        THEN MIN(${R_TOPE}, ((${s} - ${R_SIN} * 60) / 60) * ${R_PPM}) ELSE 0 END`;

/** El valor del saldo en centavos: lo ganado vale lo que valía; lo usado resta; lo devuelto suma. */
const SQL_VALOR = "SUM(CASE WHEN tipo = 'usados' THEN -monto_centavos ELSE monto_centavos END)";

const nuevoIdMov = () => crypto.randomUUID();

/**
 * C-COBRA-POR-ESPERAR: el conductor marcó «Llegué» con el GPS en el punto de recogida (a 300 m o menos,
 * C-LLEGUE-LEJOS). Sin esa prueba (lejos, sin señal o arrancó con el PIN sin marcar «Llegué») la espera
 * no paga: así se paga solo la espera de un conductor que de verdad venía y llegó.
 */
const SQL_LLEGO_CON_GPS =
  'EXISTS (SELECT 1 FROM llegadas_viaje l WHERE l.operacion_id = o.id AND l.lejos = 0)';

/** Lo que una ciudad dejó de «Servicio Divoox» (centavos de dólar) en viajes terminados entre dos fechas. */
async function servicioCobrado(db: D1Database, zonaId: string, desde: string, hasta: string) {
  const f = await db
    .prepare(
      `SELECT COALESCE(SUM(MAX(0, COALESCE(CAST(json_extract(q.desglose_json, '$.tarifaServicio') AS INTEGER), 0))), 0) AS c
         FROM viajes v JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
        WHERE q.zona_id = ? AND q.moneda = '${MONEDA_PUNTOS_ESPERA}' AND v.estado = 'terminado'
          AND v.terminado_en >= ? AND v.terminado_en < ?`,
    )
    .bind(zonaId, desde, hasta)
    .first<{ c: number }>();
  return Math.max(0, Number(f?.c ?? 0));
}

export type EstadoPresupuestoEspera = 'normal' | 'poco' | 'agotada' | 'sin';

/**
 * C-COBRA-PRESUPUESTO (14 dic 2026, decisión final de Richard): lo que «Cobra por esperar» puede pagar
 * en una ciudad en un mes (`mes` = 'AAAA-MM', el del final del viaje): el 50 % del «Servicio Divoox»
 * que la ciudad dejó el mes anterior; el primer mes de la promoción en la ciudad, el de los últimos 30
 * días. Lo usado es lo ganado por los viajes de esa ciudad que terminaron ese mes. «sin»: la ciudad no
 * dejó servicio (no hay de dónde pagar: no se muestra la tarjeta).
 */
export async function presupuestoEspera(
  db: D1Database,
  zonaId: string,
  mes: string,
): Promise<{
  topeCentavos: number;
  usadoCentavos: number;
  restante: number;
  estado: EstadoPresupuestoEspera;
}> {
  const inicio = `${/^\d{4}-\d{2}$/.test(mes) ? mes : new Date().toISOString().slice(0, 7)}-01 00:00:00`;
  const fechas = await db
    .prepare(
      `SELECT datetime(?1, '-1 month') AS antes, datetime(?1, '+1 month') AS fin,
              datetime('now', '-${PRESUPUESTO_ESPERA.diasPrimerMes} days') AS hace, datetime('now') AS ahora,
              NOT EXISTS (SELECT 1 FROM espera_puntos_regla_viaje r
                            JOIN viajes v ON v.operacion_id = r.operacion_id
                            JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
                           WHERE q.zona_id = ?2 AND r.creado_en < ?1) AS primero`,
    )
    .bind(inicio, zonaId)
    .first<{ antes: string; fin: string; hace: string; ahora: string; primero: number }>();
  if (!fechas) return { topeCentavos: 0, usadoCentavos: 0, restante: 0, estado: 'sin' };
  const base =
    Number(fechas.primero) === 1
      ? await servicioCobrado(db, zonaId, fechas.hace, fechas.ahora)
      : await servicioCobrado(db, zonaId, fechas.antes, inicio);
  const topeCentavos = Math.floor((base * PRESUPUESTO_ESPERA.porcentajePb) / 10_000);
  const u = await db
    .prepare(
      `SELECT COALESCE(SUM(e.monto_centavos), 0) AS c
         FROM espera_puntos e
         JOIN viajes v ON v.operacion_id = e.operacion_id
         JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
        WHERE e.tipo = 'ganados' AND q.zona_id = ? AND v.terminado_en >= ? AND v.terminado_en < ?`,
    )
    .bind(zonaId, inicio, fechas.fin)
    .first<{ c: number }>();
  const usadoCentavos = Math.max(0, Number(u?.c ?? 0));
  const restante = Math.max(0, topeCentavos - usadoCentavos);
  const estado: EstadoPresupuestoEspera =
    topeCentavos <= 0
      ? 'sin'
      : restante <= 0
        ? 'agotada'
        : restante * 10_000 < topeCentavos * PRESUPUESTO_ESPERA.avisoPocoPb
          ? 'poco'
          : 'normal';
  return { topeCentavos, usadoCentavos, restante, estado };
}

/**
 * Pone el libro de la persona al día:
 * 1. los puntos (minutos pagados) de cada viaje suyo que terminó, con el conductor llegado por GPS, y
 *    todavía no los tiene, sin pasar del presupuesto del mes de su ciudad (si queda poco, recibe hasta
 *    lo que queda; si no queda nada, ese viaje no suma);
 * 2. la devolución de lo usado en un viaje que no se hizo.
 * Cada fila lleva su referencia única: repetir no duplica nada.
 */
export async function conciliarPuntosEspera(db: D1Database, clienteId: string): Promise<void> {
  const { results: pendientes } = await db
    .prepare(
      `SELECT e.id, e.s, e.cu, e.pu, e.puntos, e.zona, e.mes
         FROM (SELECT o.id AS id, ${SQL_SEGUNDOS_ESPERA} AS s, ${R_CU} AS cu, MAX(1, ${R_PU}) AS pu,
                      ${sqlPuntosDe(SQL_SEGUNDOS_ESPERA)} AS puntos, q.zona_id AS zona,
                      strftime('%Y-%m', v.terminado_en) AS mes
                 FROM operaciones o
                 JOIN viajes v ON v.operacion_id = o.id
                 JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
                 LEFT JOIN espera_puntos_regla_viaje r ON r.operacion_id = o.id
                WHERE o.cliente_id = ?1 AND v.estado = 'terminado' AND o.creado_en >= ?2
                  AND ${SQL_VIAJE_CON_PUNTOS}
                  AND ${SQL_LLEGO_CON_GPS}
                  AND NOT EXISTS (SELECT 1 FROM espera_puntos x
                                   WHERE x.referencia = 'ganados:' || o.id)) e
        WHERE e.s IS NOT NULL AND e.puntos > 0
        ORDER BY e.mes LIMIT 50`,
    )
    .bind(clienteId, ESPERA_PUNTOS_DESDE)
    .all<{
      id: string;
      s: number;
      cu: number;
      pu: number;
      puntos: number;
      zona: string;
      mes: string;
    }>();
  const quedan = new Map<string, number>();
  const ganar: D1PreparedStatement[] = [];
  for (const p of pendientes) {
    const llave = `${p.zona}|${p.mes}`;
    if (!quedan.has(llave))
      quedan.set(llave, (await presupuestoEspera(db, p.zona, p.mes)).restante);
    const cu = Math.max(0, Number(p.cu));
    const pu = Math.max(1, Number(p.pu));
    const resta = quedan.get(llave) ?? 0;
    const alcanza = cu > 0 ? Math.floor((resta * pu) / cu) : 0;
    const puntos = Math.min(Number(p.puntos), alcanza);
    if (puntos <= 0) continue;
    const monto = Math.floor((puntos * cu) / pu);
    quedan.set(llave, resta - monto);
    ganar.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO espera_puntos (id, cliente_id, operacion_id, tipo, puntos, segundos, monto_centavos, moneda, referencia, motivo)
           VALUES (?, ?, ?, 'ganados', ?, ?, ?, '${MONEDA_PUNTOS_ESPERA}', 'ganados:' || ?, ?)`,
        )
        .bind(
          nuevoIdMov(),
          clienteId,
          p.id,
          puntos,
          Number(p.s),
          monto,
          p.id,
          puntos < Number(p.puntos)
            ? 'Espera a que llegara el conductor (hasta lo que quedaba del mes en su ciudad)'
            : 'Espera a que llegara el conductor',
        ),
    );
  }
  await db.batch([
    ...ganar,
    db
      .prepare(
        `INSERT OR IGNORE INTO espera_puntos (id, cliente_id, operacion_id, tipo, puntos, monto_centavos, moneda, referencia, motivo)
         SELECT lower(hex(randomblob(16))), u.cliente_id, u.operacion_id, 'devueltos', -u.puntos, u.monto_centavos, u.moneda,
                'devueltos:' || u.operacion_id,
                CASE WHEN o.id IS NULL THEN 'El viaje no llegó a pedirse' ELSE 'El viaje no se hizo' END
           FROM espera_puntos u
           LEFT JOIN operaciones o ON o.id = u.operacion_id
           LEFT JOIN viajes v ON v.operacion_id = u.operacion_id
          WHERE u.cliente_id = ?1 AND u.tipo = 'usados'
            AND NOT EXISTS (SELECT 1 FROM espera_puntos d WHERE d.referencia = 'devueltos:' || u.operacion_id)
            AND (o.estado_general IN ('cancelada', 'sin_conductor')
                 OR v.estado IN ('cancelado', 'no_show', 'sin_conductor')
                 OR (o.id IS NULL AND u.creado_en < datetime('now', '-10 minutes')))`,
      )
      .bind(clienteId),
  ]);
}

/** El saldo de una persona: sus puntos y lo que valen en centavos de dólar. */
export type SaldoPuntosEspera = { puntos: number; valor: number };

/** Los puntos que tiene la persona y lo que valen (con el libro al día). */
export async function saldoPuntosEspera(
  db: D1Database,
  clienteId: string,
): Promise<SaldoPuntosEspera> {
  await conciliarPuntosEspera(db, clienteId);
  const f = await db
    .prepare(
      `SELECT COALESCE(SUM(puntos), 0) AS n, COALESCE(${SQL_VALOR}, 0) AS v
         FROM espera_puntos WHERE cliente_id = ?`,
    )
    .bind(clienteId)
    .first<{ n: number; v: number }>();
  return { puntos: Math.max(0, Number(f?.n ?? 0)), valor: Math.max(0, Number(f?.v ?? 0)) };
}

/**
 * Cuánto del «Servicio Divoox» de una cotización pagan los puntos de la persona. Solo viajes en dólares
 * con servicio; nada si no tiene puntos. Los puntos ya ganados se usan aunque la promoción de su ciudad
 * esté apagada (se respetan siempre).
 */
export function usoDePuntos(
  saldo: SaldoPuntosEspera,
  servicio: number,
  moneda: string,
): PuntosEsperaDelViaje | null {
  if (moneda !== MONEDA_PUNTOS_ESPERA) return null;
  const u = puntosParaElServicio(saldo.puntos, saldo.valor, servicio);
  return u.puntos > 0 && u.monto > 0 ? { ...u, servicio } : null;
}

/**
 * Aparta los puntos que usa un viaje que se está pidiendo, en UNA sentencia que comprueba que
 * alcanzan (dos pedidos a la vez no gastan dos veces lo mismo). `false` = ya no alcanzan.
 */
export async function apartarPuntosEspera(
  db: D1Database,
  p: { clienteId: string; operacionId: string; uso: PuntosEsperaDelViaje },
): Promise<boolean> {
  await conciliarPuntosEspera(db, p.clienteId);
  const r = await db
    .prepare(
      `INSERT OR IGNORE INTO espera_puntos (id, cliente_id, operacion_id, tipo, puntos, monto_centavos, moneda, referencia, motivo)
       SELECT ?1, ?2, ?3, 'usados', ?4, ?5, '${MONEDA_PUNTOS_ESPERA}', 'usados:' || ?3, 'Pagan el Servicio Divoox'
        WHERE (SELECT COALESCE(SUM(puntos), 0) FROM espera_puntos WHERE cliente_id = ?2) >= ?6
          AND (SELECT COALESCE(${SQL_VALOR}, 0) FROM espera_puntos WHERE cliente_id = ?2) >= ?5`,
    )
    .bind(nuevoIdMov(), p.clienteId, p.operacionId, -p.uso.puntos, p.uso.monto, p.uso.puntos)
    .run();
  if ((r.meta?.changes ?? 0) > 0) return true;
  // Repetido (la misma petición dos veces): ya estaba apartado.
  const ya = await db
    .prepare("SELECT 1 FROM espera_puntos WHERE referencia = 'usados:' || ?")
    .bind(p.operacionId)
    .first();
  return Boolean(ya);
}

/** Devuelve los puntos de un viaje que no llegó a nacer (idempotente). */
export async function devolverPuntosEspera(
  db: D1Database,
  operacionId: string,
  motivo: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT OR IGNORE INTO espera_puntos (id, cliente_id, operacion_id, tipo, puntos, monto_centavos, moneda, referencia, motivo)
       SELECT ?1, cliente_id, operacion_id, 'devueltos', -puntos, monto_centavos, moneda, 'devueltos:' || operacion_id, ?3
         FROM espera_puntos WHERE referencia = 'usados:' || ?2`,
    )
    .bind(nuevoIdMov(), operacionId, motivo)
    .run();
}

/** Lo que pagaron los puntos en un viaje (0 si no usó), leído de su cotización. */
export async function puntosDeOperacion(db: D1Database, operacionId: string): Promise<number> {
  const f = await db
    .prepare(
      `SELECT ${SQL_PUNTOS_ESPERA_MONTO} AS m
         FROM viajes v JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id WHERE v.operacion_id = ?`,
    )
    .bind(operacionId)
    .first<{ m: number }>();
  return Math.max(0, Number(f?.m ?? 0));
}

/**
 * Lo que la app del pasajero necesita mientras su conductor va en camino: si este viaje gana puntos,
 * cuántos segundos de espera cuentan (desde que el conductor aceptó, contados por el servidor y no por
 * el reloj del teléfono) y hasta cuántos pueden contar (C-COBRA-POR-ESPERAR).
 */
export async function esperaDelViaje(
  db: D1Database,
  operacionId: string,
): Promise<{
  aplica: boolean;
  segundos: number;
  topeS: number;
  estado: string;
  /** La ciudad del viaje (para el presupuesto del mes, C-COBRA-PRESUPUESTO). */
  zona: string;
  regla: ReglaEsperaPuntos;
} | null> {
  const f = await db
    .prepare(
      `SELECT CASE WHEN v.asignado_en IS NULL THEN 0
                   ELSE MAX(0, ${sqlSegundosEspera("COALESCE(v.llego_en, v.iniciado_en, 'now')")}) END AS s,
              ${sqlTopeEspera(SQL_ETA_LLEGADA)} AS tope_s, v.estado AS estado, q.zona_id AS zona,
              (CASE WHEN ${SQL_VIAJE_CON_PUNTOS} AND ${R_ACTIVA} = 1 THEN 1 ELSE 0 END) AS aplica,
              ${R_ACTIVA} AS activa, ${R_SIN} AS sin, ${R_PPM} AS ppm, ${R_PU} AS pu, ${R_CU} AS cu,
              ${R_TOPE} AS tope
         FROM operaciones o
         JOIN viajes v ON v.operacion_id = o.id
         JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
         LEFT JOIN espera_puntos_regla_viaje r ON r.operacion_id = o.id
        WHERE o.id = ?`,
    )
    .bind(operacionId)
    .first<{
      s: number;
      tope_s: number;
      estado: string;
      zona: string;
      aplica: number;
      activa: number;
      sin: number;
      ppm: number;
      pu: number;
      cu: number;
      tope: number;
    }>();
  if (!f) return null;
  return {
    aplica: Number(f.aplica) === 1,
    segundos: Math.max(0, Number(f.s ?? 0)),
    topeS: Math.max(0, Number(f.tope_s ?? 0)),
    estado: String(f.estado),
    zona: String(f.zona),
    regla: {
      activa: Number(f.activa) === 1,
      minutosSinPuntos: Number(f.sin),
      puntosPorMinuto: Number(f.ppm),
      puntosUnidad: Number(f.pu),
      centavosUnidad: Number(f.cu),
      tope: Number(f.tope),
    },
  };
}

/**
 * C-COBRA-POR-ESPERAR (decisión final): lo GANADO en total por la persona (minutos pagados y lo que
 * valen), para el contador «Llevas 37 minutos = $0.74». Usar lo ganado no lo baja.
 */
export async function acumuladoEspera(
  db: D1Database,
  clienteId: string,
): Promise<{ minutos: number; centavos: number }> {
  const f = await db
    .prepare(
      `SELECT COALESCE(SUM(puntos), 0) AS m, COALESCE(SUM(monto_centavos), 0) AS c
         FROM espera_puntos WHERE cliente_id = ? AND tipo = 'ganados'`,
    )
    .bind(clienteId)
    .first<{ m: number; c: number }>();
  return { minutos: Math.max(0, Number(f?.m ?? 0)), centavos: Math.max(0, Number(f?.c ?? 0)) };
}

/** Los puntos que ganó un viaje (0 si ninguno), para decirlo al terminar. */
export async function puntosGanadosEn(db: D1Database, operacionId: string): Promise<number> {
  const f = await db
    .prepare("SELECT puntos FROM espera_puntos WHERE referencia = 'ganados:' || ?")
    .bind(operacionId)
    .first<{ puntos: number }>();
  return Math.max(0, Number(f?.puntos ?? 0));
}

export type MovimientoPuntosEspera = {
  id: string;
  operacionId: string | null;
  tipo: 'ganados' | 'usados' | 'devueltos';
  puntos: number;
  segundos: number | null;
  montoCentavos: number;
  motivo: string;
  creadoEn: string;
};

/** El saldo y los últimos movimientos de una persona (app y panel). */
export async function historialPuntosEspera(db: D1Database, clienteId: string, limite = 50) {
  const saldo = await saldoPuntosEspera(db, clienteId);
  const { results } = await db
    .prepare(
      `SELECT id, operacion_id, tipo, puntos, segundos, monto_centavos, motivo, creado_en
         FROM espera_puntos WHERE cliente_id = ? ORDER BY creado_en DESC, rowid DESC LIMIT ?`,
    )
    .bind(clienteId, Math.max(1, Math.min(200, limite)))
    .all<{
      id: string;
      operacion_id: string | null;
      tipo: MovimientoPuntosEspera['tipo'];
      puntos: number;
      segundos: number | null;
      monto_centavos: number;
      motivo: string;
      creado_en: string;
    }>();
  const totales = await db
    .prepare(
      `SELECT COALESCE(SUM(CASE WHEN tipo = 'ganados' THEN puntos END), 0) AS ganados,
              COALESCE(SUM(CASE WHEN tipo = 'ganados' THEN monto_centavos END), 0) AS ganados_c,
              COALESCE(-SUM(CASE WHEN tipo = 'usados' THEN puntos END), 0)
                - COALESCE(SUM(CASE WHEN tipo = 'devueltos' THEN puntos END), 0) AS usados
         FROM espera_puntos WHERE cliente_id = ?`,
    )
    .bind(clienteId)
    .first<{ ganados: number; ganados_c: number; usados: number }>();
  return {
    saldo: saldo.puntos,
    valorCentavos: saldo.valor,
    ganados: Number(totales?.ganados ?? 0),
    /** C-COBRA-DOLAR: lo ganado en total, en centavos (la tarjeta de cada dólar entero). */
    ganadosCentavos: Number(totales?.ganados_c ?? 0),
    usados: Math.max(0, Number(totales?.usados ?? 0)),
    movimientos: results.map((r): MovimientoPuntosEspera => ({
      id: r.id,
      operacionId: r.operacion_id,
      tipo: r.tipo,
      puntos: Number(r.puntos),
      segundos: r.segundos == null ? null : Number(r.segundos),
      montoCentavos: Number(r.monto_centavos),
      motivo: r.motivo,
      creadoEn: r.creado_en,
    })),
  };
}

/**
 * Canario (`/datos/salud`, pieza `esperaPuntos`): de las personas que movieron puntos el último día,
 * ninguna en negativo, ningún viaje con más de un «usados» sin su par, y ningún viaje que usó puntos
 * con una rebaja mayor que su servicio. Lee solo lo del último día.
 */
export async function saludEsperaPuntos(db: D1Database): Promise<'ok' | 'error'> {
  const negativo = await db
    .prepare(
      `SELECT cliente_id FROM espera_puntos
        WHERE cliente_id IN (SELECT cliente_id FROM espera_puntos WHERE creado_en > datetime('now', '-1 day'))
        GROUP BY cliente_id HAVING SUM(puntos) < 0 OR ${SQL_VALOR} < 0 LIMIT 1`,
    )
    .first();
  if (negativo) return 'error';
  const pasado = await db
    .prepare(
      `SELECT 1 FROM espera_puntos u
         JOIN viajes v ON v.operacion_id = u.operacion_id
         JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
        WHERE u.tipo = 'usados' AND u.creado_en > datetime('now', '-1 day')
          AND (${SQL_PUNTOS_ESPERA_MONTO} >
                 COALESCE(CAST(json_extract(q.desglose_json, '$.puntosEspera.servicio') AS INTEGER), 0)
               OR ${SQL_PUNTOS_ESPERA_MONTO} > u.monto_centavos)
        LIMIT 1`,
    )
    .first();
  return pasado ? 'error' : 'ok';
}

/* ───────── C-ESPERA-PUNTOS-PROMO: la promoción por país y por ciudad ───────── */

export type OrigenReglaEspera = 'ciudad' | 'pais' | 'fabrica';
type FilaPromo = {
  pais: string;
  ciudad: string;
  activa: number;
  minutos_sin_puntos: number;
  puntos_por_minuto: number;
  puntos_unidad: number;
  centavos_unidad: number;
  tope: number;
  cambiado_por: string | null;
  cambiado_en: string;
};
export const reglaDeFila = (f: FilaPromo): ReglaEsperaPuntos => ({
  activa: Number(f.activa) === 1,
  minutosSinPuntos: Number(f.minutos_sin_puntos),
  puntosPorMinuto: Number(f.puntos_por_minuto),
  puntosUnidad: Number(f.puntos_unidad),
  centavosUnidad: Number(f.centavos_unidad),
  tope: Number(f.tope),
});

/** La regla que rige hoy en una ciudad: la suya, si no la de su país, si no la de fábrica. */
export async function reglaEsperaDeZona(
  db: D1Database,
  zonaId: string,
): Promise<{ regla: ReglaEsperaPuntos; origen: OrigenReglaEspera }> {
  const f = await db
    .prepare(
      `SELECT p.* FROM zonas z
         JOIN espera_puntos_promo p ON p.pais = z.pais AND p.ciudad IN (z.id, '')
        WHERE z.id = ? ORDER BY p.ciudad DESC LIMIT 1`,
    )
    .bind(zonaId)
    .first<FilaPromo>();
  if (!f) return { regla: { ...REGLA_ESPERA_PUNTOS }, origen: 'fabrica' };
  return { regla: reglaDeFila(f), origen: f.ciudad ? 'ciudad' : 'pais' };
}

/**
 * Guarda la regla con que nace un viaje (una sola vez): los cambios de la promoción valen para las
 * esperas nuevas, nunca para un viaje que ya estaba buscando conductor.
 */
export async function fijarReglaDelViaje(
  db: D1Database,
  operacionId: string,
  zonaId: string,
): Promise<void> {
  const { regla: r, origen } = await reglaEsperaDeZona(db, zonaId);
  await db
    .prepare(
      `INSERT OR IGNORE INTO espera_puntos_regla_viaje
         (operacion_id, activa, minutos_sin_puntos, puntos_por_minuto, puntos_unidad, centavos_unidad, tope, origen)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      operacionId,
      r.activa ? 1 : 0,
      r.minutosSinPuntos,
      r.puntosPorMinuto,
      r.puntosUnidad,
      r.centavosUnidad,
      r.tope,
      origen,
    )
    .run();
}

/** Las reglas guardadas (país y ciudades) y el historial de cambios, para el panel. */
export async function promosEsperaPuntos(db: D1Database) {
  const [filas, zonas, hist] = await Promise.all([
    db
      .prepare('SELECT * FROM espera_puntos_promo ORDER BY pais, ciudad LIMIT 1000')
      .all<FilaPromo>(),
    db
      .prepare('SELECT id, nombre, pais FROM zonas ORDER BY pais, nombre LIMIT 1000')
      .all<{ id: string; nombre: string; pais: string }>(),
    db
      .prepare(
        `SELECT h.id, h.pais, h.ciudad, h.antes_json, h.despues_json, h.cambiado_en,
                COALESCE(u.nombre, h.cambiado_por) AS quien
           FROM espera_puntos_promo_historial h LEFT JOIN usuarios u ON u.id = h.cambiado_por
          ORDER BY h.cambiado_en DESC, h.rowid DESC LIMIT 100`,
      )
      .all<{
        id: string;
        pais: string;
        ciudad: string;
        antes_json: string | null;
        despues_json: string | null;
        cambiado_en: string;
        quien: string | null;
      }>(),
  ]);
  const leer = (j: string | null): ReglaEsperaPuntos | null => {
    if (!j) return null;
    try {
      return JSON.parse(j) as ReglaEsperaPuntos;
    } catch {
      return null;
    }
  };
  return {
    fabrica: REGLA_ESPERA_PUNTOS,
    reglas: filas.results.map((f) => ({
      pais: f.pais,
      ciudad: f.ciudad || null,
      regla: reglaDeFila(f),
      cambiadoEn: f.cambiado_en,
    })),
    ciudades: zonas.results,
    historial: hist.results.map((h) => ({
      id: h.id,
      pais: h.pais,
      ciudad: h.ciudad || null,
      antes: leer(h.antes_json),
      despues: leer(h.despues_json),
      quien: h.quien ?? '',
      cuando: h.cambiado_en,
    })),
  };
}

/**
 * Cambia la regla de un país (ciudad vacía) o de una ciudad; `null` = la ciudad deja la suya y sigue la
 * del país (o el país vuelve a la de fábrica). Cada cambio queda en el historial, en el mismo lote.
 */
export async function guardarPromoEspera(
  db: D1Database,
  p: { pais: string; ciudad: string; regla: ReglaEsperaPuntos | null; actorId: string },
): Promise<void> {
  const antes = await db
    .prepare('SELECT * FROM espera_puntos_promo WHERE pais = ? AND ciudad = ?')
    .bind(p.pais, p.ciudad)
    .first<FilaPromo>();
  const r = p.regla;
  const escribir = r
    ? db
        .prepare(
          `INSERT INTO espera_puntos_promo (pais, ciudad, activa, minutos_sin_puntos, puntos_por_minuto,
             puntos_unidad, centavos_unidad, tope, cambiado_por, cambiado_en)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
           ON CONFLICT (pais, ciudad) DO UPDATE SET activa = excluded.activa,
             minutos_sin_puntos = excluded.minutos_sin_puntos, puntos_por_minuto = excluded.puntos_por_minuto,
             puntos_unidad = excluded.puntos_unidad, centavos_unidad = excluded.centavos_unidad,
             tope = excluded.tope, cambiado_por = excluded.cambiado_por, cambiado_en = excluded.cambiado_en`,
        )
        .bind(
          p.pais,
          p.ciudad,
          r.activa ? 1 : 0,
          r.minutosSinPuntos,
          r.puntosPorMinuto,
          r.puntosUnidad,
          r.centavosUnidad,
          r.tope,
          p.actorId,
        )
    : db
        .prepare('DELETE FROM espera_puntos_promo WHERE pais = ? AND ciudad = ?')
        .bind(p.pais, p.ciudad);
  await db.batch([
    escribir,
    db
      .prepare(
        `INSERT INTO espera_puntos_promo_historial (id, pais, ciudad, antes_json, despues_json, cambiado_por)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        nuevoIdMov(),
        p.pais,
        p.ciudad,
        antes ? JSON.stringify(reglaDeFila(antes)) : null,
        r ? JSON.stringify(r) : null,
        p.actorId,
      ),
  ]);
}

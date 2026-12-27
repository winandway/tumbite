import { SIN_COBRO_RETENIDO } from './cobroRetenido';
import { escribirEnLibro } from './internacional/libro';
import { formatearMonto } from '@tumbite/compartido';
import { nuevoId } from './cripto';
import type { Env } from './env';
import { notificar } from './notificaciones';
import { CLAVE_COBRO_DESDE, COBRO_DESDE_FABRICA, COMISION_FLOTA_PB } from './flotaComision';
export { CLAVE_COBRO_DESDE, comisionFlota } from './flotaComision';

/**
 * C-FLOTA-REGIMEN (16 dic 2026, orden de Richard por Gerencia: «si tienen saldo se les borra y quedan
 * con que ya pueden comenzar a trabajar y que semanalmente van a pagar lo que hayan trabajado») — todos
 * los países con saldo prepago (arranca en Venezuela, El Vigía). Documento de reglas:
 * ~/Documents/Entregas/Divoox/socio-de-flota/Divoox-Socio-de-Flota-panel-y-reglas.pdf.
 *
 * Quien entra a la flota de un Socio de Flota (por su código, por «Mi equipo» o porque el equipo lo
 * agrega desde el superadmin) cambia de forma de cobro:
 * - Su saldo de REGALO o PROMOCIÓN (los 5 USD de bienvenida, los regalos del Gerente, los cupones de
 *   Divoox) se pone en cero, con su asiento en el libro y el motivo «paso a flota» (`paso_flota`).
 * - Lo que cargó con SU dinero NO se borra (decisión de Gerencia: borrar plata real sería quitarle
 *   dinero): queda a su favor en el mismo saldo y paga primero sus comisiones, o sea, se descuenta de
 *   su primer cobro semanal. El regalo se cuenta como gastado PRIMERO (igual que en
 *   C-REGALO-CONDUCTOR-TOPE-VENCE): lo que se borra es solo el regalo que le quedaba.
 * - Desde ese momento trabaja sin recargar: su crédito con Divoox (C-CREDITO-CONDUCTOR) pasa a ser el
 *   tope de la flota, 50 USD por carro, aunque nunca haya tenido saldo. Cada comisión del 15 % de su
 *   ciudad suma a esa deuda. Al llegar al tope deja de recibir viajes hasta pagar (la misma barra del
 *   crédito).
 * - El cobro semanal (viernes a jueves, se paga el jueves a las 11:59 p. m. de Venezuela; el
 *   miércoles, recordatorio; quien no pagó al corte se pausa hasta que se confirme su pago) vive
 *   detrás del interruptor `flota_cobro_semanal` de Configuración, APAGADO de fábrica. Pagar es la
 *   recarga de siempre (el Gerente de Zona confirma el pago móvil; Divoox, el Zelle): aquí nunca se
 *   cobra ni se mueve dinero solo.
 */

/** El interruptor del cobro semanal (Configuración). '1' encendido; lo demás, apagado. */
export const CLAVE_COBRO_SEMANAL = 'flota_cobro_semanal';

/**
 * El tope de deuda por carro, en la unidad menor de la moneda del saldo de su ciudad. 50 USD (el
 * documento). Una moneda sin escribir no tiene crédito de flota: trabaja con su saldo, como siempre
 * (un tope en centavos de dólar no vale lo mismo en otra moneda; ver C-TOPES-SALDO-MONEDA).
 */
export const TOPE_DEUDA_FLOTA: Readonly<Record<string, number>> = { USD: 5_000 };

/** «Cerca del tope» (naranja en el documento): más de 40 de los 50 USD. */
export const AVISO_TOPE_FRACCION = 0.8;

/** Tu participación del documento: 3 % (2 % tu ganancia, 1 % tu publicidad), en puntos básicos. */
export const PARTICIPACION_SOCIO_PB = { ganancia: 200, publicidad: 100 } as const;

/**
 * Lo que entra al saldo como REGALO o PROMOCIÓN (no es dinero del conductor). Todo lo demás que suma
 * (recargas, ventas de saldo, cargas a mano del equipo con comprobante, ganancias pasadas a saldo,
 * devoluciones) se cuenta como suyo: ante la duda, el dinero se queda con él.
 */
export const CONCEPTOS_PROMO = [
  'carga_regalo_nuevo',
  'carga_diferencia_bienvenida',
  'carga_promocional',
  'regalo_divoox',
  'saldo_juego_ciudad',
] as const;

/** Lo que ya retiró un regalo (no es un gasto: ese regalo ya no está). */
const CONCEPTOS_RETIRO_PROMO = ['vence_regalo_nuevo', 'paso_flota'] as const;

/** Lo que paga la deuda de la semana: una recarga confirmada, una carga, una venta o sus ganancias. */
export const SQL_ES_PAGO = (l: string) =>
  `(${l}.concepto LIKE 'recarga%' OR ${l}.concepto IN ('carga_manual', 'carga_regalo_a_saldo', 'venta_saldo'))`;

/** Lo que mueve la comisión de los viajes en el saldo (lo apartado, lo devuelto y lo cobrado). */
export const SQL_ES_COMISION = (l: string) =>
  `(${l}.concepto LIKE 'reserva_viaje:%' OR ${l}.concepto LIKE 'devolucion_viaje:%'
    OR ${l}.concepto LIKE 'comision_conductor:%' OR ${l}.concepto = 'reserva_comision'
    OR ${l}.concepto LIKE 'liberacion:%')`;

/**
 * SQL: cuánto mueve ese renglón la comisión TRABAJADA del conductor (negativo = le cobra). Un viaje cuenta
 * al apartarla, porque dura minutos. C-CAMIONES-RESERVA-COMISION (Venezuela): un flete de Camiones la tiene
 * apartada días y se puede cancelar después del corte, así que cuenta cuando se entrega y se cobra.
 */
const sqlComisionTrabajada = (l: string) =>
  `(CASE WHEN COALESCE(${l}.referencia, '') LIKE 'reserva_camion:%'
      THEN CASE WHEN ${l}.bolsillo = 'reservado' AND ${l}.referencia LIKE '%:cobrada:reservado' THEN ${l}.monto ELSE 0 END
      ELSE CASE WHEN ${l}.bolsillo = 'prepago' AND ${SQL_ES_COMISION(l)} THEN ${l}.monto ELSE 0 END END)`;

/** SQL: lo apartado de un flete que todavía no se entrega. No es deuda: si el flete no se hace, vuelve. */
const sqlApartadoDeFlete = (l: string) =>
  `(${l}.bolsillo = 'reservado' AND ${l}.referencia LIKE 'reserva_camion:%')`;

/** SQL: ¿el conductor (columna o parámetro con su id) está en la flota de algún socio activo? */
export const sqlEnFlota = (u: string) =>
  `EXISTS (SELECT 1 FROM flota_socio fr_f JOIN socios_flota fr_s ON fr_s.id = fr_f.socio_id AND fr_s.activo = 1 WHERE fr_f.usuario_id = ${u})`;

/**
 * SQL: ¿está pausado por el corte del jueves? Solo con el interruptor encendido: quien debía al corte
 * y todavía no pagó esa deuda (lo que entró como pago desde el corte no la cubre). Apagar el
 * interruptor levanta todas las pausas al instante.
 */
export const sqlPausaCorte = (u: string) =>
  `(COALESCE((SELECT valor FROM config WHERE clave = '${CLAVE_COBRO_SEMANAL}'), '0') = '1'
    AND EXISTS (SELECT 1 FROM flota_cortes fr_c WHERE fr_c.conductor_id = ${u} AND fr_c.tipo = 'corte'
      AND fr_c.monto > COALESCE((SELECT SUM(fr_l.monto) FROM libro fr_l
            WHERE fr_l.cuenta_id = ${u} AND fr_l.bolsillo = 'prepago' AND fr_l.monto > 0
              AND fr_l.creado_en >= fr_c.creado_en AND ${SQL_ES_PAGO('fr_l')}), 0)))`;

/** SQL: el tope de la flota en la moneda de la zona (`z.moneda`). */
export const sqlTopeFlota = (moneda: string) =>
  `CASE ${Object.entries(TOPE_DEUDA_FLOTA)
    .map(([m, t]) => `WHEN ${moneda} = '${m}' THEN ${t}`)
    .join(' ')} ELSE 0 END`;

export const topeFlota = (moneda: string) => TOPE_DEUDA_FLOTA[moneda.toUpperCase()] ?? 0;

// ───────────────────────────── La semana: de viernes a jueves (hora de Venezuela)

/** Venezuela no cambia la hora en verano: UTC-4 todo el año. */
const DESFASE_VENEZUELA_MS = 4 * 3_600_000;
const DIA_MS = 86_400_000;

export type SemanaFlota = {
  /** El viernes que la abre (AAAA-MM-DD, hora de Venezuela): el nombre de la semana. */
  semana: string;
  /** Desde (incluido) y hasta (sin incluir), en UTC, como los guarda la base («AAAA-MM-DD HH:MM:SS»). */
  desde: string;
  hasta: string;
  /** El jueves del pago (AAAA-MM-DD) y su hora límite en UTC (11:59 p. m. de Venezuela). */
  diaPago: string;
  vence: string;
};

const aBase = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');

/** La semana de la flota que contiene ese instante. */
export function semanaFlota(ahora: Date = new Date()): SemanaFlota {
  const local = ahora.getTime() - DESFASE_VENEZUELA_MS;
  const medianoche = Math.floor(local / DIA_MS) * DIA_MS;
  // getUTCDay de la hora local: 5 = viernes.
  const dia = new Date(medianoche).getUTCDay();
  const viernes = medianoche - ((dia - 5 + 7) % 7) * DIA_MS;
  const desde = viernes + DESFASE_VENEZUELA_MS;
  const hasta = desde + 7 * DIA_MS;
  return {
    semana: new Date(viernes).toISOString().slice(0, 10),
    desde: aBase(desde),
    hasta: aBase(hasta),
    diaPago: new Date(viernes + 6 * DIA_MS).toISOString().slice(0, 10),
    vence: aBase(hasta - 60_000),
  };
}

/** La semana anterior (la que se corta el viernes temprano). */
export const semanaAnterior = (ahora: Date = new Date()) =>
  semanaFlota(new Date(ahora.getTime() - 7 * DIA_MS));

// ───────────────────────────── Paso a la flota: el regalo a cero, su dinero intacto

export type PromoYPropio = { saldo: number; promo: number; propio: number };

/**
 * Cuánto del saldo de hoy es regalo y cuánto es suyo. El regalo se gasta primero; lo que se devuelve
 * o se carga (y no es regalo) es suyo. Recorre su libro en orden (es UNA cuenta: unas decenas de filas).
 */
export async function promoYPropio(
  db: D1Database,
  conductorId: string,
  pais: string,
  moneda: string,
): Promise<PromoYPropio> {
  const { results } = await db
    .prepare(
      `SELECT monto, concepto FROM libro
        WHERE cuenta_id = ? AND bolsillo = 'prepago' AND pais = ? AND moneda = ?
        ORDER BY creado_en, rowid`,
    )
    .bind(conductorId, pais, moneda)
    .all<{ monto: number; concepto: string }>();
  const promos = new Set<string>(CONCEPTOS_PROMO);
  const retiros = new Set<string>(CONCEPTOS_RETIRO_PROMO);
  // Lo que le queda del regalo: lo que entró como regalo, menos lo que ya se retiró o se gastó (cada
  // gasto sale primero del regalo). Lo suyo es el resto del saldo.
  let promo = 0;
  for (const f of results) {
    const m = Number(f.monto);
    if (promos.has(f.concepto)) promo += m;
    else if (retiros.has(f.concepto)) promo = Math.max(0, promo + m);
    else if (m < 0) promo -= Math.min(promo, -m);
  }
  const saldo = results.reduce((s, f) => s + Number(f.monto), 0);
  const aBorrar = Math.max(0, Math.min(promo, saldo));
  return { saldo, promo: aBorrar, propio: saldo - aBorrar };
}

export type ViaAlta = 'codigo' | 'admin';

export type Socio = { id: string; nombre: string };

/**
 * El conductor ya quedó en `flota_socio` (por `entrarAFlota`): aquí cambia su forma de cobro. Una
 * sola vez por alta: el asiento del regalo lleva la referencia del alta. Nunca frena el alta: si el
 * aviso falla, queda en el registro de errores.
 */
export async function pasarARegimenFlota(
  env: Env | null,
  db: D1Database,
  p: { conductorId: string; socio: Socio; via: ViaAlta; autorId: string | null },
) {
  const z = await db
    .prepare(
      `SELECT z.pais, z.moneda FROM repartidores d JOIN zonas z ON z.id = d.zona_id WHERE d.usuario_id = ?`,
    )
    .bind(p.conductorId)
    .first<{ pais: string; moneda: string }>();
  const cuentas = z
    ? await promoYPropio(db, p.conductorId, z.pais, z.moneda)
    : { saldo: 0, promo: 0, propio: 0 };
  const altaId = nuevoId();
  const lote = [
    db
      .prepare(
        `INSERT INTO flota_altas (id, usuario_id, socio_id, accion, via, autor_id, promo_borrado, saldo_propio, moneda)
         VALUES (?, ?, ?, 'alta', ?, ?, ?, ?, ?)`,
      )
      .bind(
        altaId,
        p.conductorId,
        p.socio.id,
        p.via,
        p.autorId,
        cuentas.promo,
        Math.max(0, cuentas.propio),
        z?.moneda ?? null,
      ),
  ];
  if (z && cuentas.promo > 0)
    lote.push(
      escribirEnLibro(
        db,
        `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, autor_id)
           VALUES (?, ?, 'prepago', ?, ?, ?, 'paso_flota', ?, ?)`,
      ).bind(
        crypto.randomUUID(),
        p.conductorId,
        z.pais,
        z.moneda,
        -cuentas.promo,
        `paso-flota:${altaId}`,
        p.autorId,
      ),
    );
  await db.batch(lote);
  if (env) await avisarAlta(env, db, p.conductorId, p.socio.nombre);
  return { altaId, promoBorrado: cuentas.promo, saldoPropio: Math.max(0, cuentas.propio) };
}

/** El aviso del alta (Driver y la campana). Sin promesas de dinero. */
export const textoAvisoAlta = (socio: string, i: 'es' | 'en') =>
  i === 'en'
    ? {
        titulo: `You're now in Fleet Partner ${socio}'s fleet`,
        cuerpo: `You're now in the fleet of Fleet Partner ${socio}. You work without topping up and pay each week for what you worked.`,
      }
    : {
        titulo: `Ahora eres parte de la flota del Fleet Partner ${socio}`,
        cuerpo: `Ahora eres parte de la flota del Fleet Partner ${socio}. Trabajas sin recargar y pagas cada semana lo que trabajaste.`,
      };

async function avisarAlta(env: Env, db: D1Database, conductorId: string, socio: string) {
  try {
    await notificar(env, db, { id: conductorId, app: 'repartidor' }, (i) => ({
      ...textoAvisoAlta(socio, i === 'en' ? 'en' : 'es'),
      datos: { tipo: 'flota_alta' },
    }));
  } catch (e) {
    console.error('flota: no salió el aviso del alta', String(e));
  }
}

/** Sale de la flota: su deuda queda a su nombre y vuelve al crédito de su ciudad. Queda registrado. */
export async function quitarDeFlota(
  db: D1Database,
  p: { conductorId: string; socioId: string; autorId: string },
) {
  const r = await db.batch([
    db
      .prepare('DELETE FROM flota_socio WHERE usuario_id = ? AND socio_id = ?')
      .bind(p.conductorId, p.socioId),
    db
      .prepare(
        `INSERT INTO flota_altas (id, usuario_id, socio_id, accion, via, autor_id)
         SELECT ?, ?, ?, 'baja', 'admin', ? WHERE changes() > 0`,
      )
      .bind(nuevoId(), p.conductorId, p.socioId, p.autorId),
  ]);
  return Number(r[0]?.meta.changes ?? 0) > 0;
}

// ───────────────────────────── Estado de cuenta

export type EstadoFlota = 'al_dia' | 'cerca_del_tope' | 'tope' | 'pausado';

export type CuentaSemana = {
  conductorId: string;
  moneda: string;
  /** Lo que debe hoy (saldo prepago bajo cero). */
  deuda: number;
  /** Lo que tiene a su favor (su dinero, que paga primero sus comisiones). */
  aFavor: number;
  tope: number;
  viajes: number;
  /** Fletes de Camiones entregados en la semana: su precio se paga entre ellos y no entra en «generado». */
  fletes: number;
  /** Lo que cobró por sus viajes terminados de la semana. */
  generado: number;
  /** Las comisiones de la semana. */
  comision: number;
  estado: EstadoFlota;
};

/** El estado de la semana de varios conductores de una flota, en pocas lecturas. Solo lee. */
export async function cuentasDeSemana(
  db: D1Database,
  ids: readonly string[],
  semana: SemanaFlota = semanaFlota(),
): Promise<Map<string, CuentaSemana>> {
  const salida = new Map<string, CuentaSemana>();
  if (!ids.length) return salida;
  const lista = JSON.stringify([...new Set(ids)]);
  // Lo de antes de la fecha de inicio es de gracia: no se cuenta ni se muestra como de la semana.
  const inicio = await cobroDesde(db);
  const [dinero, viajes, fletes] = await Promise.all([
    db
      .prepare(
        `SELECT j.value AS id, z.moneda,
                (SELECT COALESCE(SUM(l.monto), 0) FROM libro l WHERE l.cuenta_id = j.value
                  AND l.bolsillo = 'prepago' AND l.pais = z.pais AND l.moneda = z.moneda) AS saldo,
                (SELECT COALESCE(-SUM(${sqlComisionTrabajada('l')}), 0) FROM libro l WHERE l.cuenta_id = j.value
                  AND l.bolsillo IN ('prepago', 'reservado') AND l.pais = z.pais AND l.moneda = z.moneda
                  AND l.creado_en >= MAX(?2, ?4) AND l.creado_en < ?3) AS comision,
                ${sqlPausaCorte('j.value')} AS pausado
           FROM json_each(?1) j JOIN repartidores d ON d.usuario_id = j.value
           JOIN zonas z ON z.id = d.zona_id`,
      )
      .bind(lista, semana.desde, semana.hasta, inicio)
      .all<{ id: string; moneda: string; saldo: number; comision: number; pausado: number }>(),
    db
      .prepare(
        `SELECT o.conductor_id AS id, COUNT(*) AS n, COALESCE(SUM(v.total_final_centavos), 0) AS total
           FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
          WHERE o.conductor_id IN (SELECT value FROM json_each(?1)) AND o.creado_en >= datetime(?2, '-1 day')
            AND v.estado = 'terminado' AND v.terminado_en >= MAX(?2, ?4) AND v.terminado_en < ?3
          GROUP BY o.conductor_id`,
      )
      .bind(lista, semana.desde, semana.hasta, inicio)
      .all<{ id: string; n: number; total: number }>(),
    db
      .prepare(
        `SELECT a.conductor_id AS id, COUNT(*) AS n FROM camiones_acuerdos a
          WHERE a.conductor_id IN (SELECT value FROM json_each(?1)) AND a.estado = 'aceptado'
            AND a.en_disputa = 0 AND a.comision_anulada_en IS NULL AND a.entregado_en >= MAX(?2, ?4) AND a.entregado_en < ?3
          GROUP BY a.conductor_id`,
      )
      .bind(lista, semana.desde, semana.hasta, inicio)
      .all<{ id: string; n: number }>(),
  ]);
  const porViajes = new Map(viajes.results.map((v) => [v.id, v]));
  const porFletes = new Map(fletes.results.map((v) => [v.id, Number(v.n)]));
  for (const f of dinero.results) {
    const saldo = Number(f.saldo);
    const tope = topeFlota(f.moneda);
    const deuda = Math.max(0, -saldo);
    const estado: EstadoFlota =
      Number(f.pausado) === 1
        ? 'pausado'
        : tope > 0 && deuda >= tope
          ? 'tope'
          : tope > 0 && deuda > tope * AVISO_TOPE_FRACCION
            ? 'cerca_del_tope'
            : 'al_dia';
    const v = porViajes.get(f.id);
    salida.set(f.id, {
      conductorId: f.id,
      moneda: f.moneda,
      deuda,
      aFavor: Math.max(0, saldo),
      tope,
      viajes: Number(v?.n ?? 0),
      fletes: porFletes.get(f.id) ?? 0,
      generado: Number(v?.total ?? 0),
      comision: Math.max(0, Number(f.comision)),
      estado,
    });
  }
  return salida;
}

/** ¿El cobro semanal está encendido? */
export async function cobroSemanalEncendido(db: D1Database): Promise<boolean> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_COBRO_SEMANAL)
    .first<{ valor: string }>();
  return f?.valor === '1';
}

/** El estado de cuenta del conductor para Driver (null si no está en una flota). Solo lee. */
export async function estadoCuentaConductor(db: D1Database, conductorId: string) {
  const s = await db
    .prepare(
      `SELECT s.nombre FROM flota_socio f JOIN socios_flota s ON s.id = f.socio_id AND s.activo = 1
        WHERE f.usuario_id = ?`,
    )
    .bind(conductorId)
    .first<{ nombre: string }>();
  if (!s) return null;
  const semana = semanaFlota();
  const c = (await cuentasDeSemana(db, [conductorId], semana)).get(conductorId);
  return {
    socio: s.nombre,
    semana: semana.semana,
    diaPago: semana.diaPago,
    vence: semana.vence,
    cobroSemanal: await cobroSemanalEncendido(db),
    ...(c ?? null),
  };
}

// ───────────────────────────── El reloj: recordatorio del miércoles y corte del jueves

/**
 * Corre cada hora y solo trabaja con el interruptor encendido. Escribe UNA fila por conductor y semana
 * (índice único): repetir no duplica ni el aviso ni la pausa.
 * - Miércoles desde el mediodía (Venezuela): recordatorio a quien debe.
 * - Desde el viernes a las 00:00 (después del jueves 11:59 p. m.): el corte de la semana anterior;
 *   quien debía queda pausado hasta que se confirme su pago (`sqlPausaCorte`).
 */
export async function relojFlota(env: Env | null, db: D1Database, ahora: Date = new Date()) {
  if (!(await cobroSemanalEncendido(db)))
    return { encendido: false, recordados: 0, cortados: 0, participaciones: 0 };
  const local = new Date(ahora.getTime() - DESFASE_VENEZUELA_MS);
  const dia = local.getUTCDay();
  let recordados = 0;
  if (dia === 3 && local.getUTCHours() >= 12) {
    recordados = await marcarYAvisar(env, db, 'recordatorio', semanaFlota(ahora), ahora);
  }
  // El corte de la semana que terminó: se intenta en cada vuelta desde el viernes (si el reloj
  // estuvo parado, se hace en la primera que llegue). El índice único lo deja en una sola vez.
  const cortados = await marcarYAvisar(env, db, 'corte', semanaAnterior(ahora), ahora);
  // Decisión de Richard (16 dic 2026): el 3 % del socio se le paga cada jueves.
  const participaciones = dia === 4 ? await pagarParticipaciones(env, db, ahora) : 0;
  return { encendido: true, recordados, cortados, participaciones };
}

/** La fecha de inicio del cobro de las flotas (Configuración), en UTC. */
export async function cobroDesde(db: D1Database): Promise<string> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_COBRO_DESDE)
    .first<{ valor: string }>();
  return f?.valor || COBRO_DESDE_FABRICA;
}

type FilaCobro = {
  id: string;
  socio_id: string;
  pais: string;
  moneda: string;
  deuda: number;
  comision: number;
  pagado: number;
};

/** El viaje de un asiento «reserva_viaje:<viaje>:<conductor>:…» (vacío si no es de un viaje). */
const SQL_VIAJE_DE = (l: string) =>
  `CASE WHEN ${l}.referencia LIKE 'reserva_viaje:%'
        THEN substr(${l}.referencia, 15, instr(substr(${l}.referencia, 15), ':') - 1) ELSE '' END`;

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR: cuándo cuenta una comisión en el corte. La de un viaje cuyo cobro revisó
 * el equipo, desde que lo aprobó (mientras espera no se cobra, y así tampoco se pierde).
 */
const SQL_COMISION_DESDE = (l: string) =>
  `COALESCE((SELECT MAX(${l}.creado_en, cva.resuelto_en) FROM cobros_viaje_revision cva
              WHERE cva.operacion_id = ${SQL_VIAJE_DE(l)} AND cva.estado = 'aprobado'), ${l}.creado_en)`;

/**
 * Lo que cada conductor de flota debe de UNA semana (decisiones de Richard, 16 dic 2026):
 * - «comision»: lo trabajado en la semana, contado desde lo más tarde entre el viernes que la abre, la
 *   fecha de inicio (lo de antes es de gracia) y la hora en que entró a la flota (quien entra a mitad
 *   de semana paga solo sus días).
 * - «monto»: lo que falta pagar de eso. Su dinero a favor paga primero: nunca más que su deuda al cierre.
 * - «pagado»: lo que entró como pago desde el cierre (paga lo de esa semana).
 */
async function cobrosDeSemana(db: D1Database, cierre: string, desde: string) {
  const inicio = await cobroDesde(db);
  const { results } = await db
    .prepare(
      `SELECT f.usuario_id AS id, f.socio_id, z.pais, z.moneda,
              -(SELECT COALESCE(SUM(l.monto), 0) FROM libro l WHERE l.cuenta_id = f.usuario_id
                 AND (l.bolsillo = 'prepago' OR ${sqlApartadoDeFlete('l')})
                 AND l.pais = z.pais AND l.moneda = z.moneda
                 AND l.creado_en < ?1) AS deuda,
              -(SELECT COALESCE(SUM(${sqlComisionTrabajada('l')}), 0) FROM libro l WHERE l.cuenta_id = f.usuario_id
                 AND l.bolsillo IN ('prepago', 'reservado') AND l.pais = z.pais AND l.moneda = z.moneda
                 AND ${SQL_COMISION_DESDE('l')} >= MAX(?2, ?3, f.creado_en) AND ${SQL_COMISION_DESDE('l')} < ?1
                 AND ${SIN_COBRO_RETENIDO(SQL_VIAJE_DE('l'))}) AS comision,
              (SELECT COALESCE(SUM(l.monto), 0) FROM libro l WHERE l.cuenta_id = f.usuario_id
                 AND l.bolsillo = 'prepago' AND l.monto > 0 AND l.creado_en >= ?1
                 AND ${SQL_ES_PAGO('l')}) AS pagado
         FROM flota_socio f JOIN socios_flota s ON s.id = f.socio_id AND s.activo = 1
         JOIN repartidores d ON d.usuario_id = f.usuario_id JOIN zonas z ON z.id = d.zona_id
        LIMIT 2000`,
    )
    .bind(cierre, desde, inicio)
    .all<FilaCobro>();
  return results.map((r) => {
    const comision = Math.max(0, Number(r.comision));
    return {
      ...r,
      comision,
      monto: Math.max(0, Math.min(Number(r.deuda), comision)),
      pagado: Number(r.pagado),
    };
  });
}

async function marcarYAvisar(
  env: Env | null,
  db: D1Database,
  tipo: 'recordatorio' | 'corte',
  semana: SemanaFlota,
  ahora: Date,
) {
  // El recordatorio mira lo de esta semana hasta ahora; el corte, la semana cerrada. El corte se
  // fecha en el cierre: lo que entre como pago desde ahí paga esa semana (C-FLOTA-REGIMEN).
  const cierre = tipo === 'corte' ? semana.hasta : aBase(ahora.getTime());
  const ya = new Set(
    (
      await db
        .prepare('SELECT conductor_id AS id FROM flota_cortes WHERE semana = ? AND tipo = ?')
        .bind(semana.semana, tipo)
        .all<{ id: string }>()
    ).results.map((r) => r.id),
  );
  const filas = (await cobrosDeSemana(db, cierre, semana.desde)).filter(
    (r) => !ya.has(r.id) && (tipo === 'corte' ? r.comision > 0 : r.monto > 0),
  );
  if (!filas.length) return 0;
  await db.batch(
    filas.map((r) =>
      db
        .prepare(
          // C-FLOTA-DUENO-MANEJA: el corte del propio dueño nace cerrado para la participación (con la
          // cuenta unida de ESE momento). Así, si el equipo une otra cuenta antes del jueves, la nueva
          // no cobra el 3 % de lo que manejó el dueño anterior.
          `INSERT OR IGNORE INTO flota_cortes (id, semana, tipo, conductor_id, monto, comision, socio_id, pais, moneda, creado_en, participacion_en)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10,
                   CASE WHEN ?3 = 'corte' AND EXISTS (SELECT 1 FROM socios_flota s WHERE s.id = ?7 AND s.usuario_id = ?4)
                        THEN ?10 END)`,
        )
        .bind(
          nuevoId(),
          semana.semana,
          tipo,
          r.id,
          r.monto,
          r.comision,
          r.socio_id,
          r.pais,
          r.moneda,
          cierre,
        ),
    ),
  );
  // Solo se avisa a quien de verdad debe (el corte, a quien todavía no lo cubrió).
  const deben = filas.filter((r) => r.monto > 0 && (tipo === 'recordatorio' || r.pagado < r.monto));
  if (env)
    for (const r of deben) {
      const monto = (i: 'es' | 'en') => formatearMonto(r.monto, r.moneda, i);
      await notificar(env, db, { id: r.id, app: 'repartidor' }, (i) =>
        tipo === 'recordatorio'
          ? {
              titulo: i === 'en' ? 'Tomorrow is payment day' : 'Mañana es día de pago',
              cuerpo:
                i === 'en'
                  ? `This week you owe ${monto('en')} from your fleet trips. Pay by Thursday 11:59 p.m. to keep getting trips.`
                  : `Esta semana debes ${monto('es')} de tus viajes de la flota. Paga antes del jueves a las 11:59 p. m. para seguir recibiendo viajes.`,
              datos: { tipo: 'flota_recordatorio' },
            }
          : {
              titulo: i === 'en' ? 'Your car is paused' : 'Tu carro quedó en pausa',
              cuerpo:
                i === 'en'
                  ? `You didn't pay the ${monto('en')} of last week. Once your payment is confirmed, you get trips again.`
                  : `No se pagaron los ${monto('es')} de la semana pasada. Cuando se confirme tu pago, vuelves a recibir viajes.`,
              datos: { tipo: 'flota_pausa' },
            },
      ).catch((e: unknown) => console.error('flota: aviso de la semana', String(e)));
    }
  return filas.length;
}

/**
 * El 3 % del socio (decisión de Richard, 16 dic 2026): cada jueves, como saldo a su favor en Divoox,
 * solo sobre lo que su flota de verdad pagó. Por cada corte cubierto (lo que faltaba ya entró como
 * pago, o su dinero a favor lo pagó), 3 de los 15 puntos de la comisión: el 3 % del viaje. Una sola vez
 * por corte (referencia única en el libro y la marca participacion_en). Un socio sin cuenta unida
 * todavía no cobra: queda pendiente para el jueves en que la tenga.
 */
async function pagarParticipaciones(env: Env | null, db: D1Database, ahora: Date) {
  const { results } = await db
    .prepare(
      `SELECT c.id, c.comision, c.pais, c.moneda, s.usuario_id AS cuenta,
              (c.conductor_id = s.usuario_id) AS propio
         FROM flota_cortes c JOIN socios_flota s ON s.id = c.socio_id
        WHERE c.tipo = 'corte' AND c.participacion_en IS NULL AND c.comision > 0
          AND c.pais IS NOT NULL AND s.usuario_id IS NOT NULL
          AND c.monto <= COALESCE((SELECT SUM(l.monto) FROM libro l WHERE l.cuenta_id = c.conductor_id
                AND l.bolsillo = 'prepago' AND l.monto > 0 AND l.creado_en >= c.creado_en
                AND ${SQL_ES_PAGO('l')}), 0)
        LIMIT 500`,
    )
    .all<{
      id: string;
      comision: number;
      pais: string;
      moneda: string;
      cuenta: string;
      propio: number;
    }>();
  if (!results.length) return 0;
  const cuando = aBase(ahora.getTime());
  const puntos = PARTICIPACION_SOCIO_PB.ganancia + PARTICIPACION_SOCIO_PB.publicidad;
  const montoDe = (r: (typeof results)[number]) =>
    Number(r.propio) ? 0 : Math.floor((Number(r.comision) * puntos) / COMISION_FLOTA_PB);
  const sentencias = results.flatMap((r) => {
    // C-FLOTA-DUENO-MANEJA: el corte del propio dueño se cierra sin pago (el 3 % es por la flota que
    // trae, no un descuento sobre lo que él maneja). Queda marcado para que no lo cobre otro jueves.
    const monto = montoDe(r);
    const marcar = db
      .prepare(
        'UPDATE flota_cortes SET participacion_en = ? WHERE id = ? AND participacion_en IS NULL',
      )
      .bind(cuando, r.id);
    if (monto <= 0) return [marcar];
    return [
      escribirEnLibro(
        db,
        `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
           VALUES (?, ?, 'prepago', ?, ?, ?, 'participacion_flota', ?)`,
      ).bind(nuevoId(), r.cuenta, r.pais, r.moneda, monto, `participacion_flota:${r.id}`),
      marcar,
    ];
  });
  await db.batch(sentencias);
  if (env) {
    const porSocio = new Map<string, { moneda: string; monto: number }>();
    for (const r of results) {
      const monto = montoDe(r);
      if (monto <= 0) continue;
      const a = porSocio.get(r.cuenta);
      porSocio.set(r.cuenta, { moneda: r.moneda, monto: (a?.monto ?? 0) + monto });
    }
    for (const [cuenta, t] of porSocio)
      await notificar(env, db, { id: cuenta, app: 'repartidor' }, (i) => ({
        titulo:
          i === 'en'
            ? 'Your Fleet Partner 3% is in your balance'
            : 'Tu 3 % de Fleet Partner ya está en tu saldo',
        cuerpo:
          i === 'en'
            ? `We added ${formatearMonto(t.monto, t.moneda, 'en')} to your Divoox balance: your 3% of what your fleet paid.`
            : `Te sumamos ${formatearMonto(t.monto, t.moneda, 'es')} a tu saldo de Divoox: tu 3 % de lo que pagó tu flota.`,
        datos: { tipo: 'flota_participacion' },
      })).catch((e: unknown) => console.error('flota: aviso del 3 %', String(e)));
  }
  return results.length;
}

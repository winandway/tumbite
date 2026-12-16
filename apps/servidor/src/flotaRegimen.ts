import { formatearMonto } from '@tumbite/compartido';
import { nuevoId } from './cripto';
import type { Env } from './env';
import { notificar } from './notificaciones';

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
  'carga_promocional',
  'regalo_divoox',
  'saldo_juego_ciudad',
] as const;

/** Lo que ya retiró un regalo (no es un gasto: ese regalo ya no está). */
const CONCEPTOS_RETIRO_PROMO = ['vence_regalo_nuevo', 'paso_flota'] as const;

/** Lo que paga la deuda de la semana: una recarga confirmada, una carga, una venta o sus ganancias. */
export const SQL_ES_PAGO = (l: string) =>
  `(${l}.concepto LIKE 'recarga%' OR ${l}.concepto IN ('carga_manual', 'carga_regalo_a_saldo', 'venta_saldo'))`;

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
      db
        .prepare(
          `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, autor_id)
           VALUES (?, ?, 'prepago', ?, ?, ?, 'paso_flota', ?, ?)`,
        )
        .bind(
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
        titulo: `You're now part of ${socio}'s fleet`,
        cuerpo: `You're now part of ${socio}'s fleet. You work without topping up and pay each week for what you worked.`,
      }
    : {
        titulo: `Ahora eres parte de la flota de ${socio}`,
        cuerpo: `Ahora eres parte de la flota de ${socio}. Trabajas sin recargar y pagas cada semana lo que trabajaste.`,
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
  const [dinero, viajes] = await Promise.all([
    db
      .prepare(
        `SELECT j.value AS id, z.moneda,
                (SELECT COALESCE(SUM(l.monto), 0) FROM libro l WHERE l.cuenta_id = j.value
                  AND l.bolsillo = 'prepago' AND l.pais = z.pais AND l.moneda = z.moneda) AS saldo,
                (SELECT COALESCE(-SUM(l.monto), 0) FROM libro l WHERE l.cuenta_id = j.value
                  AND l.bolsillo = 'prepago' AND l.pais = z.pais AND l.moneda = z.moneda
                  AND l.creado_en >= ?2 AND l.creado_en < ?3
                  AND (l.concepto LIKE 'reserva_viaje:%' OR l.concepto LIKE 'devolucion_viaje:%'
                    OR l.concepto LIKE 'comision_conductor:%' OR l.concepto = 'reserva_comision'
                    OR l.concepto LIKE 'liberacion:%')) AS comision,
                ${sqlPausaCorte('j.value')} AS pausado
           FROM json_each(?1) j JOIN repartidores d ON d.usuario_id = j.value
           JOIN zonas z ON z.id = d.zona_id`,
      )
      .bind(lista, semana.desde, semana.hasta)
      .all<{ id: string; moneda: string; saldo: number; comision: number; pausado: number }>(),
    db
      .prepare(
        `SELECT o.conductor_id AS id, COUNT(*) AS n, COALESCE(SUM(v.total_final_centavos), 0) AS total
           FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
          WHERE o.conductor_id IN (SELECT value FROM json_each(?1)) AND o.creado_en >= datetime(?2, '-1 day')
            AND v.estado = 'terminado' AND v.terminado_en >= ?2 AND v.terminado_en < ?3
          GROUP BY o.conductor_id`,
      )
      .bind(lista, semana.desde, semana.hasta)
      .all<{ id: string; n: number; total: number }>(),
  ]);
  const porViajes = new Map(viajes.results.map((v) => [v.id, v]));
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
  if (!(await cobroSemanalEncendido(db))) return { encendido: false, recordados: 0, cortados: 0 };
  const local = new Date(ahora.getTime() - DESFASE_VENEZUELA_MS);
  const dia = local.getUTCDay();
  let recordados = 0;
  if (dia === 3 && local.getUTCHours() >= 12) {
    recordados = await marcarYAvisar(env, db, 'recordatorio', semanaFlota(ahora));
  }
  // El corte de la semana que terminó: se intenta en cada vuelta desde el viernes (si el reloj
  // estuvo parado, se hace en la primera que llegue). El índice único lo deja en una sola vez.
  const cortados = await marcarYAvisar(env, db, 'corte', semanaAnterior(ahora));
  return { encendido: true, recordados, cortados };
}

async function marcarYAvisar(
  env: Env | null,
  db: D1Database,
  tipo: 'recordatorio' | 'corte',
  semana: SemanaFlota,
) {
  // Quien debe hoy (para el corte: la deuda al cierre de la semana, sin lo de después).
  const { results } = await db
    .prepare(
      `SELECT f.usuario_id AS id, z.moneda, s.nombre AS socio,
              -(SELECT COALESCE(SUM(l.monto), 0) FROM libro l WHERE l.cuenta_id = f.usuario_id
                 AND l.bolsillo = 'prepago' AND l.pais = z.pais AND l.moneda = z.moneda
                 AND (?2 = 'recordatorio' OR l.creado_en < ?3)) AS deuda
         FROM flota_socio f JOIN socios_flota s ON s.id = f.socio_id AND s.activo = 1
         JOIN repartidores d ON d.usuario_id = f.usuario_id JOIN zonas z ON z.id = d.zona_id
        WHERE NOT EXISTS (SELECT 1 FROM flota_cortes c WHERE c.conductor_id = f.usuario_id
                            AND c.semana = ?1 AND c.tipo = ?2)
        LIMIT 500`,
    )
    .bind(semana.semana, tipo, semana.hasta)
    .all<{ id: string; moneda: string; socio: string; deuda: number }>();
  const deben = results.filter((r) => Number(r.deuda) > 0);
  if (!deben.length) return 0;
  await db.batch(
    deben.map((r) =>
      db
        .prepare(
          `INSERT OR IGNORE INTO flota_cortes (id, semana, tipo, conductor_id, monto, moneda) VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(nuevoId(), semana.semana, tipo, r.id, Number(r.deuda), r.moneda),
    ),
  );
  if (env)
    for (const r of deben) {
      const monto = (i: 'es' | 'en') => formatearMonto(Number(r.deuda), r.moneda, i);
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
  return deben.length;
}

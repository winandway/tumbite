import {
  type ConfigRacha,
  type DiaSemanaRacha,
  type HoraRacha,
  type LogroRacha,
  RACHA_FABRICA,
  canjeDeViaje,
  centavosDe,
  cerrarDia,
  diaSiguiente,
  fechaYHoraEn,
  multiplicadorDelDia,
  pierdeElDia,
  resumenDia,
  semanaHasta,
  topeDelMes,
} from '@tumbite/compartido';
import { SQL_CONECTADO_REAL } from './conectadosReales';
import type { Env } from './env';
import { CUENTA_TUMBITE, sentenciaLibro } from './internacional/libro';
import { notificar } from './notificaciones';

/**
 * C-RACHA-DIVOOX (14 dic 2026, Richard por Gerencia) — «Racha Divoox» / «Divoox Streak».
 * Venezuela de fábrica (la comisión prepago en dólares); cada ciudad se enciende o apaga y se
 * configura desde el superadmin.
 *
 * - Los minutos: el reloj, cada MINUTOS_CORTE minutos, suma a cada conductor conectado DE VERDAD
 *   (marca y ubicación reciente: C-CONECTADO-REAL), sin pausa y DENTRO de su ciudad los minutos que
 *   pasaron (como mucho MAX_MINUTOS_CORTE), en la hora del reloj de su ciudad. Una escritura por
 *   conductor y corte, nunca por mirar.
 * - Perder lo de hoy: solo si se desconectó ÉL (historial_conexion con motivo «conductor») y no volvió
 *   en los minutos de gracia, con el día todavía sin guardar (sin las horas del día). Una caída de
 *   señal, el sistema o cerrar la app sin desconectarse NO cuentan: ante la duda, gana el conductor.
 *   A los minutos de aviso, una notificación al celular (una por desconexión).
 * - El cierre: los días ya pasados se cierran (racha, multiplicador, bonos, protector) y lo ganado
 *   queda en un lote que vence a los días de la configuración.
 * - El canje: al cobrarse la comisión de un viaje terminado, lo de la racha paga hasta el 50 % de ESA
 *   comisión, dentro del tope del mes de la ciudad. El conductor lo recibe en su saldo prepago (lo
 *   pone Divoox): nunca es efectivo ni se retira.
 */

/** Países donde la racha nace encendida si la ciudad no tiene configuración propia. */
export const PAISES_RACHA_FABRICA: readonly string[] = ['VE'];
/** Cada cuántos minutos se cuentan los minutos conectados (una escritura por conductor). */
export const MINUTOS_CORTE = 5;
/** Lo más que suma un corte (si el reloj se atrasó, no se inventan horas). */
export const MAX_MINUTOS_CORTE = 10;
/** Conductores por tanda de cierres (el resto, en el corte siguiente). */
const CIERRES_POR_CORTE = 40;
/** Días hacia atrás que mira un cierre como mucho. */
const DIAS_CIERRE_MAX = 62;
const MARCA_CORTE = 'racha_ultimo_corte';

const sql = (d: Date) => d.toISOString().replace('T', ' ').slice(0, 19);
const fechaDe = (s: string) => new Date(`${s.replace(' ', 'T')}Z`);

// ───────── Configuración por ciudad ─────────

type FilaConfig = {
  zona_id: string;
  activa: number;
  centavos_hora: number;
  rechazo_max_pct: number;
  minutos_gracia: number;
  minutos_aviso: number;
  horas_dia: number;
  multiplicadores_json: string;
  bonos_json: string;
  canje_pct: number;
  vence_dias: number;
  tope_mes_pct: number;
  cambiado_por: string | null;
  cambiado_en: string;
};

function leerJson<T>(texto: string, defecto: T): T {
  try {
    const v: unknown = JSON.parse(texto);
    return Array.isArray(v) ? (v as T) : defecto;
  } catch {
    return defecto;
  }
}

export function configDeFila(f: FilaConfig): ConfigRacha {
  return {
    activa: Number(f.activa) === 1,
    centavosHora: Number(f.centavos_hora),
    rechazoMaxPct: Number(f.rechazo_max_pct),
    minutosGracia: Number(f.minutos_gracia),
    minutosAviso: Number(f.minutos_aviso),
    horasDia: Number(f.horas_dia),
    multiplicadores: leerJson(f.multiplicadores_json, RACHA_FABRICA.multiplicadores),
    bonos: leerJson(f.bonos_json, RACHA_FABRICA.bonos),
    canjePct: Math.min(50, Number(f.canje_pct)),
    venceDias: Number(f.vence_dias),
    topeMesPct: Number(f.tope_mes_pct),
  };
}

const CACHE_CONFIG = new WeakMap<D1Database, { en: number; filas: Map<string, FilaConfig> }>();
export const olvidarConfigRacha = (db: D1Database) => CACHE_CONFIG.delete(db);

async function filasConfig(db: D1Database): Promise<Map<string, FilaConfig>> {
  const guardado = CACHE_CONFIG.get(db);
  if (guardado && Date.now() - guardado.en < 60_000) return guardado.filas;
  const { results } = await db.prepare('SELECT * FROM racha_config').all<FilaConfig>();
  const filas = new Map(results.map((r) => [r.zona_id, r]));
  CACHE_CONFIG.set(db, { en: Date.now(), filas });
  return filas;
}

/** La configuración que rige en esa ciudad: la suya, la de todas («*») o la de fábrica. */
export async function configRacha(
  db: D1Database,
  zonaId: string | null,
  pais: string | null,
): Promise<ConfigRacha & { origen: 'ciudad' | 'todas' | 'fabrica' }> {
  const filas = await filasConfig(db);
  const propia = zonaId ? filas.get(zonaId) : undefined;
  if (propia) return { ...configDeFila(propia), origen: 'ciudad' };
  const todas = filas.get('*');
  if (todas) return { ...configDeFila(todas), origen: 'todas' };
  return {
    ...RACHA_FABRICA,
    activa: PAISES_RACHA_FABRICA.includes((pais ?? '').toUpperCase()),
    origen: 'fabrica',
  };
}

// ───────── Fechas de la ciudad ─────────

/** El inicio de un día AAAA-MM-DD de la ciudad, en UTC «AAAA-MM-DD HH:MM:SS». */
export function inicioDiaUtc(zonaHoraria: string | null, dia: string): string {
  const medio = new Date(`${dia}T12:00:00Z`);
  let desfaseMin: number;
  try {
    const partes = new Intl.DateTimeFormat('en-US', {
      timeZone: zonaHoraria || 'America/Caracas',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      day: '2-digit',
    }).formatToParts(medio);
    const v = (t: string) => Number(partes.find((p) => p.type === t)?.value ?? 0);
    // A las 12:00 UTC, ¿qué hora es allá? La diferencia es el desfase (días aparte).
    const diaAlla = v('day');
    let horas = v('hour') * 60 + v('minute') - 12 * 60;
    if (diaAlla !== medio.getUTCDate()) horas += diaAlla > medio.getUTCDate() ? 1440 : -1440;
    desfaseMin = horas;
  } catch {
    desfaseMin = 0;
  }
  return sql(new Date(Date.parse(`${dia}T00:00:00Z`) - desfaseMin * 60_000));
}

// ───────── Las horas de un día ─────────

/** Las horas de un día con sus minutos, lo perdido y las ofertas buenas y malas de cada hora. */
export async function horasDelDia(
  db: D1Database,
  conductorId: string,
  dia: string,
  zonaHoraria: string | null,
): Promise<HoraRacha[]> {
  const desde = inicioDiaUtc(zonaHoraria, dia);
  const hasta = inicioDiaUtc(zonaHoraria, diaSiguiente(dia));
  const [horas, ofertas] = await db.batch([
    db
      .prepare(
        'SELECT hora, minutos, perdidos FROM racha_horas WHERE conductor_id = ? AND dia = ? ORDER BY hora',
      )
      .bind(conductorId, dia),
    db
      .prepare(
        `SELECT creada_en AS en, estado FROM ofertas_operacion
          WHERE conductor_id = ?1 AND estado IN ('aceptada', 'rechazada', 'vencida')
            AND creada_en >= ?2 AND creada_en < ?3
         UNION ALL
         SELECT creada_en AS en, estado FROM ofertas
          WHERE repartidor_id = ?1 AND estado IN ('aceptada', 'rechazada', 'vencida')
            AND creada_en >= ?2 AND creada_en < ?3`,
      )
      .bind(conductorId, desde, hasta),
  ]);
  const porHora = new Map<number, HoraRacha>();
  for (const h of (horas?.results ?? []) as { hora: number; minutos: number; perdidos: number }[])
    porHora.set(Number(h.hora), {
      hora: Number(h.hora),
      minutos: Number(h.minutos),
      perdidos: Number(h.perdidos),
      ofertas: 0,
      malas: 0,
    });
  for (const o of (ofertas?.results ?? []) as { en: string; estado: string }[]) {
    const { hora } = fechaYHoraEn(zonaHoraria, fechaDe(o.en));
    const h = porHora.get(hora);
    // Una oferta en una hora sin minutos no cambia nada (esa hora no suma).
    if (!h) continue;
    h.ofertas += 1;
    if (o.estado !== 'aceptada') h.malas += 1;
  }
  return [...porHora.values()];
}

// ───────── El corte del reloj ─────────

type Candidato = {
  id: string;
  lat: number;
  lng: number;
  zona: string;
  zlat: number;
  zlng: number;
  radio: number;
  tz: string | null;
  pais: string;
};

const kmEntre = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r;
  const dLng = (b.lng - a.lng) * r;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
};

/**
 * Suma los minutos de este corte a los conductores conectados de verdad, sin pausa y dentro de su
 * ciudad, donde la racha está encendida. Devuelve a cuántos y cuántos minutos.
 */
export async function contarMinutos(db: D1Database, ahora = new Date()) {
  const marca = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(MARCA_CORTE)
    .first<{ valor: string }>();
  const antes = marca ? Date.parse(marca.valor) : NaN;
  const pasados = Number.isFinite(antes)
    ? Math.floor((ahora.getTime() - antes) / 60_000)
    : MINUTOS_CORTE;
  if (pasados < MINUTOS_CORTE) return { conductores: 0, minutos: 0, aplazado: true };
  const minutos = Math.min(MAX_MINUTOS_CORTE, pasados);
  const { results } = await db
    .prepare(
      `SELECT d.usuario_id AS id, d.lat, d.lng, z.id AS zona, z.lat AS zlat, z.lng AS zlng,
              z.radio_km AS radio, z.zona_horaria AS tz, z.pais
         FROM repartidores d JOIN usuarios u ON u.id = d.usuario_id
         JOIN zonas z ON z.id = COALESCE(d.zona_base_id, u.zona_id)
        WHERE ${SQL_CONECTADO_REAL} AND d.pausado = 0 AND d.lat IS NOT NULL AND d.lng IS NOT NULL
        LIMIT 3000`,
    )
    .all<Candidato>();
  const escribir: D1PreparedStatement[] = [];
  let conductores = 0;
  for (const c of results) {
    const cfg = await configRacha(db, c.zona, c.pais);
    if (!cfg.activa) continue;
    // Solo dentro de su ciudad.
    if (kmEntre(c, { lat: Number(c.zlat), lng: Number(c.zlng) }) > Number(c.radio)) continue;
    const { dia, hora } = fechaYHoraEn(c.tz, ahora);
    conductores += 1;
    escribir.push(
      db
        .prepare(
          `INSERT INTO racha_horas (conductor_id, dia, hora, minutos) VALUES (?1, ?2, ?3, ?4)
           ON CONFLICT(conductor_id, dia, hora) DO UPDATE SET minutos = MIN(60, racha_horas.minutos + excluded.minutos)`,
        )
        .bind(c.id, dia, hora, minutos),
      db
        .prepare('INSERT OR IGNORE INTO racha_dias (conductor_id, dia, zona_id) VALUES (?, ?, ?)')
        .bind(c.id, dia, c.zona),
    );
  }
  escribir.push(
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
      )
      .bind(MARCA_CORTE, ahora.toISOString()),
  );
  for (let i = 0; i < escribir.length; i += 50) await db.batch(escribir.slice(i, i + 50));
  return { conductores, minutos, aplazado: false };
}

export const AVISO_RACHA = (centavos: string, minutos: number) =>
  ({
    titulo: { es: 'Tu Racha Divoox te espera', en: 'Your Divoox Streak is waiting' },
    cuerpo: {
      es: `Llevas ${centavos} de descuento hoy. Vuelve a conectarte en ${minutos} minutos o pierdes lo de hoy.`,
      en: `You have ${centavos} off today. Go online again within ${minutos} minutes or you lose today’s.`,
    },
  }) as const;

const textoCentavos = (milicentavos: number, idioma: 'es' | 'en') => {
  const v = (Math.floor(milicentavos / 100) / 10).toLocaleString(
    idioma === 'en' ? 'en-US' : 'es-VE',
    {
      maximumFractionDigits: 1,
    },
  );
  return idioma === 'en' ? `${v}¢` : `${v} centavos`;
};

/**
 * Las desconexiones voluntarias recientes: a los minutos de aviso, la notificación; pasada la gracia,
 * pierde lo de hoy (si el día no estaba guardado). Una vez cada cosa por desconexión.
 */
export async function vigilarDesconexiones(
  env: Env | undefined,
  db: D1Database,
  ahora = new Date(),
) {
  const { results } = await db
    .prepare(
      `SELECT h.id, h.conductor_id AS conductor, h.en, h.motivo, d.conectado,
              COALESCE(d.zona_base_id, u.zona_id) AS zona, z.zona_horaria AS tz, z.pais
         FROM historial_conexion h
         JOIN repartidores d ON d.usuario_id = h.conductor_id
         JOIN usuarios u ON u.id = h.conductor_id
         LEFT JOIN zonas z ON z.id = COALESCE(d.zona_base_id, u.zona_id)
        WHERE h.evento = 'desconectado' AND h.motivo = 'conductor' AND h.en >= ?1 AND d.conectado = 0
          AND h.id = (SELECT MAX(x.id) FROM historial_conexion x
                       WHERE x.conductor_id = h.conductor_id AND x.evento = 'desconectado')
        LIMIT 300`,
    )
    .bind(sql(new Date(ahora.getTime() - 4 * 60 * 60_000)))
    .all<{
      id: number;
      conductor: string;
      en: string;
      motivo: string;
      conectado: number;
      zona: string | null;
      tz: string | null;
      pais: string | null;
    }>();
  let avisados = 0;
  let perdidos = 0;
  for (const h of results) {
    const cfg = await configRacha(db, h.zona, h.pais);
    if (!cfg.activa) continue;
    const minutos = (ahora.getTime() - fechaDe(h.en).getTime()) / 60_000;
    if (minutos < cfg.minutosAviso) continue;
    const { dia } = fechaYHoraEn(h.tz, fechaDe(h.en));
    const fila = await db
      .prepare(
        'SELECT cerrado, perdido_evento, aviso_evento FROM racha_dias WHERE conductor_id = ? AND dia = ?',
      )
      .bind(h.conductor, dia)
      .first<{ cerrado: number; perdido_evento: number | null; aviso_evento: number | null }>();
    if (!fila || Number(fila.cerrado) === 1) continue;
    const yaPerdio = Number(fila.perdido_evento ?? 0) >= Number(h.id);
    const yaAvisado = Number(fila.aviso_evento ?? 0) >= Number(h.id);
    if (yaPerdio) continue;
    const estado = await db
      .prepare('SELECT dias FROM racha_conductores WHERE conductor_id = ?')
      .bind(h.conductor)
      .first<{ dias: number }>();
    const r = resumenDia(
      await horasDelDia(db, h.conductor, dia, h.tz),
      Number(estado?.dias ?? 0) + 1,
      cfg,
    );
    if (r.milicentavos <= 0) continue;
    const motivo = h.motivo;
    if (
      pierdeElDia({
        motivo,
        minutosDesconectado: minutos,
        sigueDesconectado: Number(h.conectado) === 0,
        asegurado: r.cumplido,
        cfg,
      })
    ) {
      await db.batch([
        db
          .prepare('UPDATE racha_horas SET perdidos = minutos WHERE conductor_id = ? AND dia = ?')
          .bind(h.conductor, dia),
        db
          .prepare(
            "UPDATE racha_dias SET perdido_evento = ?, perdido_en = datetime('now') WHERE conductor_id = ? AND dia = ?",
          )
          .bind(h.id, h.conductor, dia),
      ]);
      perdidos += 1;
      continue;
    }
    if (motivo !== 'conductor' || r.cumplido || yaAvisado || minutos > cfg.minutosGracia) continue;
    const restan = Math.max(1, Math.ceil(cfg.minutosGracia - minutos));
    await db
      .prepare('UPDATE racha_dias SET aviso_evento = ? WHERE conductor_id = ? AND dia = ?')
      .bind(h.id, h.conductor, dia)
      .run();
    if (env)
      await notificar(env, db, h.conductor, (idioma) => {
        const a = AVISO_RACHA(textoCentavos(r.milicentavos, idioma), restan);
        const en = idioma === 'en';
        return {
          titulo: en ? a.titulo.en : a.titulo.es,
          cuerpo: en ? a.cuerpo.en : a.cuerpo.es,
          datos: { tipo: 'racha' },
        };
      }).catch((e: unknown) => console.error('racha: aviso', h.conductor, e));
    avisados += 1;
  }
  return { avisados, perdidos };
}

// ───────── El cierre de los días ─────────

type FichaRacha = {
  dias: number;
  mejor: number;
  protectores: number;
  ultimo_dia: string | null;
  zona: string | null;
  tz: string | null;
  pais: string | null;
  existe: number;
};

async function fichaRacha(db: D1Database, conductorId: string) {
  return db
    .prepare(
      `SELECT COALESCE(rc.dias, 0) AS dias, COALESCE(rc.mejor, 0) AS mejor,
              COALESCE(rc.protectores, 0) AS protectores, rc.ultimo_dia,
              COALESCE(d.zona_base_id, u.zona_id) AS zona, z.zona_horaria AS tz, z.pais,
              rc.conductor_id IS NOT NULL AS existe
         FROM usuarios u
         LEFT JOIN repartidores d ON d.usuario_id = u.id
         LEFT JOIN racha_conductores rc ON rc.conductor_id = u.id
         LEFT JOIN zonas z ON z.id = COALESCE(d.zona_base_id, u.zona_id)
        WHERE u.id = ?`,
    )
    .bind(conductorId)
    .first<FichaRacha>();
}

const sumarDias = (dia: string, n: number) =>
  new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/**
 * Cierra los días pasados de un conductor (hasta ayer, en su ciudad): racha, protector, bonos y lotes.
 * Idempotente y sin escrituras si no hay nada que cerrar.
 */
export async function cerrarDiasPendientes(
  db: D1Database,
  conductorId: string,
  ahora = new Date(),
) {
  const f = await fichaRacha(db, conductorId);
  if (!f) return null;
  const cfg = await configRacha(db, f.zona, f.pais);
  const hoy = fechaYHoraEn(f.tz, ahora).dia;
  const { results: abiertos } = await db
    .prepare(
      'SELECT dia FROM racha_dias WHERE conductor_id = ? AND cerrado = 0 AND dia < ? ORDER BY dia LIMIT 62',
    )
    .bind(conductorId, hoy)
    .all<{ dia: string }>();
  const conFila = new Set(abiertos.map((a) => a.dia));
  let estado = { dias: Number(f.dias), mejor: Number(f.mejor), protectores: Number(f.protectores) };
  // Desde el día después del último cerrado; sin racha en juego, se salta derecho al primer abierto.
  let d = f.ultimo_dia ? diaSiguiente(f.ultimo_dia) : (abiertos[0]?.dia ?? hoy);
  if (d < sumarDias(hoy, -DIAS_CIERRE_MAX)) d = sumarDias(hoy, -DIAS_CIERRE_MAX);
  const lote: D1PreparedStatement[] = [];
  let ultimo = f.ultimo_dia;
  let logro: LogroRacha | null = null;
  const vence = sql(new Date(ahora.getTime() + cfg.venceDias * 86_400_000));
  while (d < hoy) {
    const tieneFila = conFila.has(d);
    if (!tieneFila && estado.dias === 0) {
      // Nada en juego ese día: se salta al siguiente día con minutos (o se termina).
      const siguiente = abiertos.find((a) => a.dia > d)?.dia;
      ultimo = sumarDias(siguiente ?? hoy, -1);
      if (!siguiente) break;
      d = siguiente;
      continue;
    }
    const r = tieneFila
      ? resumenDia(await horasDelDia(db, conductorId, d, f.tz), estado.dias + 1, cfg)
      : {
          minutosValidos: 0,
          milicentavos: 0,
          cumplido: false,
          multiplicador: multiplicadorDelDia(estado.dias + 1, cfg),
        };
    const centavos = centavosDe(r.milicentavos);
    const cierre = cerrarDia(estado, r.cumplido, cfg);
    if (tieneFila)
      lote.push(
        db
          .prepare(
            `UPDATE racha_dias SET cerrado = 1, resultado = ?, minutos_validos = ?, multiplicador = ?,
               centavos = ?, bono_centavos = ?, cerrado_en = datetime('now')
             WHERE conductor_id = ? AND dia = ? AND cerrado = 0`,
          )
          .bind(
            cierre.resultado,
            r.minutosValidos,
            r.multiplicador,
            centavos,
            cierre.bonoCentavos,
            conductorId,
            d,
          ),
      );
    else
      lote.push(
        db
          .prepare(
            `INSERT OR IGNORE INTO racha_dias (conductor_id, dia, zona_id, cerrado, resultado, cerrado_en)
             VALUES (?, ?, ?, 1, ?, datetime('now'))`,
          )
          .bind(conductorId, d, f.zona, cierre.resultado),
      );
    for (const [origen, monto] of [
      ['dia', centavos],
      ['bono', cierre.bonoCentavos],
    ] as const)
      if (monto > 0)
        lote.push(
          db
            .prepare(
              `INSERT OR IGNORE INTO racha_lotes (id, conductor_id, zona_id, origen, dia, centavos, restante, vence_en, referencia)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .bind(
              crypto.randomUUID(),
              conductorId,
              f.zona,
              origen,
              d,
              monto,
              monto,
              vence,
              `racha:${origen}:${conductorId}:${d}`,
            ),
        );
    if (cierre.protectorGanado) logro = 'protector';
    else if (cierre.bonoCentavos > 0) logro = 'bono';
    else if (multiplicadorDelDia(cierre.dias + 1, cfg) > multiplicadorDelDia(estado.dias + 1, cfg))
      logro = 'multiplicador';
    estado = { dias: cierre.dias, mejor: cierre.mejor, protectores: cierre.protectores };
    ultimo = d;
    d = diaSiguiente(d);
  }
  const cambio =
    lote.length > 0 ||
    ultimo !== f.ultimo_dia ||
    estado.dias !== Number(f.dias) ||
    estado.protectores !== Number(f.protectores);
  if (!cambio) return { ...estado, cerrados: 0 };
  lote.push(
    db
      .prepare(
        `INSERT INTO racha_conductores (conductor_id, zona_id, dias, mejor, protectores, ultimo_dia, logro, logro_en)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, CASE WHEN ?7 IS NULL THEN NULL ELSE datetime('now') END)
         ON CONFLICT(conductor_id) DO UPDATE SET zona_id = excluded.zona_id, dias = excluded.dias,
           mejor = excluded.mejor, protectores = excluded.protectores, ultimo_dia = excluded.ultimo_dia,
           logro = COALESCE(excluded.logro, racha_conductores.logro),
           logro_en = COALESCE(excluded.logro_en, racha_conductores.logro_en),
           actualizado_en = datetime('now')`,
      )
      .bind(conductorId, f.zona, estado.dias, estado.mejor, estado.protectores, ultimo, logro),
  );
  await db.batch(lote);
  return { ...estado, cerrados: lote.length - 1 };
}

/** La tanda de cierres del corte: días abiertos ya pasados y rachas vivas sin minutos ayer. */
export async function cerrarDiasDelCorte(db: D1Database, ahora = new Date()) {
  // El día más adelantado del mundo: lo que sea anterior es candidato; cada uno se filtra por su ciudad.
  const limite = new Date(ahora.getTime() + 14 * 3_600_000).toISOString().slice(0, 10);
  const { results } = await db
    .prepare(
      `SELECT conductor_id AS id FROM (
         SELECT DISTINCT conductor_id FROM racha_dias WHERE cerrado = 0 AND dia < ?1
         UNION
         SELECT conductor_id FROM racha_conductores WHERE dias > 0 AND ultimo_dia < date(?1, '-1 day')
       ) LIMIT ?2`,
    )
    .bind(limite, CIERRES_POR_CORTE)
    .all<{ id: string }>();
  let cerrados = 0;
  for (const r of results) {
    const c = await cerrarDiasPendientes(db, r.id, ahora).catch((e: unknown) => {
      console.error('racha: cierre', r.id, e);
      return null;
    });
    cerrados += c?.cerrados ?? 0;
  }
  return { revisados: results.length, cerrados };
}

/** La tarea del reloj (cada minuto): minutos cada MINUTOS_CORTE, desconexiones y cierres. */
export async function correrRacha(env: Env | undefined, db: D1Database, ahora = new Date()) {
  const minutos = await contarMinutos(db, ahora);
  const desconexiones = await vigilarDesconexiones(env, db, ahora);
  const cierres = minutos.aplazado
    ? { revisados: 0, cerrados: 0 }
    : await cerrarDiasDelCorte(db, ahora);
  return { ...minutos, ...desconexiones, ...cierres };
}

// ───────── Saldo, tope y canje ─────────

/** Lo que tiene para usar (sin lo vencido) y lo próximo en vencer. */
export async function saldoRacha(db: D1Database, conductorId: string) {
  const f = await db
    .prepare(
      `SELECT COALESCE(SUM(restante), 0) AS saldo, MIN(CASE WHEN restante > 0 THEN vence_en END) AS vence
         FROM racha_lotes WHERE conductor_id = ? AND vence_en > datetime('now')`,
    )
    .bind(conductorId)
    .first<{ saldo: number; vence: string | null }>();
  return { centavos: Number(f?.saldo ?? 0), proximoVence: f?.vence ?? null };
}

const mesDe = (d: Date) => d.toISOString().slice(0, 7);
const mesAnterior = (mes: string) => {
  const [a, m] = mes.split('-').map(Number) as [number, number];
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`;
};

/** El tope del mes de la ciudad (lo calcula una vez al mes con el servicio del mes anterior). */
export async function topeMesCiudad(
  db: D1Database,
  zonaId: string,
  cfg: ConfigRacha,
  ahora = new Date(),
) {
  const mes = mesDe(ahora);
  const g = await db
    .prepare(
      'SELECT servicio_centavos, tope_centavos FROM racha_tope_mes WHERE zona_id = ? AND mes = ?',
    )
    .bind(zonaId, mes)
    .first<{ servicio_centavos: number; tope_centavos: number }>();
  if (g) return { mes, servicio: Number(g.servicio_centavos), tope: Number(g.tope_centavos) };
  const antes = mesAnterior(mes);
  // El servicio del mes anterior: las comisiones de Divoox de los conductores de esa ciudad (en dólares).
  const s = await db
    .prepare(
      `SELECT COALESCE(SUM(comision_centavos), 0) AS s FROM puntos_movimientos
        WHERE zona_id = ? AND anulado = 0 AND moneda = 'USD' AND substr(hecho_en, 1, 7) = ?`,
    )
    .bind(zonaId, antes)
    .first<{ s: number }>();
  const servicio = Number(s?.s ?? 0);
  const tope = topeDelMes(servicio, cfg);
  await db
    .prepare(
      'INSERT OR IGNORE INTO racha_tope_mes (zona_id, mes, servicio_centavos, tope_centavos) VALUES (?, ?, ?, ?)',
    )
    .bind(zonaId, mes, servicio, tope)
    .run();
  return { mes, servicio, tope };
}

const usadoMes = async (db: D1Database, zonaId: string, mes: string) =>
  Number(
    (
      await db
        .prepare(
          'SELECT COALESCE(SUM(centavos), 0) AS s FROM racha_canjes WHERE zona_id = ? AND mes = ?',
        )
        .bind(zonaId, mes)
        .first<{ s: number }>()
    )?.s ?? 0,
  );

/**
 * El canje: lo de la racha paga parte de la comisión de Divoox de ESE viaje terminado (hasta el 50 %),
 * dentro del tope del mes de la ciudad. Se devuelve al saldo prepago del conductor y sale de la parte
 * de Divoox en el libro. Una vez por viaje (la clave de `racha_canjes`); los lotes nunca quedan en
 * negativo (su CHECK frena el lote entero si dos viajes cobraran a la vez).
 */
export async function aplicarRachaAViaje(
  db: D1Database,
  p: {
    operacionId: string;
    conductorId: string;
    comisionCentavos: number;
    pais: string;
    moneda: string;
  },
  ahora = new Date(),
): Promise<number> {
  if (p.moneda.toUpperCase() !== 'USD' || !(p.comisionCentavos > 1)) return 0;
  const ya = await db
    .prepare('SELECT centavos FROM racha_canjes WHERE operacion_id = ?')
    .bind(p.operacionId)
    .first<{ centavos: number }>();
  if (ya) return Number(ya.centavos);
  const f = await fichaRacha(db, p.conductorId);
  if (!f?.zona) return 0;
  const { results: lotes } = await db
    .prepare(
      `SELECT id, restante FROM racha_lotes
        WHERE conductor_id = ? AND restante > 0 AND vence_en > datetime('now') ORDER BY vence_en, creado_en`,
    )
    .bind(p.conductorId)
    .all<{ id: string; restante: number }>();
  const saldo = lotes.reduce((s, l) => s + Number(l.restante), 0);
  if (saldo <= 0) return 0;
  const cfg = await configRacha(db, f.zona, f.pais);
  const tope = await topeMesCiudad(db, f.zona, cfg, ahora);
  const descuento = canjeDeViaje({
    comisionCentavos: p.comisionCentavos,
    saldoCentavos: saldo,
    topeRestanteCentavos: tope.tope - (await usadoMes(db, f.zona, tope.mes)),
    cfg,
  });
  if (descuento <= 0) return 0;
  const lote: D1PreparedStatement[] = [
    db
      .prepare(
        'INSERT INTO racha_canjes (operacion_id, conductor_id, zona_id, mes, comision_centavos, centavos) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .bind(p.operacionId, p.conductorId, f.zona, tope.mes, p.comisionCentavos, descuento),
  ];
  let falta = descuento;
  for (const l of lotes) {
    if (falta <= 0) break;
    const toma = Math.min(falta, Number(l.restante));
    lote.push(
      db.prepare('UPDATE racha_lotes SET restante = restante - ? WHERE id = ?').bind(toma, l.id),
    );
    falta -= toma;
  }
  const ref = `racha_canje:${p.operacionId}:${p.conductorId}`;
  lote.push(
    sentenciaLibro(db, {
      cuentaId: p.conductorId,
      bolsillo: 'prepago',
      pais: p.pais,
      moneda: p.moneda,
      monto: descuento,
      concepto: 'descuento_racha',
      referencia: `${ref}:prepago`,
    }),
    sentenciaLibro(db, {
      cuentaId: CUENTA_TUMBITE,
      bolsillo: 'comisiones',
      pais: p.pais,
      moneda: p.moneda,
      monto: -descuento,
      concepto: 'descuento_racha',
      referencia: `${ref}:divoox`,
    }),
  );
  try {
    await db.batch(lote);
    return descuento;
  } catch (e) {
    // Otro cobro del mismo viaje ya lo aplicó, o dos viajes a la vez tocaron el mismo lote: nada cambió.
    console.warn('racha: canje no aplicado', p.operacionId, String(e));
    return 0;
  }
}

// ───────── Lo que ve Driver ─────────

export type RachaDriver = {
  activa: boolean;
  dias: number;
  mejor: number;
  protectores: number;
  multiplicador: number;
  semana: DiaSemanaRacha[];
  hoy: {
    minutosValidos: number;
    milicentavos: number;
    horasMeta: number;
    asegurado: boolean;
    perdidoHoy: boolean;
  };
  saldo: { centavos: number; proximoVence: string | null };
  /** Desconectado por su cuenta con algo en juego: cuándo lo pierde (ISO). */
  enJuegoHasta: string | null;
  logro: { clave: LogroRacha; en: string } | null;
  reglas: {
    centavosHora: number;
    horasDia: number;
    minutosGracia: number;
    rechazoMaxPct: number;
    canjePct: number;
    venceDias: number;
    multiplicadores: { desde: number; milesimas: number }[];
    bonos: { dias: number; centavos: number }[];
  };
};

/** El estado de la racha para Driver (cierra antes lo pendiente; mirar no escribe si no hay nada). */
export async function rachaDeConductor(
  db: D1Database,
  conductorId: string,
  ahora = new Date(),
): Promise<RachaDriver | null> {
  await cerrarDiasPendientes(db, conductorId, ahora);
  const f = await fichaRacha(db, conductorId);
  if (!f) return null;
  const cfg = await configRacha(db, f.zona, f.pais);
  const hoy = fechaYHoraEn(f.tz, ahora).dia;
  const semana = semanaHasta(hoy);
  const [dias, logroFila] = await db.batch([
    db
      .prepare(
        'SELECT dia, cerrado, resultado, perdido_evento FROM racha_dias WHERE conductor_id = ? AND dia >= ? ORDER BY dia',
      )
      .bind(conductorId, semana[0]),
    db
      .prepare('SELECT logro, logro_en FROM racha_conductores WHERE conductor_id = ?')
      .bind(conductorId),
  ]);
  const porDia = new Map(
    (
      (dias?.results ?? []) as {
        dia: string;
        cerrado: number;
        resultado: string | null;
        perdido_evento: number | null;
      }[]
    ).map((d) => [d.dia, d]),
  );
  const r = resumenDia(await horasDelDia(db, conductorId, hoy, f.tz), Number(f.dias) + 1, cfg);
  // ¿Desconectado por su cuenta, con algo en juego y todavía a tiempo de volver?
  let enJuegoHasta: string | null = null;
  const ultima = await db
    .prepare(
      `SELECT h.en, h.motivo, d.conectado FROM historial_conexion h JOIN repartidores d ON d.usuario_id = h.conductor_id
        WHERE h.conductor_id = ? AND h.evento = 'desconectado' ORDER BY h.en DESC, h.id DESC LIMIT 1`,
    )
    .bind(conductorId)
    .first<{ en: string; motivo: string; conectado: number }>();
  const hoyFila = porDia.get(hoy);
  if (
    ultima &&
    ultima.motivo === 'conductor' &&
    Number(ultima.conectado) === 0 &&
    !r.cumplido &&
    r.milicentavos > 0 &&
    !hoyFila?.perdido_evento
  ) {
    const fin = fechaDe(ultima.en).getTime() + cfg.minutosGracia * 60_000;
    if (fin > ahora.getTime()) enJuegoHasta = new Date(fin).toISOString();
  }
  const logro = (logroFila?.results?.[0] ?? null) as {
    logro: string | null;
    logro_en: string | null;
  } | null;
  return {
    activa: cfg.activa,
    dias: Number(f.dias),
    mejor: Number(f.mejor),
    protectores: Number(f.protectores),
    multiplicador: r.multiplicador,
    semana: semana.map((dia) => {
      const x = porDia.get(dia);
      if (dia === hoy) return { dia, estado: r.cumplido ? 'cumplido' : 'hoy' };
      const res = x && Number(x.cerrado) === 1 ? x.resultado : null;
      return {
        dia,
        estado: res === 'cumplido' || res === 'protegido' || res === 'roto' ? res : 'vacio',
      };
    }),
    hoy: {
      minutosValidos: r.minutosValidos,
      milicentavos: r.milicentavos,
      horasMeta: cfg.horasDia,
      asegurado: r.cumplido,
      perdidoHoy: Boolean(hoyFila?.perdido_evento),
    },
    saldo: await saldoRacha(db, conductorId),
    enJuegoHasta,
    logro:
      logro?.logro && logro.logro_en
        ? { clave: logro.logro as LogroRacha, en: `${logro.logro_en.replace(' ', 'T')}Z` }
        : null,
    reglas: {
      centavosHora: cfg.centavosHora,
      horasDia: cfg.horasDia,
      minutosGracia: cfg.minutosGracia,
      rechazoMaxPct: cfg.rechazoMaxPct,
      canjePct: cfg.canjePct,
      venceDias: cfg.venceDias,
      multiplicadores: cfg.multiplicadores,
      bonos: cfg.bonos,
    },
  };
}

/** El historial de Driver: los últimos días, lo ganado y lo usado en viajes. */
export async function historialRacha(db: D1Database, conductorId: string) {
  const [dias, lotes, canjes] = await db.batch([
    db
      .prepare(
        `SELECT dia, cerrado, resultado, minutos_validos, multiplicador, centavos, bono_centavos, perdido_en
           FROM racha_dias WHERE conductor_id = ? ORDER BY dia DESC LIMIT 60`,
      )
      .bind(conductorId),
    db
      .prepare(
        'SELECT origen, dia, centavos, restante, vence_en FROM racha_lotes WHERE conductor_id = ? ORDER BY creado_en DESC LIMIT 60',
      )
      .bind(conductorId),
    db
      .prepare(
        'SELECT operacion_id, comision_centavos, centavos, creado_en FROM racha_canjes WHERE conductor_id = ? ORDER BY creado_en DESC LIMIT 60',
      )
      .bind(conductorId),
  ]);
  return {
    dias: (dias?.results ?? []) as {
      dia: string;
      cerrado: number;
      resultado: string | null;
      minutos_validos: number;
      multiplicador: number;
      centavos: number;
      bono_centavos: number;
      perdido_en: string | null;
    }[],
    lotes: (lotes?.results ?? []) as {
      origen: string;
      dia: string;
      centavos: number;
      restante: number;
      vence_en: string;
    }[],
    canjes: (canjes?.results ?? []) as {
      operacion_id: string;
      comision_centavos: number;
      centavos: number;
      creado_en: string;
    }[],
  };
}

// ───────── Superadmin y Gerente de Zona ─────────

/** Ranking de racha de una o varias ciudades (lo más largo arriba). */
export async function rankingRacha(db: D1Database, zonas: readonly string[] | null, limite = 50) {
  const donde = zonas ? `AND rc.zona_id IN (${zonas.map(() => '?').join(',') || "''"})` : '';
  const { results } = await db
    .prepare(
      `SELECT rc.conductor_id AS id, u.nombre, rc.zona_id AS zona, rc.dias, rc.mejor, rc.protectores,
              (SELECT COALESCE(SUM(l.restante), 0) FROM racha_lotes l
                WHERE l.conductor_id = rc.conductor_id AND l.vence_en > datetime('now')) AS saldo
         FROM racha_conductores rc JOIN usuarios u ON u.id = rc.conductor_id
        WHERE (rc.dias > 0 OR rc.mejor > 0) ${donde}
        ORDER BY rc.dias DESC, rc.mejor DESC LIMIT ${Math.max(1, Math.min(200, limite))}`,
    )
    .bind(...(zonas ?? []))
    .all<{
      id: string;
      nombre: string;
      zona: string;
      dias: number;
      mejor: number;
      protectores: number;
      saldo: number;
    }>();
  return results;
}

/** El costo del mes de cada ciudad: lo ganado, lo usado en comisiones, el tope y lo que queda vivo. */
export async function costoRachaMes(
  db: D1Database,
  zonas: readonly string[] | null,
  ahora = new Date(),
) {
  const mes = mesDe(ahora);
  const donde = (col: string) =>
    zonas ? `AND ${col} IN (${zonas.map(() => '?').join(',') || "''"})` : '';
  const [ganado, usado, vivo, topes] = await db.batch([
    db
      .prepare(
        `SELECT zona_id AS zona, COALESCE(SUM(centavos), 0) AS c FROM racha_lotes
          WHERE substr(creado_en, 1, 7) = ? ${donde('zona_id')} GROUP BY zona_id`,
      )
      .bind(mes, ...(zonas ?? [])),
    db
      .prepare(
        `SELECT zona_id AS zona, COALESCE(SUM(centavos), 0) AS c, COUNT(*) AS viajes FROM racha_canjes
          WHERE mes = ? ${donde('zona_id')} GROUP BY zona_id`,
      )
      .bind(mes, ...(zonas ?? [])),
    db
      .prepare(
        `SELECT zona_id AS zona, COALESCE(SUM(restante), 0) AS c FROM racha_lotes
          WHERE vence_en > datetime('now') ${donde('zona_id')} GROUP BY zona_id`,
      )
      .bind(...(zonas ?? [])),
    db
      .prepare(
        `SELECT zona_id AS zona, servicio_centavos, tope_centavos FROM racha_tope_mes WHERE mes = ? ${donde('zona_id')}`,
      )
      .bind(mes, ...(zonas ?? [])),
  ]);
  const filas = new Map<
    string,
    {
      zona: string;
      ganado: number;
      usado: number;
      viajes: number;
      vivo: number;
      tope: number | null;
      servicioMesAnterior: number | null;
    }
  >();
  const fila = (z: string) => {
    let x = filas.get(z);
    if (!x) {
      x = {
        zona: z,
        ganado: 0,
        usado: 0,
        viajes: 0,
        vivo: 0,
        tope: null,
        servicioMesAnterior: null,
      };
      filas.set(z, x);
    }
    return x;
  };
  for (const g of (ganado?.results ?? []) as { zona: string; c: number }[])
    fila(g.zona).ganado = Number(g.c);
  for (const g of (usado?.results ?? []) as { zona: string; c: number; viajes: number }[]) {
    fila(g.zona).usado = Number(g.c);
    fila(g.zona).viajes = Number(g.viajes);
  }
  for (const g of (vivo?.results ?? []) as { zona: string; c: number }[])
    fila(g.zona).vivo = Number(g.c);
  for (const g of (topes?.results ?? []) as {
    zona: string;
    servicio_centavos: number;
    tope_centavos: number;
  }[]) {
    fila(g.zona).tope = Number(g.tope_centavos);
    fila(g.zona).servicioMesAnterior = Number(g.servicio_centavos);
  }
  return { mes, ciudades: [...filas.values()].filter((f) => f.zona) };
}

/**
 * El canario del costo (/datos/salud): ningún lote en negativo ni con más de lo ganado, ningún canje
 * de más del 50 % de su comisión, y ninguna ciudad que este mes haya pasado su tope. Solo conteos.
 */
export async function saludRacha(db: D1Database, ahora = new Date()) {
  const mes = mesDe(ahora);
  const f = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM racha_lotes WHERE restante < 0 OR restante > centavos) AS lotesMal,
         (SELECT COUNT(*) FROM racha_canjes WHERE centavos * 2 > comision_centavos) AS canjesDeMas,
         (SELECT COUNT(*) FROM (
            SELECT c.zona_id, SUM(c.centavos) AS usado FROM racha_canjes c WHERE c.mes = ?1 GROUP BY c.zona_id
          ) u JOIN racha_tope_mes t ON t.zona_id = u.zona_id AND t.mes = ?1 WHERE u.usado > t.tope_centavos) AS ciudadesSobreTope,
         (SELECT COALESCE(SUM(centavos), 0) FROM racha_canjes WHERE mes = ?1) AS usadoMes,
         (SELECT COALESCE(SUM(restante), 0) FROM racha_lotes WHERE vence_en > datetime('now')) AS vivo`,
    )
    .bind(mes)
    .first<{
      lotesMal: number;
      canjesDeMas: number;
      ciudadesSobreTope: number;
      usadoMes: number;
      vivo: number;
    }>();
  const lotesMal = Number(f?.lotesMal ?? 0);
  const canjesDeMas = Number(f?.canjesDeMas ?? 0);
  const ciudadesSobreTope = Number(f?.ciudadesSobreTope ?? 0);
  return {
    estado: lotesMal + canjesDeMas + ciudadesSobreTope === 0 ? ('ok' as const) : ('falla' as const),
    lotesMal,
    canjesDeMas,
    ciudadesSobreTope,
    usadoMesCentavos: Number(f?.usadoMes ?? 0),
    saldoVivoCentavos: Number(f?.vivo ?? 0),
  };
}

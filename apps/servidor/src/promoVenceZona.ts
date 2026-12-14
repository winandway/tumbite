import { formatearMonto } from '@tumbite/compartido';
import type { Env } from './env';
import { nuevoId } from './cripto';
import { notificar } from './notificaciones';
import { regaloVigenteConductor, vencerRegaloConductor } from './regaloConductorVence';

/**
 * C-PROMO-VENCE-ZONA (11 dic 2026, decisión de Richard: «el saldo de promociones que se encuentre en
 * las billeteras de los usuarios que no lo hayan usado, después del día 12, va a tener 3 días para
 * caducar… y le debe de salir a ellos allí que en 3 días caduca… hasta el día 15 tienen para gastar el
 * saldo que tienen en Puerto Ordaz y San Félix»). Sirve para cualquier zona y campaña: cada regla dice
 * sus zonas, qué campañas vencen, si toca también el regalo de arranque del conductor, la fecha de fin
 * (UTC), desde cuándo la app muestra la cuenta regresiva y a qué horas sale el aviso al celular.
 *
 * Solo vence lo PROMOCIONAL: los lotes de regalo del Saldo Divoox (bienvenida, carga masiva, fidelidad,
 * regalo del equipo) y el regalo de arranque del conductor. Nunca el prepago del cliente, nunca lo que
 * el conductor recargó o ganó, nunca un lote de migración o de devolución (si hay duda, no vence). A
 * las cuentas de conductor no se les acorta su regalo de CLIENTE intacto: pasa a su saldo de conductor
 * (C-BONO-PASA-A-CONDUCTOR).
 *
 * - El corte mueve la fecha de vencimiento de cada lote (nunca la alarga) y guarda la de antes en
 *   `promo_vence_lotes`: el dueño lo revierte por cuenta o la regla entera. El vencimiento lo hacen las
 *   piezas de siempre (`vencerLotes`, `vencerRegaloConductor`): un movimiento «Promoción vencida» en el
 *   libro, nada se borra.
 * - Los lotes de la regla salen de los avisos genéricos de «vence en 3 días / hoy» (saldrían de noche):
 *   los avisos de la regla salen a las horas que ella dice, una vez por cuenta y hora.
 * - Vive en `config.promo_vence_zonas` (lista JSON). Sin la fila, se siembran las reglas iniciales que
 *   todavía no pasaron (hoy: Ciudad Guayana, 15 dic 2026).
 */
export const CLAVE_VENCE_ZONAS = 'promo_vence_zonas';

/** Las campañas del Saldo Divoox que una regla puede vencer (nunca prepago, migración ni devolución). */
export const ORIGENES_PROMO = ['bienvenida', 'masiva', 'fidelidad', 'regalo_manual'] as const;
export type OrigenPromo = (typeof ORIGENES_PROMO)[number];

export type ReglaVencePromo = {
  id: string;
  nombre: string;
  zonas: string[];
  origenes: OrigenPromo[];
  /**
   * Solo estas campañas (la `regla_id` del lote, p. ej. «bienvenida:VE-BOL-GUAYANA»). Vacía = todas
   * las de los orígenes elegidos.
   */
  reglas: string[];
  /** Avisa antes del fin (cuenta regresiva en la app y avisos al celular). Apagado: corta en silencio. */
  avisar: boolean;
  /**
   * Lo que ve la persona DESPUÉS del fin, donde estaba la tarjeta (C-PROMO-TERMINADA): un mensaje
   * amable, nunca «no lo usaste» ni «lo perdiste». Null: nada.
   */
  textoFin: {
    es: { titulo: string; cuerpo: string };
    en: { titulo: string; cuerpo: string };
  } | null;
  /** También el regalo de arranque de los conductores de esas zonas. */
  conductores: boolean;
  /** UTC «AAAA-MM-DD HH:MM:SS»: lo que quede sin usar vence a esta hora. */
  venceEn: string;
  /** UTC: desde aquí la app muestra el aviso con la cuenta regresiva. */
  avisoDesde: string;
  /** UTC: a estas horas sale el aviso al celular (una vez por cuenta y hora). */
  avisosCelular: string[];
  /** La hora de la ciudad (para «vence el 15 de diciembre» y los días que faltan). */
  zonaHoraria: string;
  activa: boolean;
};

/**
 * Las reglas de fábrica: se siembran una sola vez si `config` no tiene la fila (después manda el panel).
 * Guayana (cambio de orden de Richard del 11 dic: «el día 12, después de las 12 de la noche, se termina
 * la promoción… tiene que aparecer como promoción terminada y ya»): la bienvenida de lanzamiento de la
 * ciudad y el regalo general de 5 US$ que recibieron sus clientes terminan el 12 dic a las 23:59:59 de
 * Venezuela (UTC−4) = 13 dic 03:59:59 UTC, sin aviso antes, solo clientes (aclaración de Richard: «solo
 * se corta la promoción que ya le hemos dado a las personas que registraron sus cuentas en Guayana»; el
 * regalo de arranque de los conductores no se toca). Solo corta lo creado ANTES del fin: una promoción
 * nueva que empiece después no choca.
 */
export const REGLAS_VENCE_INICIALES: ReglaVencePromo[] = [
  {
    id: 'guayana-lanzamiento-12dic2026',
    nombre: 'Promoción de lanzamiento de Puerto Ordaz y San Félix terminada el 12 de diciembre',
    zonas: ['VE-BOL-GUAYANA'],
    origenes: ['bienvenida'],
    // La bienvenida de la ciudad y los 5 US$ generales que recibieron las cuentas de Guayana (el
    // filtro de zona deja fuera el regalo general de las demás ciudades).
    reglas: ['bienvenida:VE-BOL-GUAYANA', 'regalo-todas'],
    avisar: false,
    textoFin: {
      es: {
        titulo: 'Promoción de lanzamiento terminada',
        cuerpo: 'Gracias por estrenar Divoox con nosotros.',
      },
      en: {
        titulo: 'Launch promotion ended',
        cuerpo: 'Thank you for being among the first to ride with Divoox.',
      },
    },
    conductores: false,
    venceEn: '2026-12-13 03:59:59',
    avisoDesde: '2026-12-13 03:59:59',
    avisosCelular: [],
    zonaHoraria: 'America/Caracas',
    activa: true,
  },
];

const FECHA = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;
const ZONA_ID = /^[A-Z0-9-]{2,60}$/;

export const ahoraSql = (ahora: Date) => ahora.toISOString().replace('T', ' ').slice(0, 19);

/** Lo que el panel puede guardar. Devuelve el motivo si no sirve, o null. */
export function problemaRegla(r: ReglaVencePromo): string | null {
  if (!/^[a-z0-9-]{3,60}$/.test(r.id))
    return 'El nombre corto va en minúsculas, números y guiones.';
  if (!r.nombre.trim() || r.nombre.length > 160) return 'Escribe el nombre de la regla.';
  if (!r.zonas.length || r.zonas.length > 30 || !r.zonas.every((z) => ZONA_ID.test(z)))
    return 'Elige al menos una zona.';
  if (!r.origenes.length || !r.origenes.every((o) => ORIGENES_PROMO.includes(o)))
    return 'Elige al menos una campaña.';
  if (!FECHA.test(r.venceEn) || !FECHA.test(r.avisoDesde)) return 'Revisa las fechas.';
  if (r.avisar && r.avisoDesde >= r.venceEn)
    return 'El aviso tiene que empezar antes del vencimiento.';
  if (r.avisosCelular.length > 3 || !r.avisosCelular.every((a) => FECHA.test(a) && a < r.venceEn))
    return 'Los avisos al celular van antes del vencimiento (hasta tres).';
  if (r.reglas.length > 20 || !r.reglas.every((x) => /^[A-Za-z0-9:_-]{2,80}$/.test(x)))
    return 'Revisa los códigos de campaña.';
  if (
    r.textoFin &&
    ![r.textoFin.es, r.textoFin.en].every(
      (t) => t && t.titulo.trim() && t.titulo.length <= 80 && t.cuerpo.length <= 200,
    )
  )
    return 'Escribe el título del mensaje final en español y en inglés.';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: r.zonaHoraria }).format(0);
  } catch {
    return 'Esa zona horaria no existe.';
  }
  return null;
}

function limpiar(lista: unknown): ReglaVencePromo[] {
  if (!Array.isArray(lista)) return [];
  return lista
    .map((r: Partial<ReglaVencePromo>) =>
      r && typeof r === 'object'
        ? ({
            ...r,
            reglas: Array.isArray(r.reglas) ? r.reglas : [],
            avisar: typeof r.avisar === 'boolean' ? r.avisar : true,
            textoFin: r.textoFin ?? null,
          } as ReglaVencePromo)
        : r,
    )
    .filter(
      (r): r is ReglaVencePromo =>
        !!r &&
        typeof r === 'object' &&
        Array.isArray((r as ReglaVencePromo).zonas) &&
        Array.isArray((r as ReglaVencePromo).origenes) &&
        Array.isArray((r as ReglaVencePromo).avisosCelular) &&
        typeof (r as ReglaVencePromo).activa === 'boolean' &&
        typeof (r as ReglaVencePromo).conductores === 'boolean' &&
        typeof (r as ReglaVencePromo).nombre === 'string' &&
        typeof (r as ReglaVencePromo).zonaHoraria === 'string' &&
        problemaRegla(r as ReglaVencePromo) === null,
    );
}

export async function leerReglasVence(db: D1Database): Promise<ReglaVencePromo[]> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_VENCE_ZONAS)
    .first<{ valor: string }>();
  if (!f) return [];
  try {
    return limpiar(JSON.parse(f.valor));
  } catch {
    console.error('promo vence zona: la configuración no se puede leer');
    return [];
  }
}

/** Sin la fila, siembra las reglas de fábrica que todavía no pasaron (una sola vez). */
export async function sembrarReglasVence(db: D1Database, ahora = new Date()) {
  const vigentes = REGLAS_VENCE_INICIALES.filter((r) => r.venceEn > ahoraSql(ahora));
  if (!vigentes.length) return;
  await db
    .prepare('INSERT OR IGNORE INTO config (clave, valor) VALUES (?, ?)')
    .bind(CLAVE_VENCE_ZONAS, JSON.stringify(vigentes))
    .run();
}

export async function guardarReglasVence(
  db: D1Database,
  autorId: string,
  reglas: ReglaVencePromo[],
  motivo: string,
) {
  for (const r of reglas) {
    const p = problemaRegla(r);
    if (p) throw new Error(p);
  }
  if (new Set(reglas.map((r) => r.id)).size !== reglas.length)
    throw new Error('Dos reglas tienen el mismo nombre corto.');
  const antes = await leerReglasVence(db);
  await db.batch([
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?1, ?2)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
      )
      .bind(CLAVE_VENCE_ZONAS, JSON.stringify(reglas)),
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         VALUES (?, 'promo_vence_zonas', 'config:${CLAVE_VENCE_ZONAS}', ?, ?)`,
      )
      .bind(autorId, JSON.stringify(antes), JSON.stringify({ reglas, motivo })),
  ]);
  return leerReglasVence(db);
}

const marcas = (n: number, desde: number) =>
  Array.from({ length: n }, (_, i) => `?${desde + i}`).join(', ');

/**
 * Aplica una regla: anota los lotes que entran (con su fecha de antes) y les pone la fecha de la regla.
 * Nunca alarga una fecha ni toca lo revertido. Devuelve cuántos movió.
 *
 * C-PROMO-FIN-SE-CUMPLE (14 dic 2026, Richard por Gerencia: los clientes de Guayana seguían viendo la
 * tarjeta después del fin): sigue corriendo DESPUÉS del fin. Un lote de la campaña que no tenía saldo
 * cuando pasó la hora (estaba apartado para un viaje) y volvió después, o uno que se prorrogó al
 * devolverse, se corta en la pasada siguiente: lo de la promoción vence a la hora límite, sin excepción.
 * Solo entra lo creado ANTES del fin (una promoción nueva no choca).
 */
export async function aplicarReglaVence(db: D1Database, r: ReglaVencePromo) {
  if (!r.activa) return 0;
  const zonas = marcas(r.zonas.length, 3);
  const origenes = marcas(r.origenes.length, 3 + r.zonas.length);
  const campanas = r.reglas.length
    ? `AND l.regla_id IN (${marcas(r.reglas.length, 3 + r.zonas.length + r.origenes.length)})`
    : '';
  const binds = [r.id, r.venceEn, ...r.zonas, ...r.origenes, ...r.reglas];
  const sentencias = [
    db
      .prepare(
        `INSERT OR IGNORE INTO promo_vence_lotes (regla_id, tipo, lote_id, cuenta_id, vence_antes)
         SELECT ?1, 'cliente', l.id, l.cliente_id, l.vence_en FROM saldo_cliente_lotes l
          WHERE l.tipo = 'regalo' AND l.restante > 0 AND l.creado_en < ?2
            AND (l.vence_en IS NULL OR l.vence_en > ?2)
            AND l.origen IN (${origenes}) ${campanas}
            AND COALESCE(l.zona_id, (SELECT u.zona_id FROM usuarios u WHERE u.id = l.cliente_id)) IN (${zonas})
            AND NOT EXISTS (SELECT 1 FROM usuarios u WHERE u.id = l.cliente_id AND u.rol = 'repartidor')`,
      )
      .bind(...binds),
    db
      .prepare(
        `UPDATE saldo_cliente_lotes
            SET vence_en = ?2,
                aviso_3d_en = COALESCE(aviso_3d_en, datetime('now')),
                aviso_hoy_en = COALESCE(aviso_hoy_en, datetime('now'))
          WHERE id IN (SELECT p.lote_id FROM promo_vence_lotes p
                        WHERE p.regla_id = ?1 AND p.tipo = 'cliente' AND p.revertido_en IS NULL)
            AND restante > 0 AND (vence_en IS NULL OR vence_en > ?2)`,
      )
      .bind(r.id, r.venceEn),
  ];
  if (r.conductores)
    sentencias.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO promo_vence_lotes (regla_id, tipo, lote_id, cuenta_id, vence_antes)
           SELECT ?1, 'conductor', c.id, c.conductor_id, c.vence_en FROM cargas_saldo_conductor c
            WHERE c.tipo = 'regalo_nuevo' AND c.creado_en < ?2
              AND (c.vence_en IS NULL OR c.vence_en > ?2)
              AND c.zona_id IN (${marcas(r.zonas.length, 3)})
              AND NOT EXISTS (SELECT 1 FROM libro x WHERE x.referencia = 'vence-regalo:' || c.id)`,
        )
        .bind(r.id, r.venceEn, ...r.zonas),
      db
        .prepare(
          `UPDATE cargas_saldo_conductor SET vence_en = ?2
            WHERE id IN (SELECT p.lote_id FROM promo_vence_lotes p
                          WHERE p.regla_id = ?1 AND p.tipo = 'conductor' AND p.revertido_en IS NULL)
              AND (vence_en IS NULL OR vence_en > ?2)`,
        )
        .bind(r.id, r.venceEn),
    );
  const res = await db.batch(sentencias);
  return Number(res[1]?.meta.changes ?? 0) + Number(res[3]?.meta.changes ?? 0);
}

/** Días de calendario de la ciudad entre hoy y el día del vencimiento (0 = vence hoy). */
export function diasParaVencer(venceEn: string, ahora: Date, zonaHoraria: string): number {
  const dia = (d: Date) =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: zonaHoraria,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  const a = Date.parse(`${dia(ahora)}T00:00:00Z`);
  const b = Date.parse(`${dia(new Date(`${venceEn.replace(' ', 'T')}Z`))}T00:00:00Z`);
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

export type AvisoVence = {
  monto: number;
  moneda: string;
  venceEn: string;
  dias: number;
  /** «Tu saldo de promoción de 5,00 US$ vence el 15 de diciembre. Úsalo antes.» */
  texto: string;
  /** «Vence en 3 días» / «Vence mañana» / «Vence hoy». */
  cuenta: string;
};

/** Las palabras del aviso (es y en), con la fecha en la hora de la ciudad. */
export function textosAvisoVence(
  p: { monto: number; moneda: string; venceEn: string; zonaHoraria: string },
  idioma: 'es' | 'en',
  ahora = new Date(),
): Omit<AvisoVence, 'monto' | 'moneda' | 'venceEn'> {
  const en = idioma === 'en';
  const dias = diasParaVencer(p.venceEn, ahora, p.zonaHoraria);
  const fecha = new Date(`${p.venceEn.replace(' ', 'T')}Z`).toLocaleDateString(
    en ? 'en-US' : 'es-US',
    { day: 'numeric', month: 'long', timeZone: p.zonaHoraria },
  );
  const m = formatearMonto(p.monto, p.moneda, idioma);
  return {
    dias,
    texto: en
      ? `Your ${m} promo balance expires on ${fecha}. Use it before then.`
      : `Tu saldo de promoción de ${m} vence el ${fecha}. Úsalo antes.`,
    cuenta:
      dias === 0
        ? en
          ? 'Expires today'
          : 'Vence hoy'
        : dias === 1
          ? en
            ? 'Expires tomorrow'
            : 'Vence mañana'
          : en
            ? `Expires in ${dias} days`
            : `Vence en ${dias} días`,
  };
}

/** Lo que le queda a una cuenta de la regla: cliente, sus lotes; conductor, su regalo de arranque. */
async function quedaEnRegla(
  db: D1Database,
  r: ReglaVencePromo,
  cuenta: { id: string; rol: string },
): Promise<number> {
  if (cuenta.rol === 'repartidor') {
    if (!r.conductores) return 0;
    const g = await regaloVigenteConductor(db, cuenta.id);
    return g && g.venceEn === r.venceEn ? g.monto : 0;
  }
  const f = await db
    .prepare(
      `SELECT COALESCE(SUM(l.restante), 0) AS s FROM promo_vence_lotes p
         JOIN saldo_cliente_lotes l ON l.id = p.lote_id
        WHERE p.regla_id = ? AND p.tipo = 'cliente' AND p.cuenta_id = ? AND p.revertido_en IS NULL
          AND l.restante > 0 AND l.vence_en = ? AND l.vence_en > datetime('now')`,
    )
    .bind(r.id, cuenta.id, r.venceEn)
    .first<{ s: number }>();
  return Number(f?.s ?? 0);
}

/**
 * El aviso para la pantalla (billetera, tarjeta regalo y saldo del conductor), o null: solo desde
 * `avisoDesde` hasta el fin, y solo si a la cuenta le queda saldo de promoción de la regla.
 */
export async function avisoVenceDeCuenta(
  db: D1Database,
  cuenta: { id: string; rol: string },
  idioma: 'es' | 'en',
  ahora = new Date(),
): Promise<AvisoVence | null> {
  const t = ahoraSql(ahora);
  for (const r of await leerReglasVence(db)) {
    if (!r.activa || !r.avisar || t < r.avisoDesde || t >= r.venceEn) continue;
    const monto = await quedaEnRegla(db, r, cuenta);
    if (monto <= 0) continue;
    const base = { monto, moneda: 'USD', venceEn: r.venceEn };
    return { ...base, ...textosAvisoVence({ ...base, zonaHoraria: r.zonaHoraria }, idioma, ahora) };
  }
  return null;
}

/** Días que se muestra el mensaje de «promoción terminada» después del fin. */
export const DIAS_MENSAJE_FIN = 30;

/**
 * C-PROMO-TERMINADA: el mensaje amable para quien tenía saldo de la promoción cuando terminó (la regla
 * tiene `textoFin`), durante DIAS_MENSAJE_FIN días después del fin. Null si no le toca.
 */
export async function promoTerminadaDeCuenta(
  db: D1Database,
  cuentaId: string,
  idioma: 'es' | 'en',
  ahora = new Date(),
): Promise<{ titulo: string; cuerpo: string } | null> {
  const t = ahoraSql(ahora);
  const hasta = (fin: string) =>
    ahoraSql(new Date(Date.parse(`${fin.replace(' ', 'T')}Z`) + DIAS_MENSAJE_FIN * 86_400_000));
  for (const r of await leerReglasVence(db)) {
    if (!r.activa || !r.textoFin || t < r.venceEn || t >= hasta(r.venceEn)) continue;
    const f = await db
      .prepare(
        `SELECT 1 AS si FROM promo_vence_lotes p
          WHERE p.regla_id = ? AND p.cuenta_id = ? AND p.revertido_en IS NULL LIMIT 1`,
      )
      .bind(r.id, cuentaId)
      .first<{ si: number }>();
    if (f) return idioma === 'en' ? r.textoFin.en : r.textoFin.es;
  }
  return null;
}

/**
 * Los lotes del cliente que vencen por una regla SIN aviso: su fecha no se muestra («vence el …»)
 * antes del corte (Richard: no se avisa lo que no se pidió avisar).
 */
export async function lotesSilenciosos(db: D1Database, clienteId: string): Promise<Set<string>> {
  const reglas = (await leerReglasVence(db)).filter((r) => !r.avisar).map((r) => r.id);
  if (!reglas.length) return new Set();
  const { results } = await db
    .prepare(
      `SELECT lote_id FROM promo_vence_lotes
        WHERE cuenta_id = ?1 AND revertido_en IS NULL AND regla_id IN (${marcas(reglas.length, 2)})`,
    )
    .bind(clienteId, ...reglas)
    .all<{ lote_id: string }>();
  return new Set(results.map((x) => x.lote_id));
}

/** Cuentas por vuelta del reloj para los avisos al celular y para vencer el regalo del conductor. */
export const AVISOS_VENCE_POR_VUELTA = 150;
export const CONDUCTORES_POR_VUELTA = 60;

/** Los avisos al celular de una regla (cada hora). Marca primero, avisa después: nunca dos veces. */
async function avisarRegla(env: Env | undefined, db: D1Database, r: ReglaVencePromo, ahora: Date) {
  const t = ahoraSql(ahora);
  if (!r.activa || !r.avisar || t >= r.venceEn) return 0;
  let enviados = 0;
  for (const [k, hora] of r.avisosCelular.entries()) {
    if (t < hora) continue;
    // Solo la hora más reciente que ya llegó: una que se pasó no sale después de la siguiente.
    if (r.avisosCelular.some((h) => h > hora && h <= t)) continue;
    const { results } = await db
      .prepare(
        `SELECT DISTINCT p.cuenta_id, p.tipo FROM promo_vence_lotes p
          WHERE p.regla_id = ?1 AND p.revertido_en IS NULL
            AND NOT EXISTS (SELECT 1 FROM promo_vence_avisos a
                             WHERE a.regla_id = ?1 AND a.cuenta_id = p.cuenta_id AND a.numero = ?2)
          LIMIT ${AVISOS_VENCE_POR_VUELTA}`,
      )
      .bind(r.id, k)
      .all<{ cuenta_id: string; tipo: 'cliente' | 'conductor' }>();
    if (!results.length) continue;
    await db.batch(
      results.map((x) =>
        db
          .prepare(
            'INSERT OR IGNORE INTO promo_vence_avisos (regla_id, cuenta_id, numero) VALUES (?, ?, ?)',
          )
          .bind(r.id, x.cuenta_id, k),
      ),
    );
    if (!env) continue;
    for (const x of results) {
      const cuenta = { id: x.cuenta_id, rol: x.tipo === 'conductor' ? 'repartidor' : 'cliente' };
      const monto = await quedaEnRegla(db, r, cuenta);
      if (monto <= 0) continue;
      try {
        await notificar(
          env,
          db,
          { id: x.cuenta_id, app: x.tipo === 'conductor' ? 'repartidor' : 'cliente' },
          (i) => {
            const a = textosAvisoVence(
              { monto, moneda: 'USD', venceEn: r.venceEn, zonaHoraria: r.zonaHoraria },
              i,
              ahora,
            );
            return {
              titulo:
                i === 'en'
                  ? `Your promo balance: ${a.cuenta.toLowerCase()}`
                  : `Tu saldo de promoción: ${a.cuenta.toLowerCase()}`,
              cuerpo: a.texto,
              datos: { tipo: x.tipo === 'conductor' ? 'saldo_conductor' : 'saldo_divoox' },
              canal: 'dinero',
            };
          },
        );
        enviados++;
      } catch (e) {
        console.error('promo vence zona: no salió el aviso', String(e));
      }
    }
  }
  return enviados;
}

/**
 * Pasado el fin, el regalo de arranque de los conductores de la regla vence aunque no abran la app (la
 * pieza de siempre, que también corre al mirar el saldo y antes de cada comisión).
 */
async function vencerConductoresRegla(db: D1Database, r: ReglaVencePromo, ahora: Date) {
  if (!r.conductores || ahoraSql(ahora) < r.venceEn) return 0;
  const { results } = await db
    .prepare(
      `SELECT DISTINCT p.cuenta_id FROM promo_vence_lotes p
        WHERE p.regla_id = ? AND p.tipo = 'conductor' AND p.revertido_en IS NULL
          AND NOT EXISTS (SELECT 1 FROM libro x WHERE x.referencia = 'vence-regalo:' || p.lote_id)
        LIMIT ${CONDUCTORES_POR_VUELTA}`,
    )
    .bind(r.id)
    .all<{ cuenta_id: string }>();
  let n = 0;
  for (const x of results) if (await vencerRegaloConductor(db, x.cuenta_id)) n++;
  return n;
}

/** La tarea del reloj (cada hora): siembra, corta, avisa y vence lo del conductor. */
export async function correrReglasVence(env: Env | undefined, db: D1Database, ahora = new Date()) {
  await sembrarReglasVence(db, ahora);
  let n = 0;
  for (const r of await leerReglasVence(db)) {
    n += await aplicarReglaVence(db, r);
    n += await avisarRegla(env, db, r, ahora);
    n += await vencerConductoresRegla(db, r, ahora);
  }
  return n;
}

/**
 * C-PROMO-FIN-SE-CUMPLE: lo que la regla todavía no alcanzó (saldo de su campaña vivo después del fin,
 * cuentas que todavía verían la tarjeta) y lo que se gastó de su campaña después del fin, por ciudad.
 * Solo lee.
 */
async function diagnosticoFin(db: D1Database, r: ReglaVencePromo) {
  const zonas = marcas(r.zonas.length, 2);
  const origenes = marcas(r.origenes.length, 2 + r.zonas.length);
  const campanas = r.reglas.length
    ? `AND l.regla_id IN (${marcas(r.reglas.length, 2 + r.zonas.length + r.origenes.length)})`
    : '';
  const binds = [r.venceEn, ...r.zonas, ...r.origenes, ...r.reglas];
  const deLaCampana = `l.tipo = 'regalo' AND l.creado_en < ?1
            AND l.origen IN (${origenes}) ${campanas}
            AND COALESCE(l.zona_id, (SELECT u.zona_id FROM usuarios u WHERE u.id = l.cliente_id)) IN (${zonas})
            AND NOT EXISTS (SELECT 1 FROM usuarios u WHERE u.id = l.cliente_id AND u.rol = 'repartidor')`;
  const [vivos, gasto] = await db.batch([
    db
      .prepare(
        `SELECT COUNT(DISTINCT l.cliente_id) AS n, COALESCE(SUM(l.restante), 0) AS s
           FROM saldo_cliente_lotes l
          WHERE ${deLaCampana} AND l.restante > 0
            AND (l.vence_en IS NULL OR l.vence_en > MAX(?1, datetime('now')))`,
      )
      .bind(...binds),
    db
      .prepare(
        `SELECT COALESCE(l.zona_id, (SELECT u.zona_id FROM usuarios u WHERE u.id = l.cliente_id)) AS zona,
                COUNT(DISTINCT c.cliente_id) AS n, COALESCE(SUM(c.monto), 0) AS s
           FROM saldo_cliente_consumos c JOIN saldo_cliente_lotes l ON l.id = c.lote_id
          WHERE ${deLaCampana} AND c.tipo IN ('uso', 'devolucion') AND c.creado_en >= ?1
          GROUP BY 1`,
      )
      .bind(...binds),
  ]);
  const f = (vivos?.results?.[0] ?? {}) as { n?: number; s?: number };
  return {
    vivosDespuesDelFin: { cuentas: Number(f.n ?? 0), saldo: Number(f.s ?? 0) },
    gastadoDespuesDelFin: ((gasto?.results ?? []) as { zona: string; n: number; s: number }[]).map(
      (x) => ({ zona: x.zona, cuentas: Number(x.n), monto: Number(x.s) }),
    ),
  };
}

/** Para el panel: por regla, cuántas cuentas y cuánto saldo de promoción le queda por vencer o venció. */
export async function resumenReglasVence(db: D1Database) {
  const reglas = await leerReglasVence(db);
  const out = [];
  for (const r of reglas) {
    const [cli, con, ven] = await db.batch([
      db
        .prepare(
          `SELECT COUNT(DISTINCT p.cuenta_id) AS n, COALESCE(SUM(l.restante), 0) AS s FROM promo_vence_lotes p
             JOIN saldo_cliente_lotes l ON l.id = p.lote_id
            WHERE p.regla_id = ? AND p.tipo = 'cliente' AND p.revertido_en IS NULL AND l.restante > 0`,
        )
        .bind(r.id),
      db
        .prepare(
          `SELECT COUNT(DISTINCT p.cuenta_id) AS n FROM promo_vence_lotes p
            WHERE p.regla_id = ? AND p.tipo = 'conductor' AND p.revertido_en IS NULL
              AND NOT EXISTS (SELECT 1 FROM libro x WHERE x.referencia = 'vence-regalo:' || p.lote_id)`,
        )
        .bind(r.id),
      db
        .prepare(
          `SELECT COALESCE(SUM(l.vencido), 0) AS s FROM promo_vence_lotes p
             JOIN saldo_cliente_lotes l ON l.id = p.lote_id
            WHERE p.regla_id = ? AND p.tipo = 'cliente' AND p.revertido_en IS NULL`,
        )
        .bind(r.id),
    ]);
    const uno = (x: D1Result | undefined) => (x?.results?.[0] ?? {}) as { n?: number; s?: number };
    const d = await diagnosticoFin(db, r);
    out.push({
      regla: r,
      clientes: Number(uno(cli).n ?? 0),
      saldoClientes: Number(uno(cli).s ?? 0),
      conductores: Number(uno(con).n ?? 0),
      vencidoClientes: Number(uno(ven).s ?? 0),
      ...d,
    });
  }
  return out;
}

/**
 * La reversa del dueño: la regla entera o una sola cuenta. Lo que todavía no venció vuelve a su fecha de
 * antes. Lo del cliente que ya venció vuelve como un lote nuevo («devolución» en el libro) con su fecha
 * de antes (o 7 días si ya pasó); lo del conductor que ya venció vuelve con un asiento que anula el de
 * vencimiento. Nada se borra; todo queda en la auditoría. Idempotente por cuenta y lote.
 */
export async function revertirReglaVence(
  db: D1Database,
  autorId: string,
  p: { reglaId: string; cuentaId?: string | null; motivo: string },
) {
  const filtro = p.cuentaId ? 'AND p.cuenta_id = ?2' : '';
  const binds = p.cuentaId ? [p.reglaId, p.cuentaId] : [p.reglaId];
  const { results } = await db
    .prepare(
      `SELECT p.tipo, p.lote_id, p.cuenta_id, p.vence_antes FROM promo_vence_lotes p
        WHERE p.regla_id = ?1 AND p.revertido_en IS NULL ${filtro} LIMIT 500`,
    )
    .bind(...binds)
    .all<{
      tipo: 'cliente' | 'conductor';
      lote_id: string;
      cuenta_id: string;
      vence_antes: string | null;
    }>();
  const fechaDeVuelta = (antes: string | null) =>
    antes && antes > ahoraSql(new Date()) ? antes : null;
  const s: D1PreparedStatement[] = [];
  for (const x of results) {
    const vuelta = fechaDeVuelta(x.vence_antes);
    if (x.tipo === 'cliente') {
      const nuevo = nuevoId();
      const ref = `revierte-promo:${p.reglaId}:${x.lote_id}`;
      s.push(
        // Lo que ya venció vuelve como un lote propio (el lote vencido no recibe devoluciones).
        db
          .prepare(
            `INSERT OR IGNORE INTO saldo_cliente_lotes (id, cliente_id, moneda, tipo, origen, regla_id, zona_id, monto_inicial, restante, vence_en, movimiento_ref)
             SELECT ?1, l.cliente_id, l.moneda, 'regalo', 'devolucion', l.regla_id, l.zona_id, l.vencido, l.vencido,
                    COALESCE(?3, datetime('now', '+7 days')), ?4
               FROM saldo_cliente_lotes l WHERE l.id = ?2 AND l.vencido > 0`,
          )
          .bind(nuevo, x.lote_id, vuelta, ref),
        db
          .prepare(
            `INSERT OR IGNORE INTO saldo_cliente_movimientos (id, cliente_id, monto, moneda, concepto, referencia, motivo, autor_id)
             SELECT ?1, l.cliente_id, l.monto_inicial, l.moneda, 'devolucion', l.movimiento_ref, 'Promoción devuelta por el equipo', ?3
               FROM saldo_cliente_lotes l WHERE l.id = ?2`,
          )
          .bind(nuevoId(), nuevo, autorId),
        // Lo que no venció vuelve a su fecha de antes (o queda sin fecha si nunca tuvo).
        db
          .prepare(
            `UPDATE saldo_cliente_lotes SET vence_en = ?2, aviso_3d_en = NULL, aviso_hoy_en = NULL
              WHERE id = ?1 AND restante > 0 AND (vence_en IS NULL OR vence_en > datetime('now'))`,
          )
          .bind(x.lote_id, vuelta),
      );
    } else {
      s.push(
        db
          .prepare(
            `INSERT OR IGNORE INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
             SELECT lower(hex(randomblob(16))), v.cuenta_id, v.bolsillo, v.pais, v.moneda, -v.monto,
                    'vence_regalo_nuevo', 'revierte-promo:' || ?2 || ':' || ?1
               FROM libro v WHERE v.referencia = 'vence-regalo:' || ?1 AND v.monto < 0`,
          )
          .bind(x.lote_id, p.reglaId),
        db
          .prepare(
            `UPDATE cargas_saldo_conductor SET vence_en = ?2
              WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM libro x WHERE x.referencia = 'vence-regalo:' || ?1)`,
          )
          .bind(x.lote_id, vuelta),
      );
    }
    s.push(
      db
        .prepare(
          "UPDATE promo_vence_lotes SET revertido_en = datetime('now'), revertido_por = ?3 WHERE regla_id = ?1 AND lote_id = ?2",
        )
        .bind(p.reglaId, x.lote_id, autorId),
    );
  }
  s.push(
    db
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
         VALUES (?, 'promo_vence_revertir', ?, NULL, ?)`,
      )
      .bind(
        autorId,
        `promo_vence:${p.reglaId}`,
        JSON.stringify({ cuentaId: p.cuentaId ?? null, lotes: results.length, motivo: p.motivo }),
      ),
  );
  await db.batch(s);
  return results.length;
}

/**
 * Lo que Camila sabe de los vencimientos vigentes (solo mientras corren), para responder «¿por qué
 * venció mi saldo?» o «¿hasta cuándo puedo usar mi regalo?». Las fechas salen de la regla.
 */
export async function venceParaCamila(db: D1Database, ahora = new Date()): Promise<string> {
  const t = ahoraSql(ahora);
  const lineas: string[] = [];
  for (const r of await leerReglasVence(db)) {
    const fin = Date.parse(`${r.venceEn.replace(' ', 'T')}Z`) + DIAS_MENSAJE_FIN * 86_400_000;
    if (!r.activa || (r.avisar ? t >= r.venceEn : ahora.getTime() >= fin)) continue;
    const { results } = await db
      .prepare(`SELECT nombre FROM zonas WHERE id IN (${r.zonas.map(() => '?').join(', ')})`)
      .bind(...r.zonas)
      .all<{ nombre: string }>();
    const fecha = new Date(`${r.venceEn.replace(' ', 'T')}Z`).toLocaleDateString('es-US', {
      day: 'numeric',
      month: 'long',
      timeZone: r.zonaHoraria,
    });
    if (!r.avisar) {
      lineas.push(
        `- Promoción en ${results.map((z) => z.nombre).join(', ') || r.zonas.join(', ')}: termina el ${fecha} a las 11:59 p. m., hora de la ciudad. Después de esa hora, si alguien pregunta por su saldo de esa promoción, explica con amabilidad que la promoción terminó y agradece que haya estrenado Divoox; nunca digas que no lo usó ni que lo perdió. Lo que la persona pagó, recargó o ganó no cambia. No lo anuncies antes si no te preguntan.`,
      );
      continue;
    }
    lineas.push(
      `- Saldo de promoción en ${results.map((z) => z.nombre).join(', ') || r.zonas.join(', ')}: el saldo de regalo que no se use vence el ${fecha} a las 11:59 p. m., hora de la ciudad. Solo vence lo promocional; lo que la persona pagó, recargó o ganó no vence. La app muestra cuánto vence y los días que faltan. Dilo solo si preguntan por su saldo, su regalo o promociones.`,
    );
  }
  return lineas.join('\n');
}

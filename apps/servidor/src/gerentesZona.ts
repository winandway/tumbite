import { zonaHorariaDe } from './agentesCaja';
import { repartirCiudad } from './ciudadDeSuGerente';
import {
  ACUERDO_GERENTE_ANTERIOR,
  ACUERDO_GERENTE_VERSION,
  type CargoGerente,
  type LiquidacionGerente,
  PORCENTAJES_GERENTE_FABRICA,
  type PorcentajesDeGerente,
  type PorcentajesGerente,
  type PorcentajesPropiosGerente,
  fraccionDe,
  parteDe,
  parteFraccion,
  porcentajesDeGerente,
  textoParteGerente,
  telefonoCanonico,
  textoAcuerdoGerente,
} from '@tumbite/compartido';
import { nuevoId } from './cripto';
import type { Env } from './env';
import { CUENTA_TUMBITE } from './internacional/libro';
import { notificar } from './notificaciones';
import { codigoDeEquipo, listarEquipos } from './programaReferidos';
import { gerenteOficialDe } from './equipoAutomatico';
import { asegurarPanelGerente, estadoPanelGerente } from './gerentePanel';
import { ErrorDatos } from './validar';
import { ahoraSql, politicaVigente } from './finanzas/politicas';

/**
 * C-GERENTE-ZONA (30 nov 2026, Richard: un Gerente de Zona por zona, con sus ganancias) — todos los
 * países. Fuente del modelo: `MODELO-GERENTE-DE-ZONA.md` de Gerencia.
 *
 * - El cargo vive en `gerentes_zona`: UN gerente activo por zona y UN cargo activo por persona (los dos
 *   candados son índices únicos de la base). Quitar el cargo pone `fin_en`; nada se borra.
 * - Gana desde el inicio del cargo, SIN vencimiento (acuerdo de fundador, C-ACUERDO-FUNDADOR): el % del saldo que VENDE su
 *   Punto Divoox (el agente con su mismo celular) y el % (más el extra si es Director) de lo que Divoox
 *   gana con los conductores de SU equipo, solo desde que cada uno entró. Por moneda, en centavos.
 * - Cada lunes el reloj deja la semana anterior «por pagar» (`gerente_liquidaciones`, idempotente por
 *   su llave única). El equipo la marca «pagada» con su referencia. Ningún dinero se mueve solo.
 */

/**
 * El fragmento SQL ÚNICO que dice si una cuenta tiene cargo activo (1 o 0). `idSql` es la expresión con
 * el id de la cuenta (p. ej. `u.id`). Lo usan todas las listas y fichas del panel (`esGerente`).
 */
export const esGerenteSql = (idSql: string) =>
  `EXISTS (SELECT 1 FROM gerentes_zona gz_activo WHERE gz_activo.usuario_id = ${idSql} AND gz_activo.fin_en IS NULL)`;

/** Cuáles de estas cuentas tienen cargo activo (una lectura para toda una página). */
export async function gerentesDeVarios(
  db: D1Database,
  ids: readonly string[],
): Promise<Set<string>> {
  const lista = [...new Set(ids)].slice(0, 500);
  if (!lista.length) return new Set();
  const { results } = await db
    .prepare(`SELECT value AS id FROM json_each(?) WHERE ${esGerenteSql('value')}`)
    .bind(JSON.stringify(lista))
    .all<{ id: string }>();
  return new Set(results.map((r) => r.id));
}

/** El enlace público del código (lo que lleva el QR). */
export const SITIO_PUBLICO_GERENTES = 'https://divoox.com';

const CLAVE_PORCENTAJES = 'gerentes:porcentajes';
export const CLAVE_ULTIMA_SEMANA = 'gerentes:ultima_semana_liquidada';

// ───────────────────────── Fechas (UTC, formato de SQLite) ─────────────────────────

const sqlFecha = (d: Date) => d.toISOString().slice(0, 19).replace('T', ' ');
const deSql = (s: string) => new Date(`${s.replace(' ', 'T')}Z`);

/** El lunes (UTC) de la semana de `d`, «AAAA-MM-DD». */
export function lunesDe(d: Date): string {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
  return x.toISOString().slice(0, 10);
}

/**
 * C-SEMANA-HORA-LOCAL (14 dic 2026, Richard por Gerencia): desde la semana del 14 dic, la semana del
 * Gerente se corta a la medianoche de la hora de SU ciudad (Venezuela, UTC-4), no a la medianoche
 * universal (que allá es el domingo a las 8 de la noche). Las semanas anteriores quedan como se
 * liquidaron (en UTC). La del cambio empieza donde terminó la anterior (lunes 00:00 UTC) y termina a la
 * medianoche local: ninguna hora queda sin contar ni se cuenta dos veces.
 */
export const CORTE_SEMANA_LOCAL = '2026-12-14';

/** Cuánto va adelantada (positivo) o atrasada (negativo) la hora de `tz` respecto a UTC, en ms. */
function desfaseMs(tz: string, ms: number): number {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(ms));
  const v = (t: string) => Number(partes.find((x) => x.type === t)?.value ?? 0);
  return Date.UTC(v('year'), v('month') - 1, v('day'), v('hour'), v('minute'), v('second')) - ms;
}

/** Las 00:00 de `dia` en la hora de `tz`, como fecha SQL en UTC. */
export function medianocheLocal(dia: string, tz: string): string {
  const base = Date.parse(`${dia}T00:00:00Z`);
  return sqlFecha(new Date(base - desfaseMs(tz, base - desfaseMs(tz, base))));
}

/** El lunes de la semana del Gerente en que cae `ahora` (local desde el corte; antes, UTC). */
export function semanaDe(ahora: Date, tz: string): string {
  const local = lunesDe(new Date(ahora.getTime() + desfaseMs(tz, ahora.getTime())));
  return local < CORTE_SEMANA_LOCAL ? lunesDe(ahora) : local;
}

/** La zona horaria de la ciudad del cargo (la misma que usa su caja; Venezuela si no la tiene). */
export const horaDeZona = (db: D1Database, zonaId: string) => zonaHorariaDe(db, zonaId);

export const masDias = (dia: string, n: number) => {
  const x = new Date(`${dia}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

/** Suma meses como SQLite (`datetime(x, '+N months')`). */
function masMeses(s: string, meses: number): string {
  const d = deSql(s);
  d.setUTCMonth(d.getUTCMonth() + meses);
  return sqlFecha(d);
}

// ───────────────────────── Porcentajes ─────────────────────────

export async function leerPorcentajes(db: D1Database): Promise<PorcentajesGerente> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_PORCENTAJES)
    .first<{ valor: string }>();
  if (!f) return { ...PORCENTAJES_GERENTE_FABRICA };
  try {
    const v = JSON.parse(f.valor) as Partial<PorcentajesGerente>;
    const n = (x: unknown, def: number) => (Number.isInteger(x) ? Number(x) : def);
    return {
      saldo: n(v.saldo, PORCENTAJES_GERENTE_FABRICA.saldo),
      equipo: n(v.equipo, PORCENTAJES_GERENTE_FABRICA.equipo),
      extraDirector: n(v.extraDirector, PORCENTAJES_GERENTE_FABRICA.extraDirector),
      // C-ACUERDO-FUNDADOR: el acuerdo de fundador no vence; unos meses viejos guardados no cuentan.
      meses: PORCENTAJES_GERENTE_FABRICA.meses,
    };
  } catch {
    console.error('gerentes: porcentajes ilegibles en config; se usan los de fábrica');
    return { ...PORCENTAJES_GERENTE_FABRICA };
  }
}

export async function guardarPorcentajes(
  db: D1Database,
  actorId: string,
  p: { saldo: number; equipo: number; extraDirector: number },
) {
  const antes = await leerPorcentajes(db);
  const despues: PorcentajesGerente = { ...antes, ...p };
  await db.batch([
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
      )
      .bind(CLAVE_PORCENTAJES, JSON.stringify(despues)),
    auditar(db, actorId, 'gerentes_porcentajes', CLAVE_PORCENTAJES, antes, despues),
  ]);
  return despues;
}

/** C-PORCENTAJE-POR-GERENTE: los porcentajes propios de una persona (null si no tiene). Solo lee. */
export async function leerPropios(
  db: D1Database,
  usuarioId: string,
): Promise<PorcentajesPropiosGerente | null> {
  const f = await db
    .prepare(
      'SELECT equipo, saldo, restaurantes, puntos_viaje, tasa_viaje, alcance FROM gerente_porcentajes WHERE usuario_id = ?',
    )
    .bind(usuarioId)
    .first<{
      equipo: number | null;
      saldo: number | null;
      restaurantes: number | null;
      puntos_viaje: number | null;
      tasa_viaje: number | null;
      alcance: 'equipo' | 'zona' | null;
    }>();
  if (!f) return null;
  const n = (x: number | null) => (x == null ? null : Number(x));
  return {
    equipo: n(f.equipo),
    saldo: n(f.saldo),
    restaurantes: n(f.restaurantes),
    puntosViaje: n(f.puntos_viaje),
    tasaViaje: n(f.tasa_viaje),
    alcance: f.alcance ?? null,
  };
}

/**
 * C-PUNTOS-COMISION-REAL (21 dic 2026, Richard: «que nosotros no lo engañemos y que no nos engañen a
 * nosotros») — todos los países. La comisión que Divoox cobra HOY por cada viaje en la zona (Moto y
 * Carro), leída de las mismas reglas que cobran (`politicas_financieras`), en centésimas (1000 = 10 %).
 * Devuelve las distintas que rigen: [] si no hay ninguna en porcentaje, [1000] si todas cobran igual,
 * [1000, 1500] si Moto y Carro cobran distinto. Solo lee.
 */
export async function comisionesViajeDeZona(db: D1Database, zonaId: string): Promise<number[]> {
  const z = await db
    .prepare('SELECT pais, moneda FROM zonas WHERE id = ?')
    .bind(zonaId)
    .first<{ pais: string; moneda: string | null }>();
  if (!z) return [];
  const pbs = new Set<number>();
  for (const servicio of ['ride', 'car'] as const) {
    const pol = await politicaVigente(db, {
      servicio,
      tipoCuenta: 'conductor',
      pais: z.pais,
      ciudad: zonaId,
      moneda: z.moneda || 'USD',
      en: ahoraSql(),
    });
    if (pol && pol.modalidad === 'prepago' && pol.regla.tipo === 'porcentaje')
      pbs.add(pol.regla.pb);
  }
  return [...pbs].sort((a, b) => a - b);
}

/**
 * C-PUNTOS-COMISION-REAL: con su parte en PUNTOS de cada viaje, la fracción de la comisión sale de la
 * comisión REAL de su zona, no de la que se escribió a mano. Antes, «5 puntos de una comisión del 15 %»
 * en una zona que cobra el 10 % pagaba 3,33 puntos (un tercio de la comisión) en vez de 5 (la mitad), y
 * si la ciudad cambiaba su comisión el Gerente cobraba otra cosa sin que nadie lo viera. Nunca pasa la
 * comisión entera. Sin regla clara en la zona (ninguna, o Moto y Carro distintos), queda la escrita.
 */
export async function conComisionReal(
  db: D1Database,
  zonaId: string,
  pg: PorcentajesDeGerente,
): Promise<PorcentajesDeGerente> {
  if (pg.puntosViaje == null) return pg;
  const reales = await comisionesViajeDeZona(db, zonaId);
  if (reales.length !== 1) return pg;
  const tasa = reales[0] ?? 0;
  if (tasa <= 0 || tasa === pg.tasaViaje) return pg;
  console.error(
    `gerentes: ${zonaId} cobra ${tasa / 100} % y el reparto decía ${(pg.tasaViaje ?? 0) / 100} %; se usa la real`,
  );
  const num = Math.min(pg.puntosViaje, tasa);
  return {
    ...pg,
    tasaViaje: tasa,
    fraccion: { num, den: tasa },
    equipo: Math.round((num * 100) / tasa),
  };
}

/** Los porcentajes que rigen para un cargo: los suyos, si no los generales. */
export async function porcentajesDelCargo(
  db: D1Database,
  g: Pick<FilaCargo, 'usuario_id' | 'cargo' | 'zona_id'>,
  p: PorcentajesGerente,
): Promise<PorcentajesDeGerente> {
  return conComisionReal(
    db,
    g.zona_id,
    porcentajesDeGerente(p, g.cargo, await leerPropios(db, g.usuario_id)),
  );
}

/**
 * C-PORCENTAJE-POR-GERENTE: el equipo de Divoox carga los porcentajes del contrato de UN Gerente, con
 * auditoría. Todo en null = vuelve a los generales (se borra su fila). Rige desde la próxima
 * liquidación y en la caja desde ya; lo ya liquidado no se toca.
 */
export async function guardarPropios(
  db: D1Database,
  id: string,
  actorId: string,
  d: PorcentajesPropiosGerente,
) {
  const g = await cargoPorId(db, id);
  if (!g) throw new ErrorDatos('No encontramos ese Gerente de Zona.', undefined, 404);
  const antes = await leerPropios(db, g.usuario_id);
  const puntos = d.puntosViaje ?? null;
  const tasa = d.tasaViaje ?? null;
  if ((puntos == null) !== (tasa == null))
    throw new ErrorDatos(
      'Escribe los puntos de cada viaje y la comisión del viaje, los dos.',
      'puntosViaje',
      422,
    );
  if (puntos != null && tasa != null && puntos > tasa)
    throw new ErrorDatos(
      'Los puntos de cada viaje no pueden pasar la comisión del viaje.',
      'puntosViaje',
      422,
    );
  if (puntos != null && tasa != null) {
    // C-PUNTOS-COMISION-REAL: los puntos se cuentan sobre la comisión que la zona cobra de verdad.
    const reales = await comisionesViajeDeZona(db, g.zona_id);
    const pct = (x: number) => String(x / 100).replace('.', ',');
    if (reales.length > 1)
      throw new ErrorDatos(
        `En esta zona Moto cobra ${pct(reales[0] ?? 0)} % y Carro ${pct(reales[1] ?? 0)} %: los puntos de cada viaje no cuadrarían con los dos. Usa el % de la comisión.`,
        'tasaViaje',
        422,
      );
    if (reales.length === 1 && reales[0] !== tasa)
      throw new ErrorDatos(
        `La comisión de cada viaje en esta zona es del ${pct(reales[0] ?? 0)} %, no del ${pct(tasa)} %. Escribe ${pct(reales[0] ?? 0)} en «Comisión del viaje».`,
        'tasaViaje',
        422,
      );
  }
  const alcance = d.alcance ?? null;
  const vacio =
    d.equipo == null && d.saldo == null && d.restaurantes == null && puntos == null && !alcance;
  if (!vacio)
    await exigirRepartoCabe(db, g, { ...d, puntosViaje: puntos, tasaViaje: tasa, alcance });
  const despues = vacio ? null : { ...d, puntosViaje: puntos, tasaViaje: tasa, alcance };
  await db.batch([
    vacio
      ? db.prepare('DELETE FROM gerente_porcentajes WHERE usuario_id = ?').bind(g.usuario_id)
      : db
          .prepare(
            `INSERT INTO gerente_porcentajes (usuario_id, equipo, saldo, restaurantes, puntos_viaje, tasa_viaje,
               alcance, actualizado_por)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(usuario_id) DO UPDATE SET equipo = excluded.equipo, saldo = excluded.saldo,
               restaurantes = excluded.restaurantes, puntos_viaje = excluded.puntos_viaje,
               tasa_viaje = excluded.tasa_viaje, alcance = excluded.alcance,
               actualizado_por = excluded.actualizado_por, actualizado_en = datetime('now')`,
          )
          .bind(g.usuario_id, d.equipo, d.saldo, d.restaurantes, puntos, tasa, alcance, actorId),
    auditar(db, actorId, 'gerente_porcentajes_propios', g.id, antes, despues),
  ]);
  return vistaPorId(db, id);
}

/**
 * C-REPARTO-ZONA (9 dic 2026, Richard): lo que se llevan los Gerentes de una zona de UN mismo viaje nunca
 * pasa el 100 % de la comisión. Peor caso de un viaje: todos los que cobran de toda la zona, más el que
 * más cobra de su propio equipo. Se mira con lo que quedaría guardado para este Gerente.
 */
async function exigirRepartoCabe(db: D1Database, g: FilaCargo, nuevos: PorcentajesPropiosGerente) {
  const general = await leerPorcentajes(db);
  const { results } = await db
    .prepare(
      `SELECT ${COLS_CARGO} FROM gerentes_zona g WHERE g.zona_id = ? AND g.fin_en IS NULL LIMIT 50`,
    )
    .bind(g.zona_id)
    .all<FilaCargo>();
  let deZona = 0;
  let maxEquipo = 0;
  for (const x of results) {
    const propios = x.id === g.id ? nuevos : await leerPropios(db, x.usuario_id);
    const pg = porcentajesDeGerente(general, x.cargo, propios);
    const f = fraccionDe(pg);
    if (pg.alcance === 'zona') deZona += f;
    else maxEquipo = Math.max(maxEquipo, f);
  }
  if (deZona + maxEquipo > 1 + 1e-9)
    throw new ErrorDatos(
      'Con esos porcentajes, los Gerentes de esta zona se llevarían más del 100 % de la comisión de un viaje. Bájalos.',
      'equipo',
      422,
    );
}

function auditar(
  db: D1Database,
  actorId: string,
  accion: string,
  objeto: string,
  antes: unknown,
  despues: unknown,
) {
  return db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(
      actorId,
      accion,
      objeto,
      antes == null ? null : JSON.stringify(antes),
      JSON.stringify(despues),
    );
}

// ───────────────────────── El cargo ─────────────────────────

export type FilaCargo = {
  id: string;
  usuario_id: string;
  zona_id: string;
  equipo_id: string;
  cargo: CargoGerente;
  inicio_en: string;
  fin_en: string | null;
  motivo_fin: string | null;
  acuerdo_version: string | null;
  acuerdo_aceptado_en: string | null;
};

const COLS_CARGO =
  'g.id, g.usuario_id, g.zona_id, g.equipo_id, g.cargo, g.inicio_en, g.fin_en, g.motivo_fin, g.acuerdo_version, g.acuerdo_aceptado_en';

export async function cargoPorId(db: D1Database, id: string) {
  return db
    .prepare(`SELECT ${COLS_CARGO} FROM gerentes_zona g WHERE g.id = ?`)
    .bind(id)
    .first<FilaCargo>();
}

async function cargoActivo(db: D1Database, id: string): Promise<FilaCargo> {
  const g = await cargoPorId(db, id);
  if (!g || g.fin_en)
    throw new ErrorDatos('Ese Gerente de Zona ya no tiene el cargo.', undefined, 404);
  return g;
}

/**
 * El cargo activo de una cuenta (o null). C-GERENTE-DOS-ZONAS: una persona puede tener un cargo por
 * zona; sin `zonaId` devuelve el PRINCIPAL (el más antiguo), con `zonaId` el de esa zona.
 */
export async function cargoDeUsuario(db: D1Database, usuarioId: string, zonaId?: string | null) {
  return db
    .prepare(
      `SELECT ${COLS_CARGO} FROM gerentes_zona g WHERE g.usuario_id = ?1 AND g.fin_en IS NULL
          AND (?2 IS NULL OR g.zona_id = ?2)
        ORDER BY g.inicio_en, g.id LIMIT 1`,
    )
    .bind(usuarioId, zonaId ?? null)
    .first<FilaCargo>();
}

/** C-GERENTE-DOS-ZONAS: todos los cargos activos de una cuenta (uno por zona), el principal primero. */
export async function cargosDeUsuario(db: D1Database, usuarioId: string) {
  const { results } = await db
    .prepare(
      `SELECT ${COLS_CARGO} FROM gerentes_zona g WHERE g.usuario_id = ? AND g.fin_en IS NULL
        ORDER BY g.inicio_en, g.id`,
    )
    .bind(usuarioId)
    .all<FilaCargo>();
  return results;
}

/** C-GERENTE-OFICIAL: ¿su ciudad tiene varios Gerentes activos? ¿es él el oficial? */
async function oficialEnZona(db: D1Database, g: Pick<FilaCargo, 'zona_id' | 'usuario_id'>) {
  const [n, oficial] = await Promise.all([
    db
      .prepare('SELECT COUNT(*) AS n FROM gerentes_zona WHERE zona_id = ? AND fin_en IS NULL')
      .bind(g.zona_id)
      .first<{ n: number }>(),
    gerenteOficialDe(db, g.zona_id),
  ]);
  return { variosEnZona: Number(n?.n ?? 0) > 1, oficial: oficial === g.usuario_id };
}

/** Cuándo deja de ganar: `inicio + meses`; null = sin vencimiento (acuerdo de fundador). */
const venceDe = (g: Pick<FilaCargo, 'inicio_en'>, p: PorcentajesGerente): string | null =>
  p.meses > 0 ? masMeses(g.inicio_en, p.meses) : null;

/**
 * El acuerdo cuenta si aceptó la versión vigente o la de antes: C-ACUERDO-FUNDADOR, quien ya aceptó
 * pasa a la nueva sin perder nada (la nueva solo le da más: no vence y no lo saca del cargo).
 */
const acuerdoVigente = (g: FilaCargo) =>
  g.acuerdo_version === ACUERDO_GERENTE_VERSION || g.acuerdo_version === ACUERDO_GERENTE_ANTERIOR
    ? g.acuerdo_aceptado_en
    : null;

// ───────────────────────── Ganancias ─────────────────────────

/** Los Puntos Divoox (agentes) del gerente: el agente con su mismo celular. Solo lee. */
async function agentesDelGerente(db: D1Database, usuarioId: string) {
  const u = await db
    .prepare('SELECT telefono_canonico AS tel FROM usuarios WHERE id = ?')
    .bind(usuarioId)
    .first<{ tel: string | null }>();
  const tel = String(u?.tel ?? '');
  if (tel.length < 7) return [];
  const { results } = await db
    .prepare(
      `SELECT a.id, a.nombre, a.telefono, z.pais, z.moneda FROM agentes a LEFT JOIN zonas z ON z.id = a.zona_id
        WHERE a.telefono IS NOT NULL AND a.telefono <> '' ORDER BY a.creado_en LIMIT 500`,
    )
    .all<{
      id: string;
      nombre: string;
      telefono: string;
      pais: string | null;
      moneda: string | null;
    }>();
  return results.filter((a) => telefonoCanonico(a.telefono, a.pais) === tel);
}

/**
 * C-PROMO-SIN-COMISION (6 dic 2026, decisión de Gerencia sobre la regla de Richard: el Gerente gana el
 * 15 % de lo que Divoox GANA con su equipo). Una comisión pagada con saldo promocional no es ganancia de
 * Divoox: es su propio regalo. Por conductor y moneda, el saldo promocional (`carga_promocional`, lo dé
 * quien lo dé) se gasta PRIMERO en sus comisiones, como el regalo del Saldo Divoox del cliente
 * (C-SALDO-LOTES); si una comisión se devuelve, vuelve primero al saldo promocional. Devuelve, por moneda,
 * la parte de las comisiones dentro de la base (`enBase`) que se pagó con saldo promocional.
 * Los eventos van en orden de tiempo.
 */
export type EventoPromoEquipo = {
  tipo: 'p' | 'c';
  cuenta: string;
  moneda: string;
  monto: number;
  enBase: boolean;
};
export function promoEnBaseEquipo(eventos: readonly EventoPromoEquipo[]): Map<string, number> {
  const estado = new Map<string, { hay: number; usado: number }>();
  const total = new Map<string, number>();
  for (const e of eventos) {
    const clave = `${e.cuenta}\u0000${e.moneda}`;
    const x = estado.get(clave) ?? { hay: 0, usado: 0 };
    estado.set(clave, x);
    let cambio = 0;
    if (e.tipo === 'p') x.hay += Math.max(0, e.monto);
    else if (e.monto > 0) {
      cambio = Math.min(e.monto, x.hay);
      x.hay -= cambio;
      x.usado += cambio;
    } else if (e.monto < 0) {
      const vuelve = Math.min(-e.monto, x.usado);
      x.usado -= vuelve;
      x.hay += vuelve;
      cambio = -vuelve;
    }
    if (e.enBase && cambio !== 0) total.set(e.moneda, (total.get(e.moneda) ?? 0) + cambio);
  }
  for (const [m, v] of total) if (v === 0) total.delete(m);
  return total;
}

/**
 * C-REPARTO-ZONA: los equipos de cuyas comisiones cobra (JSON para `json_each`): el suyo, o con alcance
 * «zona» los de todos los Gerentes activos de su zona (toda la operación de la ciudad).
 */
async function equiposDeAlcance(
  db: D1Database,
  g: Pick<FilaCargo, 'equipo_id' | 'zona_id'>,
  pg: Pick<PorcentajesDeGerente, 'alcance'>,
) {
  if (pg.alcance !== 'zona') return JSON.stringify([g.equipo_id]);
  const { results } = await db
    .prepare('SELECT equipo_id FROM gerentes_zona WHERE zona_id = ? AND fin_en IS NULL LIMIT 50')
    .bind(g.zona_id)
    .all<{ equipo_id: string }>();
  return JSON.stringify([...new Set([g.equipo_id, ...results.map((r) => r.equipo_id)])]);
}

/**
 * C-PORCENTAJE-POR-GERENTE: las comisiones que Divoox cobró a los comercios del equipo `?1` (cuenta de
 * Divoox `?2`, ventana [?3, ?4)), solo desde que cada comercio entró al equipo. Son filas distintas de
 * las del equipo de conductores (su referencia no lleva el id de un conductor): nunca se cuentan dos veces.
 */
const SQL_COMERCIOS = `libro l
    JOIN pedidos pe ON pe.id = l.pedido_id
    JOIN restaurantes r ON r.id = pe.restaurante_id
    JOIN comercios_equipo ce ON ce.usuario_id = r.dueno_id AND ce.equipo_id = ?1 AND l.creado_en >= ce.desde
   WHERE l.cuenta_id = ?2 AND l.bolsillo = 'comisiones'
     AND l.concepto IN ('comision_restaurante', 'comision_restaurante_devuelta')
     AND l.creado_en >= ?3 AND l.creado_en < ?4`;

/**
 * Lo que gana en [desde, hasta) por moneda. `desde`/`hasta` ya recortados a la ventana del cargo.
 * - Saldo vendido: las ventas de saldo de sus agentes.
 * - Equipo: las filas de la cuenta de Divoox, bolsillo `comisiones`, cuya referencia lleva el id de un
 *   miembro de su equipo (`…:<conductor>:…`: comisión de viaje, de pedido, por cancelación y lo que se
 *   devuelva), solo desde que ese miembro entró al equipo.
 */
export async function calcularVentana(
  db: D1Database,
  g: FilaCargo,
  desde: string,
  hasta: string,
  p: PorcentajesGerente,
  agentes?: { id: string }[],
): Promise<LiquidacionGerente[]> {
  if (desde >= hasta) return [];
  const ags = agentes ?? (await agentesDelGerente(db, g.usuario_id));
  // C-GERENTE-DOS-ZONAS: con varias zonas, cada cargo cuenta solo lo vendido en SU zona (una venta no
  // aparece en las dos). Con una sola, todo lo suyo (como siempre, aunque haya cambiado de zona).
  const varias = (await cargosDeUsuario(db, g.usuario_id)).length > 1;
  // C-PORCENTAJE-POR-GERENTE: los suyos, si los tiene; si no, los generales.
  const pg = await porcentajesDelCargo(db, g, p);
  const equipos = await equiposDeAlcance(db, g, pg);
  const [ventas, equipo, promo, comercios] = await db.batch([
    db
      .prepare(
        `SELECT moneda, SUM(monto) AS total FROM ventas_saldo_agente
          WHERE agente_id IN (SELECT value FROM json_each(?1)) AND creado_en >= ?2 AND creado_en < ?3
            AND (?4 = 0 OR zona_id = ?5)
          GROUP BY moneda`,
      )
      .bind(JSON.stringify(ags.map((a) => a.id)), desde, hasta, varias ? 1 : 0, g.zona_id),
    db
      .prepare(
        `SELECT l.moneda, SUM(l.monto) AS total FROM libro l
           JOIN miembros_equipo m ON m.equipo_id IN (SELECT value FROM json_each(?1)) AND m.usuario_id <> ?2
             AND instr(l.referencia, ':' || m.usuario_id || ':') > 0 AND l.creado_en >= m.creado_en
          WHERE l.cuenta_id = ?3 AND l.bolsillo = 'comisiones' AND l.creado_en >= ?4 AND l.creado_en < ?5
          GROUP BY l.moneda`,
      )
      .bind(equipos, g.usuario_id, CUENTA_TUMBITE, desde, hasta),
    // C-PROMO-SIN-COMISION: solo de los miembros que alguna vez recibieron saldo promocional, toda su
    // historia hasta `hasta` (lo de antes también gasta la promoción), marcando lo que entra en la base.
    db
      .prepare(
        `WITH con_promo AS (
           SELECT m.usuario_id, m.creado_en FROM miembros_equipo m
            WHERE m.equipo_id IN (SELECT value FROM json_each(?1)) AND m.usuario_id <> ?2
              AND EXISTS (SELECT 1 FROM libro p WHERE p.cuenta_id = m.usuario_id AND p.bolsillo = 'prepago'
                            AND p.concepto = 'carga_promocional')
         )
         SELECT 'p' AS tipo, l.cuenta_id AS cuenta, l.moneda, l.monto, 0 AS en_base, l.creado_en, l.id
           FROM libro l JOIN con_promo m ON l.cuenta_id = m.usuario_id
          WHERE l.bolsillo = 'prepago' AND l.concepto = 'carga_promocional' AND l.creado_en < ?5
         UNION ALL
         SELECT 'c', m.usuario_id, l.moneda, l.monto,
                CASE WHEN l.creado_en >= m.creado_en AND l.creado_en >= ?4 THEN 1 ELSE 0 END, l.creado_en, l.id
           FROM libro l JOIN con_promo m ON instr(l.referencia, ':' || m.usuario_id || ':') > 0
          WHERE l.cuenta_id = ?3 AND l.bolsillo = 'comisiones' AND l.creado_en < ?5
         ORDER BY 6, 1 DESC, 7`,
      )
      .bind(equipos, g.usuario_id, CUENTA_TUMBITE, desde, hasta),
    // C-PORCENTAJE-POR-GERENTE: lo que Divoox cobró a los comercios de su equipo, desde que cada uno entró.
    db
      .prepare(`SELECT l.moneda, SUM(l.monto) AS total FROM ${SQL_COMERCIOS} GROUP BY l.moneda`)
      .bind(g.equipo_id, CUENTA_TUMBITE, desde, hasta),
  ]);
  const pagadoConPromo = promoEnBaseEquipo(
    (
      (promo?.results ?? []) as {
        tipo: 'p' | 'c';
        cuenta: string;
        moneda: string;
        monto: number;
        en_base: number;
      }[]
    ).map((r) => ({
      tipo: r.tipo,
      cuenta: r.cuenta,
      moneda: r.moneda,
      monto: Number(r.monto),
      enBase: Number(r.en_base) === 1,
    })),
  );
  const porMoneda = new Map<string, { saldo: number; equipo: number; comercios: number }>();
  const de = (m: string) => {
    const x = porMoneda.get(m) ?? { saldo: 0, equipo: 0, comercios: 0 };
    porMoneda.set(m, x);
    return x;
  };
  for (const r of (ventas?.results ?? []) as { moneda: string; total: number }[])
    de(r.moneda).saldo += Number(r.total ?? 0);
  for (const r of (equipo?.results ?? []) as { moneda: string; total: number }[])
    de(r.moneda).equipo += Number(r.total ?? 0);
  // C-PROMO-SIN-COMISION: lo pagado con saldo promocional sale de la base.
  for (const [moneda, monto] of pagadoConPromo) de(moneda).equipo -= monto;
  // Los comercios solo cuentan para quien tiene un % por ellos (de fábrica nadie): a los demás no les
  // aparece una fila nueva.
  if (pg.restaurantes > 0)
    for (const r of (comercios?.results ?? []) as { moneda: string; total: number }[])
      de(r.moneda).comercios += Number(r.total ?? 0);
  const pctEquipo = pg.equipo;
  const conPuntos = pg.puntosViaje != null;
  return [...porMoneda.entries()]
    .filter(([, v]) => v.saldo !== 0 || v.equipo !== 0 || v.comercios !== 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([moneda, v]) => {
      // C-COMISION-UNA-VEZ (Richard, 30 nov 2026): el 10 % del saldo que el Gerente vende lo cobra UNA
      // sola vez, en su caja de venta de saldo (se lo queda del efectivo al liquidar). Aquí ya no se
      // paga aparte: antes salía también en esta liquidación y cobraba el 20 % sobre la misma venta.
      const montoSaldo = 0;
      // C-REPARTO-ZONA: con la fracción exacta (5 puntos de 15 = un tercio, sin redondear el %).
      const montoEquipo = parteFraccion(Math.max(0, v.equipo), pg.fraccion);
      const montoComercios = parteDe(Math.max(0, v.comercios), pg.restaurantes);
      return {
        moneda,
        saldoVendido: v.saldo,
        comisionEquipo: v.equipo,
        pctSaldo: pg.saldo,
        pctEquipo,
        montoSaldo,
        montoEquipo,
        comisionComercios: v.comercios,
        pctComercios: pg.restaurantes,
        montoComercios,
        total: montoSaldo + montoEquipo + montoComercios,
        puntosViaje: conPuntos ? pg.puntosViaje : null,
        tasaViaje: conPuntos ? pg.tasaViaje : null,
        alcance: pg.alcance,
      };
    });
}

/** La ventana de una semana recortada al cargo: [max(lunes, inicio), min(lunes+7, vence, fin, ahora)). */
export function ventanaSemana(
  g: FilaCargo,
  semana: string,
  p: PorcentajesGerente,
  tz: string,
  ahora?: Date,
) {
  // C-SEMANA-HORA-LOCAL: antes del corte, UTC; la del corte empieza en UTC y termina en hora local.
  const siguiente = masDias(semana, 7);
  const topes = [
    siguiente <= CORTE_SEMANA_LOCAL ? `${siguiente} 00:00:00` : medianocheLocal(siguiente, tz),
  ];
  const vence = venceDe(g, p);
  if (vence) topes.push(vence);
  if (g.fin_en) topes.push(g.fin_en);
  if (ahora) topes.push(sqlFecha(ahora));
  const inicio = semana <= CORTE_SEMANA_LOCAL ? `${semana} 00:00:00` : medianocheLocal(semana, tz);
  return {
    desde: g.inicio_en > inicio ? g.inicio_en : inicio,
    hasta: topes.reduce((a, b) => (a < b ? a : b)),
  };
}

/** Lo que va ganando en la semana en curso (hasta ahora). Solo lee. */
export async function semanaEnCurso(
  db: D1Database,
  g: FilaCargo,
  p: PorcentajesGerente,
  ahora = new Date(),
) {
  const tz = await horaDeZona(db, g.zona_id);
  const { desde, hasta } = ventanaSemana(g, semanaDe(ahora, tz), p, tz, ahora);
  return calcularVentana(db, g, desde, hasta, p);
}

/**
 * C-GERENTE-OPERACIONES (8 dic 2026): lo que el Gerente de Zona va ganando esta semana por su equipo,
 * por moneda (la misma cuenta de su liquidación). Sin cargo activo, nada. Solo lee.
 */
export async function equipoSemanaEnCurso(db: D1Database, usuarioId: string, ahora = new Date()) {
  const g = await db
    .prepare(
      `SELECT ${COLS_CARGO} FROM gerentes_zona g WHERE g.usuario_id = ? AND g.fin_en IS NULL`,
    )
    .bind(usuarioId)
    .first<FilaCargo>();
  if (!g) return [];
  const filas = await semanaEnCurso(db, g, await leerPorcentajes(db), ahora);
  return filas.map((l) => ({ moneda: l.moneda, monto: l.total }));
}

/**
 * Deja «por pagar» la semana `semana` (lunes) de cada gerente cuyo cargo la toca (activo, o quitado
 * dentro de esa semana o después). Idempotente: la llave única (gerente, semana, moneda) no deja
 * repetir. Devuelve cuántas filas nuevas escribió.
 */
export async function liquidarSemana(db: D1Database, semana: string): Promise<number> {
  const p = await leerPorcentajes(db);
  // Con un día de margen a cada lado: la ventana de cada cargo va en la hora de su ciudad.
  const inicio = `${masDias(semana, -1)} 00:00:00`;
  const fin = `${masDias(semana, 8)} 00:00:00`;
  const { results } = await db
    .prepare(
      `SELECT ${COLS_CARGO} FROM gerentes_zona g
        WHERE g.inicio_en < ?1 AND (g.fin_en IS NULL OR g.fin_en > ?2)
          AND (?3 <= 0 OR datetime(g.inicio_en, '+' || ?3 || ' months') > ?2)
        LIMIT 500`,
    )
    .bind(fin, inicio, p.meses)
    .all<FilaCargo>();
  let escritas = 0;
  for (const g of results) {
    const { desde, hasta } = ventanaSemana(g, semana, p, await horaDeZona(db, g.zona_id));
    const filas = await calcularVentana(db, g, desde, hasta, p);
    if (!filas.length) continue;
    const conId = filas.map((l) => ({ ...l, id: nuevoId() }));
    const r = await db.batch(
      conId.map((l) =>
        db
          .prepare(
            `INSERT OR IGNORE INTO gerente_liquidaciones (id, gerente_id, semana, moneda, saldo_vendido, comision_equipo,
               pct_saldo, pct_equipo, monto_saldo, monto_equipo, total, comision_comercios, pct_comercios, monto_comercios,
               puntos_viaje, tasa_viaje, alcance)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            l.id,
            g.id,
            semana,
            l.moneda,
            l.saldoVendido,
            l.comisionEquipo,
            l.pctSaldo,
            l.pctEquipo,
            l.montoSaldo,
            l.montoEquipo,
            l.total,
            l.comisionComercios,
            l.pctComercios,
            l.montoComercios,
            l.puntosViaje ?? null,
            l.tasaViaje ?? null,
            l.alcance ?? 'equipo',
          ),
      ),
    );
    escritas += r.reduce((s, x) => s + Number(x.meta?.changes ?? 0), 0);
    // C-GERENTE-POR-VIAJE: la parte de cada viaje, solo para las liquidaciones que nacieron ahora.
    const nuevas = conId.filter((_, i) => Number(r.at(i)?.meta?.changes ?? 0) > 0);
    if (nuevas.length) await guardarPartesPorViaje(db, g, semana, desde, hasta, nuevas);
  }
  return escritas;
}

/**
 * C-GERENTE-POR-VIAJE (2 dic 2026, Richard por Gerencia: «el rastro por viaje para las métricas»).
 * La parte del Gerente de Zona en CADA comisión de su equipo, guardada al liquidar la semana. No cambia
 * cuánto gana nadie: la liquidación sigue siendo el porcentaje del total de la semana (redondeado hacia
 * abajo), y ese mismo total se reparte entre las comisiones en proporción a cada una, con los centavos
 * sueltos a las de mayor fracción, para que la suma por viaje cuadre AL CENTAVO con la liquidación. Va
 * en su propia tabla y no en el libro: es un rastro, no dinero que se mueve.
 */
export function repartirParte(comisiones: number[], pct: number, total: number): number[] {
  const exactas = comisiones.map((c, i) => ({ i, x: (c * pct) / 100 }));
  const base = exactas.map(({ x }) => Math.floor(x));
  const falta = total - base.reduce((a, b) => a + b, 0);
  // Los centavos que faltan (o sobran) van a las comisiones de mayor (o menor) fracción, uno a cada una.
  const porResto = [...exactas].sort(
    (a, b) => b.x - Math.floor(b.x) - (a.x - Math.floor(a.x)) || a.i - b.i,
  );
  const elegidas = falta >= 0 ? porResto : [...porResto].reverse();
  const ajuste = new Map<number, number>();
  for (let k = 0; k < Math.abs(falta); k++) {
    const e = elegidas.at(k % elegidas.length);
    if (e) ajuste.set(e.i, (ajuste.get(e.i) ?? 0) + Math.sign(falta));
  }
  return base.map((b, i) => b + (ajuste.get(i) ?? 0));
}

async function guardarPartesPorViaje(
  db: D1Database,
  g: FilaCargo,
  semana: string,
  desde: string,
  hasta: string,
  liquidaciones: (LiquidacionGerente & { id: string })[],
) {
  const { results } = await db
    .prepare(
      `SELECT l.id, l.moneda, l.monto, l.referencia, l.pedido_id FROM libro l
         JOIN miembros_equipo m ON m.equipo_id IN (SELECT value FROM json_each(?1)) AND m.usuario_id <> ?2
           AND instr(l.referencia, ':' || m.usuario_id || ':') > 0 AND l.creado_en >= m.creado_en
        WHERE l.cuenta_id = ?3 AND l.bolsillo = 'comisiones' AND l.creado_en >= ?4 AND l.creado_en < ?5
        ORDER BY l.creado_en, l.id`,
    )
    .bind(
      await equiposDeAlcance(db, g, { alcance: liquidaciones[0]?.alcance ?? 'equipo' }),
      g.usuario_id,
      CUENTA_TUMBITE,
      desde,
      hasta,
    )
    .all<{
      id: string;
      moneda: string;
      monto: number;
      referencia: string;
      pedido_id: string | null;
    }>();
  // C-PORCENTAJE-POR-GERENTE: las comisiones de sus comercios, solo si gana por ellos.
  const deComercios = liquidaciones.some((l) => l.montoComercios > 0)
    ? (
        await db
          .prepare(
            `SELECT l.id, l.moneda, l.monto, l.referencia, l.pedido_id FROM ${SQL_COMERCIOS} ORDER BY l.creado_en, l.id`,
          )
          .bind(g.equipo_id, CUENTA_TUMBITE, desde, hasta)
          .all<(typeof results)[number]>()
      ).results
    : [];
  const sentencias: D1PreparedStatement[] = [];
  const grupos = liquidaciones.flatMap((liq) => [
    {
      liq,
      todas: results,
      // C-REPARTO-ZONA: la proporción exacta (5 puntos de 15 = 33,33… %) para repartir sin descuadre.
      pct:
        liq.puntosViaje != null && liq.tasaViaje
          ? (liq.puntosViaje * 100) / liq.tasaViaje
          : liq.pctEquipo,
      total: liq.montoEquipo,
    },
    { liq, todas: deComercios, pct: liq.pctComercios, total: liq.montoComercios },
  ]);
  for (const { liq, todas, pct, total } of grupos) {
    if (total <= 0) continue;
    const lineas = todas.filter((x) => x.moneda === liq.moneda);
    const partes = repartirParte(
      lineas.map((x) => Number(x.monto)),
      pct,
      total,
    );
    lineas.forEach((x, i) => {
      const parte = partes.at(i) ?? 0;
      const ref = String(x.referencia ?? '');
      const op = ref.startsWith('reserva_viaje:') ? (ref.split(':')[1] ?? null) : null;
      sentencias.push(
        db
          .prepare(
            `INSERT OR IGNORE INTO gerente_partes_viaje (id, liquidacion_id, gerente_id, semana, moneda, libro_id,
               operacion_id, pedido_id, comision, pct, parte)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            nuevoId(),
            liq.id,
            g.id,
            semana,
            liq.moneda,
            x.id,
            op,
            x.pedido_id,
            Number(x.monto),
            Math.round(pct),
            parte,
          ),
      );
    });
  }
  if (sentencias.length) await db.batch(sentencias);
}

/**
 * La tarea del reloj (vuelta de cada hora): si la semana pasada todavía no se liquidó, la liquida y lo
 * anota. Una lectura por hora; escribe solo el lunes (o la primera vuelta después, si el reloj faltó).
 */
export const TAREA_GERENTES_SEMANAL = {
  nombre: 'gerentes_liquidacion_semanal',
  critica: false,
  cada: 'hora' as const,
  escriturasEsperadas: 1000,
  correr: async (_env: unknown, db: D1Database) => liquidarSemanaPasada(db),
};

export async function liquidarSemanaPasada(db: D1Database, ahora = new Date()) {
  // C-SEMANA-HORA-LOCAL: la semana pasada se liquida cuando ya terminó en TODAS las ciudades (la
  // medianoche del domingo llega hasta 12 horas después de la universal, al oeste de América).
  const semana = masDias(lunesDe(new Date(ahora.getTime() - 12 * 3_600_000)), -7);
  const ya = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_ULTIMA_SEMANA)
    .first<{ valor: string }>();
  if (ya && ya.valor >= semana) return 0;
  const n = await liquidarSemana(db, semana);
  await db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES (?, ?)
       ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
    )
    .bind(CLAVE_ULTIMA_SEMANA, semana)
    .run();
  return n;
}

// ───────────────────────── Vistas ─────────────────────────

type FilaLiq = {
  id: string;
  semana: string;
  moneda: string;
  saldo_vendido: number;
  comision_equipo: number;
  pct_saldo: number;
  pct_equipo: number;
  monto_saldo: number;
  monto_equipo: number;
  comision_comercios: number;
  pct_comercios: number;
  monto_comercios: number;
  puntos_viaje: number | null;
  tasa_viaje: number | null;
  alcance: 'equipo' | 'zona' | null;
  total: number;
  estado: 'por_pagar' | 'pagada';
  pagada_en: string | null;
  referencia_pago: string | null;
};

const liqDeFila = (r: FilaLiq) => ({
  id: r.id,
  semana: r.semana,
  moneda: r.moneda,
  saldoVendido: Number(r.saldo_vendido),
  comisionEquipo: Number(r.comision_equipo),
  pctSaldo: Number(r.pct_saldo),
  pctEquipo: Number(r.pct_equipo),
  montoSaldo: Number(r.monto_saldo),
  montoEquipo: Number(r.monto_equipo),
  comisionComercios: Number(r.comision_comercios ?? 0),
  pctComercios: Number(r.pct_comercios ?? 0),
  montoComercios: Number(r.monto_comercios ?? 0),
  puntosViaje: r.puntos_viaje == null ? null : Number(r.puntos_viaje),
  tasaViaje: r.tasa_viaje == null ? null : Number(r.tasa_viaje),
  alcance: r.alcance ?? 'equipo',
  total: Number(r.total),
  estado: r.estado,
  pagadaEn: r.pagada_en,
  referenciaPago: r.referencia_pago,
});

export async function liquidacionesDe(db: D1Database, gerenteId: string, limite = 200) {
  const { results } = await db
    .prepare(
      `SELECT id, semana, moneda, saldo_vendido, comision_equipo, pct_saldo, pct_equipo, monto_saldo, monto_equipo,
              comision_comercios, pct_comercios, monto_comercios, puntos_viaje, tasa_viaje, alcance, total, estado, pagada_en, referencia_pago
         FROM gerente_liquidaciones WHERE gerente_id = ? ORDER BY semana DESC, moneda LIMIT ?`,
    )
    .bind(gerenteId, limite)
    .all<FilaLiq>();
  return results.map(liqDeFila);
}

async function sumasPorEstado(db: D1Database, gerenteId: string) {
  const { results } = await db
    .prepare(
      `SELECT estado, moneda, SUM(total) AS total FROM gerente_liquidaciones
        WHERE gerente_id = ? GROUP BY estado, moneda ORDER BY moneda`,
    )
    .bind(gerenteId)
    .all<{ estado: string; moneda: string; total: number }>();
  const de = (e: string) =>
    results
      .filter((r) => r.estado === e)
      .map((r) => ({ moneda: r.moneda, total: Number(r.total) }));
  return { porPagar: de('por_pagar'), pagado: de('pagada') };
}

/** La tarjeta de un gerente en el panel (forma `G` del contrato). */
export async function vistaGerente(db: D1Database, g: FilaCargo, p: PorcentajesGerente) {
  const [persona, zona, equipo, agentes, sumas, pg] = await Promise.all([
    db
      .prepare(
        // C-CELULAR-VERIFICADO: en la misma lectura, si su celular y su correo están verificados.
        `SELECT nombre, telefono, telefono_verificado_en IS NOT NULL AS tel_ok,
                correo_confirmado_en IS NOT NULL AS correo_ok FROM usuarios WHERE id = ?`,
      )
      .bind(g.usuario_id)
      .first<{
        nombre: string;
        telefono: string | null;
        tel_ok: number | null;
        correo_ok: number | null;
      }>(),
    db
      .prepare('SELECT id, nombre, pais FROM zonas WHERE id = ?')
      .bind(g.zona_id)
      .first<{ id: string; nombre: string; pais: string }>(),
    listarEquipos(db, { equipoId: g.equipo_id }).then((x) => x[0] ?? null),
    agentesDelGerente(db, g.usuario_id),
    sumasPorEstado(db, g.id),
    porcentajesDelCargo(db, g, p),
  ]);
  const caja = agentes[0]
    ? await db
        .prepare(
          `SELECT COALESCE(SUM(monto), 0) AS fondo,
                  (SELECT a.puede_kyc FROM agentes a WHERE a.id = ?1) AS puede_kyc
             FROM agente_libro WHERE agente_id = ?1 AND cuenta = 'fondo'`,
        )
        .bind(agentes[0].id)
        .first<{ fondo: number; puede_kyc: number | null }>()
        .then((f) => ({
          agenteId: agentes[0]!.id,
          // C-PALANCA-KYC: «Puede verificar conductores (KYC)», en la ficha del Gerente.
          puedeKyc: Number(f?.puede_kyc ?? 1) === 1,
          nombre: agentes[0]!.nombre,
          fondo: Number(f?.fondo ?? 0),
          moneda: agentes[0]!.moneda ?? 'USD',
        }))
    : null;
  const semana = g.fin_en
    ? []
    : await (async () => {
        const ahora = new Date();
        const tz = await horaDeZona(db, g.zona_id);
        const { desde, hasta } = ventanaSemana(g, semanaDe(ahora, tz), p, tz, ahora);
        return calcularVentana(db, g, desde, hasta, p, agentes);
      })();
  // C-GERENTE-CON-PANEL: si puede entrar a su panel (mirar no escribe: solo se lee).
  const panel = {
    estado: await estadoPanelGerente(
      db,
      g.usuario_id,
      agentes,
      Boolean(persona?.telefono && telefonoCanonico(persona.telefono, zona?.pais)),
    ),
  };
  return {
    id: g.id,
    usuarioId: g.usuario_id,
    panel,
    nombre: String(persona?.nombre ?? ''),
    telefono: String(persona?.telefono ?? ''),
    telefonoVerificado: Number(persona?.tel_ok) === 1,
    correoConfirmado: Number(persona?.correo_ok) === 1,
    zona: { id: g.zona_id, nombre: String(zona?.nombre ?? g.zona_id) },
    cargo: g.cargo,
    inicioEn: g.inicio_en,
    finEn: g.fin_en,
    venceEn: venceDe(g, p),
    acuerdoAceptadoEn: acuerdoVigente(g),
    // C-PORCENTAJE-POR-GERENTE: los que rigen para él y si son los de su contrato.
    porcentajes: pg,
    // C-GERENTE-OFICIAL: si su ciudad tiene varios Gerentes, y si él es el oficial.
    ...(await oficialEnZona(db, g)),
    equipo: {
      id: g.equipo_id,
      codigo: String(equipo?.codigo ?? ''),
      enlace: equipo ? `${SITIO_PUBLICO_GERENTES}/join/${equipo.codigo}` : '',
      registrados: Number(equipo?.registrados ?? 0),
      aprobados: Number(equipo?.aprobados ?? 0),
      activos: Number(equipo?.activos ?? 0),
    },
    caja,
    ganancias: { semanaEnCurso: semana, ...sumas },
  };
}

export type VistaGerente = Awaited<ReturnType<typeof vistaGerente>>;

export async function listarGerentes(db: D1Database) {
  const p = await leerPorcentajes(db);
  const { results } = await db
    .prepare(
      `SELECT ${COLS_CARGO} FROM gerentes_zona g ORDER BY g.fin_en IS NOT NULL, g.inicio_en DESC LIMIT 200`,
    )
    .all<FilaCargo>();
  const vistas: VistaGerente[] = [];
  for (const g of results) vistas.push(await vistaGerente(db, g, p));
  return {
    porcentajes: p,
    gerentes: vistas.filter((v) => !v.finEn),
    anteriores: vistas.filter((v) => v.finEn),
  };
}

export async function vistaPorId(db: D1Database, id: string) {
  const g = await cargoPorId(db, id);
  if (!g) throw new ErrorDatos('No encontramos ese Gerente de Zona.', undefined, 404);
  return vistaGerente(db, g, await leerPorcentajes(db));
}

/**
 * Lo que ve el propio gerente en «Mi equipo» de Driver. Null sin cargo activo.
 * C-ACUERDO-FUNDADOR: la app nueva pide `?acuerdo=2` y recibe el texto vigente del servidor (así un
 * cambio de texto no espera a la tienda). A la app instalada de antes, que trae dentro el texto viejo,
 * no se le muestra la tarjeta (se le da por vista la versión que conoce): nadie vuelve a leer «12 meses»
 * ni «se te retira». Para aceptar el vigente tiene que actualizar la app (el servidor exige la versión).
 */
export async function gerenteParaDriver(db: D1Database, usuarioId: string, appNueva = false) {
  const g = await cargoDeUsuario(db, usuarioId);
  if (!g) return null;
  const p = await leerPorcentajes(db);
  const pg = await porcentajesDelCargo(db, g, p);
  const zona = await db
    .prepare('SELECT id, nombre FROM zonas WHERE id = ?')
    .bind(g.zona_id)
    .first<{ id: string; nombre: string }>();
  return {
    id: g.id,
    cargo: g.cargo,
    zona: { id: g.zona_id, nombre: String(zona?.nombre ?? g.zona_id) },
    inicioEn: g.inicio_en,
    venceEn: venceDe(g, p),
    pctSaldo: pg.saldo,
    pctEquipo: pg.equipo,
    // C-REPARTO-ZONA: su parte en palabras, solo si es en puntos de cada viaje o de toda la zona.
    parteEquipo:
      pg.puntosViaje != null || pg.alcance === 'zona'
        ? { es: textoParteGerente(pg, 'es'), en: textoParteGerente(pg, 'en') }
        : null,
    acuerdo: appNueva
      ? {
          version: ACUERDO_GERENTE_VERSION,
          aceptadoEn: acuerdoVigente(g),
          texto: {
            es: textoAcuerdoGerente('es', {
              saldo: pg.saldo,
              equipo: pg.equipo,
              parte: parteEspecial(pg, 'es'),
            }),
            en: textoAcuerdoGerente('en', {
              saldo: pg.saldo,
              equipo: pg.equipo,
              parte: parteEspecial(pg, 'en'),
            }),
          },
        }
      : { version: ACUERDO_GERENTE_ANTERIOR, aceptadoEn: g.acuerdo_aceptado_en ?? g.inicio_en },
    ganancias: {
      semanaEnCurso: await semanaEnCurso(db, g, p),
      liquidaciones: await liquidacionesDe(db, g.id, 8),
    },
  };
}

/** C-REPARTO-ZONA: solo con puntos o con toda la zona cambia la cláusula del acuerdo; si no, la de siempre. */
function parteEspecial(pg: PorcentajesDeGerente, idioma: 'es' | 'en') {
  return pg.puntosViaje != null || pg.alcance === 'zona'
    ? textoParteGerente(pg, idioma)
    : undefined;
}

/** El propio gerente acepta el acuerdo vigente (y queda la prueba en `terminos_aceptados`). */
export async function aceptarAcuerdo(db: D1Database, usuarioId: string, version: string) {
  const g = await cargoDeUsuario(db, usuarioId);
  if (!g) throw new ErrorDatos('Solo el Gerente de Zona acepta este acuerdo.', undefined, 403);
  if (version !== ACUERDO_GERENTE_VERSION)
    throw new ErrorDatos(
      'Este acuerdo cambió. Actualiza la app para leer el vigente.',
      'version',
      409,
      'acuerdo_viejo',
    );
  const ya = acuerdoVigente(g);
  if (ya) return { aceptadoEn: ya };
  const ahora = sqlFecha(new Date());
  await db.batch([
    db
      .prepare(
        'UPDATE gerentes_zona SET acuerdo_version = ?, acuerdo_aceptado_en = ? WHERE id = ? AND fin_en IS NULL',
      )
      .bind(version, ahora, g.id),
    db
      .prepare(
        'INSERT OR IGNORE INTO terminos_aceptados (usuario_id, version, aceptado_en) VALUES (?, ?, ?)',
      )
      .bind(usuarioId, `gerente-zona:${version}`, ahora),
  ]);
  return { aceptadoEn: ahora };
}

// ───────────────────────── Acciones del equipo de Divoox ─────────────────────────

const zonaOcupada = () =>
  new ErrorDatos('Esta zona ya tiene Gerente de Zona.', 'zonaId', 409, 'zona_ocupada');

/**
 * C-VARIOS-GERENTES (Richard, 30 nov 2026: «El Vigía tiene DOS Gerentes de Zona»): una zona puede
 * tener más de un Gerente de Zona cuando Richard los nombra. Cada uno con su equipo y su código; gana
 * el 10 % de lo que ÉL vende y el 15 % de SU equipo directo. Aquí solo se exige que la zona exista.
 */
async function exigirZonaLibre(db: D1Database, zonaId: string) {
  const z = await db.prepare('SELECT id FROM zonas WHERE id = ?').bind(zonaId).first();
  if (!z) throw new ErrorDatos('Esa zona no existe.', 'zonaId', 404);
}

/**
 * Nombra Gerente de Zona a una cuenta (conductor o cliente). Reusa el equipo activo donde ya es líder
 * (o crea uno con su código), lo marca como equipo de gerente (fila en `lineas`: así su código une
 * directo), y le pasa los miembros de los equipos de gerente INACTIVOS de esa zona.
 */
export async function nombrarGerente(
  env: Env | undefined,
  db: D1Database,
  d: { usuarioId: string; zonaId: string; actorId: string },
) {
  const u = await db
    .prepare('SELECT id, nombre, rol FROM usuarios WHERE id = ? AND activo = 1')
    .bind(d.usuarioId)
    .first<{ id: string; nombre: string; rol: string }>();
  if (!u) throw new ErrorDatos('No encontramos esa cuenta.', 'usuarioId', 404);
  if (await cargoDeUsuario(db, u.id))
    throw new ErrorDatos('Esta persona ya es Gerente de Zona.', 'usuarioId', 409, 'ya_es_gerente');
  await exigirZonaLibre(db, d.zonaId);

  let equipo = await db
    .prepare(
      'SELECT id, zona_id FROM equipos WHERE lider_id = ? AND activo = 1 ORDER BY creado_en LIMIT 1',
    )
    .bind(u.id)
    .first<{ id: string; zona_id: string }>();
  if (!equipo) {
    const nombre = `Equipo ${String(u.nombre).trim().split(/\s+/)[0] ?? ''}`.trim();
    for (let i = 0; i < 5 && !equipo; i++) {
      const id = nuevoId();
      const r = await db
        .prepare(
          'INSERT OR IGNORE INTO equipos (id, nombre, zona_id, lider_id, codigo, creado_por) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .bind(id, nombre, d.zonaId, u.id, codigoDeEquipo(nombre), d.actorId)
        .run();
      if (r.meta.changes) equipo = { id, zona_id: d.zonaId };
    }
    if (!equipo)
      throw new ErrorDatos('No pudimos crear su código. Intenta de nuevo.', undefined, 503);
  }
  const id = nuevoId();
  try {
    await db.batch([
      db.prepare('UPDATE equipos SET zona_id = ? WHERE id = ?').bind(d.zonaId, equipo.id),
      db
        .prepare("INSERT OR IGNORE INTO lineas (equipo_id, tipo) VALUES (?, 'ambos')")
        .bind(equipo.id),
      // Los miembros de los equipos de gerente que quedaron sin gerente en esta zona pasan a este.
      db
        .prepare(
          `UPDATE miembros_equipo SET equipo_id = ?1
            WHERE usuario_id <> ?2 AND equipo_id IN (
              SELECT e.id FROM equipos e WHERE e.zona_id = ?3 AND e.activo = 0 AND e.id <> ?1
                AND (EXISTS (SELECT 1 FROM lineas l WHERE l.equipo_id = e.id)
                  OR EXISTS (SELECT 1 FROM gerentes_zona x WHERE x.equipo_id = e.id)))`,
        )
        .bind(equipo.id, u.id, d.zonaId),
      db
        .prepare(
          `INSERT INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, cargo, inicio_en, nombrado_por)
           VALUES (?, ?, ?, ?, 'gerente', datetime('now'), ?)`,
        )
        .bind(id, u.id, d.zonaId, equipo.id, d.actorId),
      auditar(db, d.actorId, 'gerente_nombrar', `gerente:${id}`, null, {
        usuarioId: u.id,
        zonaId: d.zonaId,
        equipoId: equipo.id,
      }),
    ]);
  } catch (e) {
    // Dos nombramientos a la vez: los índices únicos de la base deciden.
    if (/UNIQUE/i.test(String(e))) {
      if (await cargoDeUsuario(db, u.id))
        throw new ErrorDatos(
          'Esta persona ya es Gerente de Zona.',
          'usuarioId',
          409,
          'ya_es_gerente',
        );
      throw zonaOcupada();
    }
    throw e;
  }
  await repartirCiudad(db, d.zonaId);
  if (env)
    await notificar(
      env,
      db,
      { id: u.id, app: u.rol === 'repartidor' ? 'repartidor' : 'cliente' },
      (i) => ({
        titulo: i === 'en' ? 'You are now a Zone Manager' : 'Ahora eres Gerente de Zona',
        cuerpo:
          i === 'en'
            ? 'Divoox named you Zone Manager. Open “My team” to see your code, your team and your earnings, and to accept your agreement.'
            : 'Divoox te nombró Gerente de Zona. Abre «Mi equipo» para ver tu código, tu equipo y tus ganancias, y aceptar tu acuerdo.',
        datos: { tipo: 'gerente_zona' },
      }),
    ).catch((e) => console.error('gerentes: aviso del nombramiento', String(e)));
  // C-GERENTE-CON-PANEL: el cargo y su cuenta del panel nacen juntos, con su bienvenida por WhatsApp.
  const panel = await asegurarPanelGerente(env, db, {
    usuarioId: u.id,
    zonaId: d.zonaId,
    actorId: d.actorId,
    bienvenida: true,
  });
  const vista = await vistaPorId(db, id);
  return { ...vista, panel: { estado: panel.estado, bienvenida: panel.bienvenida } };
}

/**
 * C-GERENTE-DOS-ZONAS (8 dic 2026, orden de Richard) — todos los países. El superadmin le agrega OTRA
 * zona a un Gerente de Zona: un cargo nuevo en esa zona con su propio equipo y su propio código (en cada
 * zona sigue habiendo un solo código de ese Gerente), con su mismo cargo (gerente o director) y el
 * acuerdo que ya aceptó. Su panel es el mismo: no se mueve de zona; el selector le muestra las dos.
 */
export async function agregarZonaGerente(
  db: D1Database,
  id: string,
  zonaId: string,
  actorId: string,
) {
  const g = await cargoActivo(db, id);
  if (await cargoDeUsuario(db, g.usuario_id, zonaId))
    throw new ErrorDatos('Este Gerente ya tiene esa zona.', 'zonaId', 409, 'ya_tiene_la_zona');
  await exigirZonaLibre(db, zonaId);
  const u = await db
    .prepare('SELECT id, nombre FROM usuarios WHERE id = ? AND activo = 1')
    .bind(g.usuario_id)
    .first<{ id: string; nombre: string }>();
  if (!u) throw new ErrorDatos('No encontramos esa cuenta.', undefined, 404);
  // Su equipo de ESA zona si ya lo tenía (activo); si no, uno nuevo con su código.
  let equipo = await db
    .prepare(
      'SELECT id FROM equipos WHERE lider_id = ? AND zona_id = ? AND activo = 1 ORDER BY creado_en LIMIT 1',
    )
    .bind(u.id, zonaId)
    .first<{ id: string }>();
  if (!equipo) {
    const nombre = `Equipo ${String(u.nombre).trim().split(/\s+/)[0] ?? ''}`.trim();
    for (let i = 0; i < 5 && !equipo; i++) {
      const nuevo = nuevoId();
      const r = await db
        .prepare(
          'INSERT OR IGNORE INTO equipos (id, nombre, zona_id, lider_id, codigo, creado_por) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .bind(nuevo, nombre, zonaId, u.id, codigoDeEquipo(nombre), actorId)
        .run();
      if (r.meta.changes) equipo = { id: nuevo };
    }
    if (!equipo)
      throw new ErrorDatos('No pudimos crear su código. Intenta de nuevo.', undefined, 503);
  }
  const nuevoCargo = nuevoId();
  try {
    await db.batch([
      db
        .prepare("INSERT OR IGNORE INTO lineas (equipo_id, tipo) VALUES (?, 'ambos')")
        .bind(equipo.id),
      db
        .prepare(
          `UPDATE miembros_equipo SET equipo_id = ?1
            WHERE usuario_id <> ?2 AND equipo_id IN (
              SELECT e.id FROM equipos e WHERE e.zona_id = ?3 AND e.activo = 0 AND e.id <> ?1
                AND (EXISTS (SELECT 1 FROM lineas l WHERE l.equipo_id = e.id)
                  OR EXISTS (SELECT 1 FROM gerentes_zona x WHERE x.equipo_id = e.id)))`,
        )
        .bind(equipo.id, u.id, zonaId),
      db
        .prepare(
          `INSERT INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, cargo, inicio_en, nombrado_por,
             acuerdo_version, acuerdo_aceptado_en)
           VALUES (?, ?, ?, ?, ?, datetime('now'), ?, ?, ?)`,
        )
        .bind(
          nuevoCargo,
          u.id,
          zonaId,
          equipo.id,
          g.cargo,
          actorId,
          g.acuerdo_version,
          g.acuerdo_aceptado_en,
        ),
      auditar(db, actorId, 'gerente_agregar_zona', `gerente:${nuevoCargo}`, null, {
        usuarioId: u.id,
        zonaId,
        equipoId: equipo.id,
        cargoPrincipal: g.id,
      }),
    ]);
  } catch (e) {
    if (/UNIQUE/i.test(String(e)))
      throw new ErrorDatos('Este Gerente ya tiene esa zona.', 'zonaId', 409, 'ya_tiene_la_zona');
    throw e;
  }
  await repartirCiudad(db, zonaId);
  // Su panel: el mismo (si le faltaba, nace en su zona principal).
  await asegurarPanelGerente(undefined, db, {
    usuarioId: u.id,
    zonaId: g.zona_id,
    actorId,
  });
  return vistaPorId(db, nuevoCargo);
}

export async function ascenderGerente(db: D1Database, id: string, actorId: string) {
  const g = await cargoActivo(db, id);
  await db.batch([
    db
      .prepare("UPDATE gerentes_zona SET cargo = 'director' WHERE id = ? AND fin_en IS NULL")
      .bind(id),
    auditar(
      db,
      actorId,
      'gerente_ascender',
      `gerente:${id}`,
      { cargo: g.cargo },
      { cargo: 'director' },
    ),
  ]);
  return vistaPorId(db, id);
}

export async function cambiarZonaGerente(
  db: D1Database,
  id: string,
  zonaId: string,
  actorId: string,
) {
  const g = await cargoActivo(db, id);
  if (g.zona_id === zonaId) return vistaPorId(db, id);
  await exigirZonaLibre(db, zonaId);
  try {
    await db.batch([
      db
        .prepare('UPDATE gerentes_zona SET zona_id = ? WHERE id = ? AND fin_en IS NULL')
        .bind(zonaId, id),
      db.prepare('UPDATE equipos SET zona_id = ? WHERE id = ?').bind(zonaId, g.equipo_id),
      auditar(db, actorId, 'gerente_zona', `gerente:${id}`, { zonaId: g.zona_id }, { zonaId }),
    ]);
  } catch (e) {
    if (/UNIQUE/i.test(String(e))) throw zonaOcupada();
    throw e;
  }
  // C-GERENTE-CON-PANEL: su panel se va con él a la nueva zona (o se crea si le faltaba).
  await asegurarPanelGerente(undefined, db, { usuarioId: g.usuario_id, zonaId, actorId });
  return vistaPorId(db, id);
}

/** Quita el cargo: deja de ganar desde hoy; su equipo queda inactivo y sus miembros esperan al próximo. */
export async function quitarGerente(db: D1Database, id: string, motivo: string, actorId: string) {
  const g = await cargoActivo(db, id);
  await db.batch([
    db
      .prepare(
        "UPDATE gerentes_zona SET fin_en = datetime('now'), motivo_fin = ? WHERE id = ? AND fin_en IS NULL",
      )
      .bind(motivo, id),
    db.prepare('UPDATE equipos SET activo = 0 WHERE id = ?').bind(g.equipo_id),
    auditar(db, actorId, 'gerente_quitar', `gerente:${id}`, { activo: true }, { motivo }),
    // C-GERENTE-DOS-ZONAS: si su panel estaba en la zona que se le quita y le queda otra, pasa a la
    // otra (la más antigua de las que le quedan, de la misma moneda: su caja está en esa moneda).
    db
      .prepare(
        `UPDATE agentes SET zona_id = (
           SELECT x.zona_id FROM gerentes_zona x JOIN zonas zx ON zx.id = x.zona_id
            WHERE x.usuario_id = ?1 AND x.fin_en IS NULL AND x.id <> ?2
              AND zx.moneda = (SELECT moneda FROM zonas WHERE id = ?3)
            ORDER BY x.inicio_en, x.id LIMIT 1)
          WHERE usuario_id = ?1 AND zona_id = ?3 AND EXISTS (
           SELECT 1 FROM gerentes_zona x JOIN zonas zx ON zx.id = x.zona_id
            WHERE x.usuario_id = ?1 AND x.fin_en IS NULL AND x.id <> ?2
              AND zx.moneda = (SELECT moneda FROM zonas WHERE id = ?3))`,
      )
      .bind(g.usuario_id, id, g.zona_id),
  ]);
  return vistaPorId(db, id);
}

export async function marcarPagada(
  db: D1Database,
  liquidacionId: string,
  referencia: string,
  actorId: string,
) {
  const l = await db
    .prepare(
      `SELECT l.estado, g.acuerdo_aceptado_en FROM gerente_liquidaciones l
         JOIN gerentes_zona g ON g.id = l.gerente_id WHERE l.id = ?`,
    )
    .bind(liquidacionId)
    .first<{ estado: string; acuerdo_aceptado_en: string | null }>();
  if (!l) throw new ErrorDatos('No encontramos esa liquidación.', undefined, 404);
  if (l.estado === 'pagada')
    throw new ErrorDatos('Esta liquidación ya está pagada.', undefined, 409, 'ya_pagada');
  if (!l.acuerdo_aceptado_en)
    throw new ErrorDatos(
      'Falta que el Gerente de Zona acepte su acuerdo en la app para poder pagarle.',
      undefined,
      409,
      'falta_acuerdo',
    );
  const [r] = await db.batch([
    db
      .prepare(
        `UPDATE gerente_liquidaciones SET estado = 'pagada', pagada_en = datetime('now'), pagada_por = ?, referencia_pago = ?
          WHERE id = ? AND estado = 'por_pagar'`,
      )
      .bind(actorId, referencia, liquidacionId),
    auditar(db, actorId, 'gerente_liquidacion_pagada', `liquidacion:${liquidacionId}`, null, {
      referencia,
    }),
  ]);
  if (!Number(r?.meta.changes ?? 0))
    throw new ErrorDatos('Esta liquidación ya está pagada.', undefined, 409, 'ya_pagada');
  const f = await db
    .prepare(
      `SELECT id, semana, moneda, saldo_vendido, comision_equipo, pct_saldo, pct_equipo, monto_saldo, monto_equipo,
              comision_comercios, pct_comercios, monto_comercios, puntos_viaje, tasa_viaje, alcance, total, estado, pagada_en, referencia_pago FROM gerente_liquidaciones WHERE id = ?`,
    )
    .bind(liquidacionId)
    .first<FilaLiq>();
  return liqDeFila(f!);
}

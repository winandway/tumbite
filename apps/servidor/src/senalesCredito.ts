import {
  DIAS_SENAL_GRAVE,
  esSenalGrave,
  MARCAS_CARGO_VIEJO,
  type MotivoCreditoApagado,
  SENALES_GRAVES,
} from '@tumbite/compartido';
import { sqlEnFlota, sqlPausaCorte, sqlTopeFlota } from './flotaRegimen';

/**
 * C-CREDITO-SOLO-GRAVES (26 dic 2026, Richard por Gerencia: «Acepto») — todos los países.
 * Los frenos del crédito del conductor, en SQL, y quién lo tiene apagado y por qué. La lista de qué
 * es grave vive en `packages/compartido/src/senalesCredito.ts`: aquí no se escribe ningún tipo a mano.
 * Todo esto solo lee: el crédito se enciende o se apaga, nunca se mueve dinero.
 */

/** Lo que Divoox presta de fábrica en una ciudad en dólares (centavos). Una ciudad puede fijar otro. */
export const LIMITE_CREDITO_FABRICA = 1_000;

const DESDE = `datetime('now', '-${DIAS_SENAL_GRAVE} days')`;
const LISTA_GRAVES = SENALES_GRAVES.map((t) => `'${t}'`).join(', ');

/** Las filas viejas de `cargo_en_revision` cuyo tipo de hoy es grave (la frase de su detalle lo dice). */
const VIEJAS_GRAVES = MARCAS_CARGO_VIEJO.filter((m) => esSenalGrave(m.tipo));
const sqlViejaGrave = (a: string) =>
  VIEJAS_GRAVES.length
    ? `(${a}.tipo = 'cargo_en_revision' AND (${VIEJAS_GRAVES.map((m) => `instr(${a}.detalle, '${m.marca}') > 0`).join(' OR ')}))`
    : '0';
/** SQL: el tipo de hoy de la alerta `a` (las filas viejas de cargo en revisión toman el suyo). */
const sqlTipoDeHoy = (a: string) =>
  `CASE ${MARCAS_CARGO_VIEJO.map((m) => `WHEN ${a}.tipo = 'cargo_en_revision' AND instr(${a}.detalle, '${m.marca}') > 0 THEN '${m.tipo}'`).join(' ')} ELSE ${a}.tipo END`;

/** SQL: ¿la alerta `a` (alias) es una señal grave? Incluye las filas viejas de cargo en revisión. */
export const sqlAlertaGrave = (a: string) =>
  `(${a}.tipo IN (${LISTA_GRAVES}) OR ${sqlViejaGrave(a)})`;

/** SQL: ¿el conductor `u` tiene una señal grave de los últimos 30 días? */
export const sqlSenalGrave = (u: string) =>
  `EXISTS (SELECT 1 FROM alertas_regalo cr_a WHERE cr_a.conductor_id = ${u} AND cr_a.creado_en > ${DESDE} AND ${sqlAlertaGrave('cr_a')})`;

/** SQL: ¿tiene un retiro por pago móvil pendiente? */
export const sqlRetiroPendiente = (u: string) =>
  `EXISTS (SELECT 1 FROM retiros_pago_movil cr_r WHERE cr_r.conductor_id = ${u} AND cr_r.estado = 'pendiente')`;

/** SQL: ¿tiene un viaje con regalo en revisión? */
export const sqlRegaloEnRevision = (u: string) =>
  `EXISTS (SELECT 1 FROM regalos_en_revision cr_v WHERE cr_v.conductor_id = ${u} AND cr_v.estado = 'pendiente')`;

/**
 * SQL: ¿el conductor `u` (de la ciudad `z`, fila de `zonas`) tendría crédito si no tuviera ningún
 * freno? En una flota, si su moneda tiene tope; fuera de ella, si tuvo saldo alguna vez y su ciudad
 * presta. Es la misma cuenta de `sqlLimiteCredito` sin los frenos.
 */
const sqlTendriaCredito = (u: string, z: string) => `(CASE
    WHEN ${sqlEnFlota(u)} THEN ${sqlTopeFlota(`${z}.moneda`)} > 0
    ELSE EXISTS (SELECT 1 FROM libro cr_l WHERE cr_l.cuenta_id = ${u} AND cr_l.bolsillo = 'prepago' AND cr_l.monto > 0)
         AND COALESCE((SELECT cr_c.limite FROM credito_conductor_ciudad cr_c WHERE cr_c.zona_id = ${z}.id),
                      CASE WHEN ${z}.moneda = 'USD' THEN ${LIMITE_CREDITO_FABRICA} ELSE 0 END) > 0 END)`;

export type CreditoApagado = {
  conductorId: string;
  nombre: string;
  zonaId: string;
  ciudad: string;
  /** Todos los frenos que tiene encima, el que manda primero. */
  motivos: MotivoCreditoApagado[];
  /** Los tipos de sus señales graves (para decir cuál fue). */
  senales: string[];
  /** Cuándo fue la última señal grave y hasta cuándo apaga el crédito (UTC). */
  ultimaSenal: string | null;
  hasta: string | null;
  /** Avisos normales de los últimos 30 días: quedan anotados y no tocan el crédito. */
  avisos: number;
};

/** Las columnas de los frenos de un conductor (`u`): las comparten la lista del panel y la reparación. */
const sqlFrenos = (u: string) => `
       ${sqlRetiroPendiente(u)} AS retiro,
       ${sqlRegaloEnRevision(u)} AS regalo,
       (${sqlEnFlota(u)} AND ${sqlPausaCorte(u)}) AS pausa,
       (SELECT group_concat(DISTINCT ${sqlTipoDeHoy('cr_a')})
          FROM alertas_regalo cr_a
         WHERE cr_a.conductor_id = ${u} AND cr_a.creado_en > ${DESDE} AND ${sqlAlertaGrave('cr_a')}) AS senales,
       (SELECT MAX(cr_a.creado_en) FROM alertas_regalo cr_a
         WHERE cr_a.conductor_id = ${u} AND cr_a.creado_en > ${DESDE} AND ${sqlAlertaGrave('cr_a')}) AS ultima,
       (SELECT COUNT(*) FROM alertas_regalo cr_a
         WHERE cr_a.conductor_id = ${u} AND cr_a.creado_en > ${DESDE} AND NOT ${sqlAlertaGrave('cr_a')}) AS avisos`;

type FilaFrenos = {
  retiro: number;
  regalo: number;
  pausa: number;
  senales: string | null;
  ultima: string | null;
  avisos: number;
};

function motivosDe(f: FilaFrenos): MotivoCreditoApagado[] {
  const m: MotivoCreditoApagado[] = [];
  if (Number(f.retiro)) m.push('retiro_pendiente');
  if (f.senales) m.push('senal_grave');
  if (Number(f.regalo)) m.push('regalo_en_revision');
  if (Number(f.pausa)) m.push('pausa_flota');
  return m;
}

/** `AAAA-MM-DD HH:MM:SS` (UTC) más los días de la señal grave. */
function hastaCuando(ultima: string | null): string | null {
  if (!ultima) return null;
  const t = Date.parse(`${ultima.replace(' ', 'T')}Z`);
  if (Number.isNaN(t)) return null;
  return new Date(t + DIAS_SENAL_GRAVE * 86_400_000).toISOString().slice(0, 19).replace('T', ' ');
}

/**
 * Quién tiene el crédito apagado por un freno y por cuál. `zonaId` limita a una ciudad (el Gerente de
 * Zona solo ve la suya). Parte de las tablas de los frenos (pocas filas), nunca de todos los
 * conductores. Solo salen los que tendrían crédito sin el freno: quien nunca tuvo saldo o está en una
 * ciudad que no presta no sale (no hay nada que «vuelva»). El filtro va antes del tope de filas.
 * Solo lee.
 */
export async function creditoApagado(db: D1Database, zonaId?: string): Promise<CreditoApagado[]> {
  const { results } = await db
    .prepare(
      `WITH f AS (
         SELECT conductor_id AS id FROM retiros_pago_movil WHERE estado = 'pendiente'
         UNION SELECT conductor_id FROM regalos_en_revision WHERE estado = 'pendiente' AND conductor_id IS NOT NULL
         UNION SELECT cr_g.conductor_id FROM alertas_regalo cr_g
                WHERE cr_g.conductor_id IS NOT NULL AND cr_g.creado_en > ${DESDE} AND ${sqlAlertaGrave('cr_g')}
         UNION SELECT conductor_id FROM flota_cortes WHERE tipo = 'corte')
       SELECT x.* FROM (
         SELECT f.id, us.nombre, d.zona_id, z.nombre AS ciudad, ${sqlFrenos('f.id')}
           FROM f JOIN repartidores d ON d.usuario_id = f.id
           JOIN usuarios us ON us.id = f.id JOIN zonas z ON z.id = d.zona_id
          WHERE (?1 IS NULL OR d.zona_id = ?1) AND ${sqlTendriaCredito('f.id', 'z')}) x
        WHERE x.retiro OR x.regalo OR x.pausa OR x.senales IS NOT NULL
        ORDER BY x.nombre LIMIT 500`,
    )
    .bind(zonaId ?? null)
    .all<
      FilaFrenos & { id: string; nombre: string | null; zona_id: string; ciudad: string | null }
    >();
  return results
    .map((r) => ({
      conductorId: String(r.id),
      nombre: String(r.nombre ?? ''),
      zonaId: String(r.zona_id),
      ciudad: String(r.ciudad ?? ''),
      motivos: motivosDe(r),
      senales: r.senales ? String(r.senales).split(',') : [],
      ultimaSenal: r.ultima == null ? null : String(r.ultima),
      hasta: hastaCuando(r.ultima == null ? null : String(r.ultima)),
      avisos: Number(r.avisos ?? 0),
    }))
    .filter((r) => r.motivos.length > 0);
}

// ───────────────────────────── La reparación: a quién se le devolvió el crédito

export const CLAVE_REPARACION_CREDITO_AVISOS = 'reparacion:credito-solo-graves:1';
export const TOPE_REPARACION_CREDITO_AVISOS = 1_000;

/** Los conductores que tenían el crédito apagado por la regla vieja: cualquier alerta en 30 días. */
export const SQL_CANDIDATOS_CREDITO_AVISOS = (sqlLimite: (u: string) => string) => `
  SELECT a.id, ${sqlLimite('a.id')} AS limite, ${sqlFrenos('a.id')}
    FROM (SELECT DISTINCT conductor_id AS id FROM alertas_regalo
           WHERE conductor_id IS NOT NULL AND creado_en > ${DESDE}
           ORDER BY conductor_id LIMIT ${TOPE_REPARACION_CREDITO_AVISOS}) a`;

export type DevolucionCredito = {
  hecha: true;
  fecha: string;
  /** A quién se le devolvió el crédito (lo tenía apagado solo por avisos normales). */
  devueltos: string[];
  /** Quién sigue apagado y por qué (`sin_credito`: nunca tuvo saldo o su ciudad no da crédito). */
  siguen: { id: string; motivos: (MotivoCreditoApagado | 'sin_credito')[] }[];
};

/**
 * Una sola vez, al publicar la regla nueva: deja ANOTADO a quién se le devolvió el crédito y quién
 * sigue apagado y por qué. El crédito no se guarda en ninguna parte (se calcula con la regla), así que
 * vuelve solo con este cambio; aquí no se toca ni un saldo. Una fila en `config`; la marca se toma
 * antes (`INSERT OR IGNORE`): con dos servidores a la vez, solo uno corre. Si la lectura falla, la
 * marca se suelta; si el servidor se cortó a medias, la marca vieja (más de diez minutos «corriendo»)
 * se retoma en el arranque siguiente: la nota no se pierde.
 * Devuelve lo anotado, o null si ya había corrido.
 */
export async function anotarDevolucionCredito(
  db: D1Database,
  sqlLimite: (u: string) => string,
): Promise<DevolucionCredito | null> {
  const marca = await db
    .prepare("INSERT OR IGNORE INTO config (clave, valor) VALUES (?, 'corriendo')")
    .bind(CLAVE_REPARACION_CREDITO_AVISOS)
    .run();
  if (!Number(marca.meta?.changes ?? 0)) {
    const retomada = await db
      .prepare(
        `UPDATE config SET actualizado_en = datetime('now')
          WHERE clave = ? AND valor = 'corriendo' AND actualizado_en < datetime('now', '-10 minutes')`,
      )
      .bind(CLAVE_REPARACION_CREDITO_AVISOS)
      .run();
    if (!Number(retomada.meta?.changes ?? 0)) return null;
  }
  let results: (FilaFrenos & { id: string; limite: number })[];
  try {
    ({ results } = await db
      .prepare(SQL_CANDIDATOS_CREDITO_AVISOS(sqlLimite))
      .all<FilaFrenos & { id: string; limite: number }>());
  } catch (e) {
    await db
      .prepare("DELETE FROM config WHERE clave = ? AND valor = 'corriendo'")
      .bind(CLAVE_REPARACION_CREDITO_AVISOS)
      .run()
      .catch((e2: unknown) => console.error('crédito: no se pudo soltar la marca de la nota', e2));
    throw e;
  }
  const hecho: DevolucionCredito = {
    hecha: true,
    fecha: new Date().toISOString(),
    devueltos: [],
    siguen: [],
  };
  for (const f of results) {
    if (Number(f.limite) > 0) hecho.devueltos.push(String(f.id));
    else {
      const motivos = motivosDe(f);
      hecho.siguen.push({ id: String(f.id), motivos: motivos.length ? motivos : ['sin_credito'] });
    }
  }
  await db
    .prepare("UPDATE config SET valor = ?, actualizado_en = datetime('now') WHERE clave = ?")
    .bind(JSON.stringify(hecho), CLAVE_REPARACION_CREDITO_AVISOS)
    .run();
  console.warn(
    `reparación: ${hecho.devueltos.length} conductores recuperaron el crédito y ${hecho.siguen.length} siguen apagados (C-CREDITO-SOLO-GRAVES)`,
  );
  return hecho;
}

/** Lo que dejó anotado la reparación (null si todavía no corrió). Solo lee. */
export async function devolucionCredito(db: D1Database): Promise<DevolucionCredito | null> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_REPARACION_CREDITO_AVISOS)
    .first<{ valor: string }>();
  if (!f?.valor || f.valor === 'corriendo') return null;
  try {
    return JSON.parse(f.valor) as DevolucionCredito;
  } catch (e) {
    console.error('crédito: la nota de la devolución no se pudo leer', e);
    return null;
  }
}

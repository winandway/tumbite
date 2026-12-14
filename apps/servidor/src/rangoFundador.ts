import {
  type CuposFundador,
  type RangoFundador,
  TOPES_FUNDADOR_DE_FABRICA,
  TOPE_FUNDADOR_POR_DEFECTO,
  ciudadCorta,
  cuposFundador,
} from '@tumbite/compartido';
import { DOMINIOS_DE_PRUEBA } from './correosDePrueba';

/**
 * C-RANGO-FUNDADOR (14 dic 2026, Richard por Gerencia) — todos los países. El rango permanente de
 * «Conductor fundador»: los primeros conductores aprobados de cada ciudad, por orden de aprobación,
 * hasta el tope de la ciudad, cada uno con su número. Los textos y los números de fábrica viven en
 * `@tumbite/compartido/rangoFundador`.
 *
 * - APROBADO = el equipo (o el motor de verificación) aprobó su identidad, o su cuenta quedó activa
 *   («Tu cuenta fue activada», `repartidores.activacion_avisada_en`). En Venezuela hay quien trabaja
 *   dentro del plazo de papeles sin la identidad aprobada todavía: lo cuenta la activación.
 * - ORDEN = la fecha de aprobación más antigua que haya (identidad aprobada o activación); a igual
 *   fecha, quien creó primero su cuenta.
 * - CIUDAD = su ciudad base (`zona_base_id`) o, si no tiene, la de su cuenta.
 * - Solo personas reales: ni cuentas de prueba, ni nuestras («Soporte», @windoce.com, @divoox.com),
 *   ni las de los robots y diagnósticos (sus dominios que no existen), ni borradas. Las cuentas de
 *   ejemplo (@ejemplo.com) sí cuentan: solo existen en el sitio de pruebas y en las pruebas, donde
 *   tienen que comportarse como reales. La cuenta de revisión de las tiendas no tiene trato especial
 *   (C-REVISOR-SIN-TRATO-ESPECIAL).
 * - NUNCA SE QUITA: la tabla `rango_fundador` no deja borrar ni cambiar un rango (disparadores de
 *   `schema.sql`). Bajar el tope solo frena los nuevos. Tampoco se borra con la cuenta: el número
 *   queda ocupado (`borradoEsquema.ts`, «historial»).
 *
 * Una sola consulta otorga (`SQL_OTORGAR`): la usan la pasada retroactiva de la publicación, la
 * aprobación de cada conductor, el cambio de tope y la pasada única al arrancar. Es atómica (D1 corre una
 * sentencia a la vez) y la base impide dos veces el mismo número en una ciudad.
 */

export type OrigenRango = 'retroactivo' | 'al_aprobar' | 'tope';

/** Los dominios de los robots y diagnósticos (nunca personas, tampoco en el sitio de pruebas). */
const ROBOTS = [...DOMINIOS_DE_PRUEBA.filter((d) => d !== 'ejemplo.com'), 'robots.invalid'];

/** SQL: la cuenta `u` es de una persona real para el rango. */
export const CUENTA_REAL_RANGO_SQL = `COALESCE(u.es_prueba, 0) = 0
     AND COALESCE(u.nombre, '') NOT LIKE '%Soporte%'
     AND COALESCE(u.nombre, '') <> 'Cuenta borrada'
     AND COALESCE(u.clave_hash, '') <> 'borrada'
     AND lower(substr(COALESCE(u.correo, ''), instr(COALESCE(u.correo, ''), '@') + 1))
         NOT IN ('windoce.com', 'divoox.com')
     AND ${ROBOTS.map((d) => `lower(COALESCE(u.correo, '')) NOT LIKE '%@${d}'`).join(' AND ')}`;

const esc = (s: string) => s.replace(/'/g, "''");

/** SQL: el tope de la zona `col` (el guardado por el dueño, o el de fábrica, o 300). */
export const TOPE_SQL = (col: string) => `COALESCE(
      (SELECT t.tope FROM rango_fundador_topes t WHERE t.zona_id = ${col}),
      CASE ${col}${Object.entries(TOPES_FUNDADOR_DE_FABRICA)
        .map(([z, n]) => ` WHEN '${esc(z)}' THEN ${Math.floor(n)}`)
        .join('')} ELSE ${TOPE_FUNDADOR_POR_DEFECTO} END)`;

/** SQL: la fecha de aprobación de quien está en `r` (repartidores) y `k` (kyc aprobado). */
const APROBADO_EN = `CASE WHEN r.activacion_avisada_en IS NULL THEN k.revisado_en
              WHEN k.revisado_en IS NULL THEN r.activacion_avisada_en
              WHEN k.revisado_en < r.activacion_avisada_en THEN k.revisado_en
              ELSE r.activacion_avisada_en END`;

const ZONA = 'COALESCE(r.zona_base_id, r.zona_id)';

/**
 * Otorga el rango, en orden de aprobación, a los aprobados sin rango de una ciudad (`?1`; NULL = todas)
 * mientras quede cupo. `?2` = el origen. Los números siguen del último de la ciudad.
 */
export const SQL_OTORGAR = `WITH ap AS (
    SELECT r.usuario_id AS id, ${ZONA} AS zona, u.creado_en AS creado,
           ${APROBADO_EN} AS aprobado_en
      FROM repartidores r
      JOIN usuarios u ON u.id = r.usuario_id
      LEFT JOIN kyc k ON k.usuario_id = r.usuario_id AND k.estado = 'aprobado'
     WHERE (r.activacion_avisada_en IS NOT NULL OR k.usuario_id IS NOT NULL)
       AND ${ZONA} IS NOT NULL
       AND (?1 IS NULL OR ${ZONA} = ?1)
       AND ${CUENTA_REAL_RANGO_SQL}
       AND NOT EXISTS (SELECT 1 FROM rango_fundador f WHERE f.conductor_id = r.usuario_id)
  ), orden AS (
    SELECT ap.*, ROW_NUMBER() OVER (
             PARTITION BY zona ORDER BY aprobado_en IS NULL, aprobado_en, creado, id) AS fila
      FROM ap
  ), cupo AS (
    SELECT z.zona,
           COALESCE((SELECT MAX(f.numero) FROM rango_fundador f WHERE f.zona_id = z.zona), 0) AS ultimo,
           (SELECT COUNT(*) FROM rango_fundador f WHERE f.zona_id = z.zona) AS dados,
           ${TOPE_SQL('z.zona')} AS tope
      FROM (SELECT DISTINCT zona FROM ap) z
  )
  INSERT OR IGNORE INTO rango_fundador (conductor_id, zona_id, numero, aprobado_en, origen)
  SELECT o.id, o.zona, c.ultimo + o.fila, o.aprobado_en, ?2
    FROM orden o JOIN cupo c ON c.zona = o.zona
   WHERE c.dados + o.fila <= c.tope
   ORDER BY o.zona, o.fila`;

/** Otorga lo que toque (en una ciudad o en todas). Devuelve cuántos rangos nuevos dio. */
export async function otorgarRangoFundador(
  db: D1Database,
  origen: OrigenRango,
  zonaId: string | null = null,
): Promise<number> {
  const r = await db.prepare(SQL_OTORGAR).bind(zonaId, origen).run();
  return Number(r.meta?.changes ?? 0);
}

/** La marca de la pasada retroactiva (una sola vez por base). */
export const CLAVE_RANGO_RETROACTIVO = 'rango_fundador_retroactivo_v1';

/**
 * Regla 4: los conductores que ya estaban aprobados reciben el rango en el orden en que fueron
 * aprobados. Corre UNA vez, al arrancar el servidor de la publicación que trae esta pieza (la marca se
 * toma antes, para que dos servidores a la vez no la corran dos veces; si fallara, se suelta la marca y
 * la siguiente vuelta lo intenta). Devuelve cuántos rangos dio, o null si ya estaba hecha.
 */
export async function pasadaRetroactivaFundador(db: D1Database): Promise<number | null> {
  const marca = await db
    .prepare("INSERT OR IGNORE INTO config (clave, valor) VALUES (?, 'corriendo')")
    .bind(CLAVE_RANGO_RETROACTIVO)
    .run();
  if (!Number(marca.meta?.changes ?? 0)) return null;
  try {
    const dados = await otorgarRangoFundador(db, 'retroactivo');
    await db
      .prepare("UPDATE config SET valor = ?, actualizado_en = datetime('now') WHERE clave = ?")
      .bind(JSON.stringify({ hecha: true, otorgados: dados }), CLAVE_RANGO_RETROACTIVO)
      .run();
    return dados;
  } catch (e) {
    await db.prepare('DELETE FROM config WHERE clave = ?').bind(CLAVE_RANGO_RETROACTIVO).run();
    throw e;
  }
}

/**
 * Al aprobar a un conductor: si todavía no tiene el rango, se mira su ciudad (en orden: si alguien
 * aprobado antes que él sigue sin rango, ese va primero). Nunca rompe la aprobación que lo llamó.
 */
export async function rangoAlAprobar(db: D1Database, conductorId: string): Promise<number> {
  try {
    const f = await db
      .prepare(
        `SELECT COALESCE(r.zona_base_id, r.zona_id) AS zona,
                (SELECT 1 FROM rango_fundador g WHERE g.conductor_id = r.usuario_id) AS tiene
           FROM repartidores r WHERE r.usuario_id = ?`,
      )
      .bind(conductorId)
      .first<{ zona: string | null; tiene: number | null }>();
    if (!f?.zona || f.tiene) return 0;
    return await otorgarRangoFundador(db, 'al_aprobar', f.zona);
  } catch (e) {
    console.error('rango fundador: al aprobar', String(e));
    return 0;
  }
}

/** El rango de un conductor (o null): su número y su ciudad. */
export async function rangoDeConductor(
  db: D1Database,
  conductorId: string,
): Promise<RangoFundador | null> {
  const f = await db
    .prepare(
      `SELECT f.numero, z.nombre FROM rango_fundador f LEFT JOIN zonas z ON z.id = f.zona_id
        WHERE f.conductor_id = ?`,
    )
    .bind(conductorId)
    .first<{ numero: number; nombre: string | null }>();
  return f ? { numero: Number(f.numero), ciudad: ciudadCorta(f.nombre) } : null;
}

export type FilaCiudadFundador = CuposFundador & {
  zonaId: string;
  ciudad: string;
  pais: string | null;
  /** El tope sale de fábrica (nadie lo cambió). */
  porDefecto: boolean;
};

export type CambioTopeFundador = {
  id: string;
  zonaId: string;
  ciudad: string;
  antes: number;
  despues: number;
  porNombre: string;
  otorgados: number;
  en: string;
};

/**
 * El panel: por ciudad, el tope, cuántos fundadores hay, cuántos cupos quedan y cuántos quedaron por
 * encima de un tope bajado; y el registro de quién cambió qué. Solo lee: las ciudades abiertas y las
 * que ya tienen fundadores o un tope guardado.
 */
export async function resumenRangoFundador(
  db: D1Database,
): Promise<{ ciudades: FilaCiudadFundador[]; cambios: CambioTopeFundador[] }> {
  const [filas, cambios] = await db.batch([
    db.prepare(
      `SELECT z.id AS zona_id, z.nombre, z.pais,
              (SELECT COUNT(*) FROM rango_fundador f WHERE f.zona_id = z.id) AS fundadores,
              ${TOPE_SQL('z.id')} AS tope,
              (SELECT 1 FROM rango_fundador_topes t WHERE t.zona_id = z.id) AS guardado
         FROM zonas z
        WHERE z.activa = 1
           OR EXISTS (SELECT 1 FROM rango_fundador f WHERE f.zona_id = z.id)
           OR EXISTS (SELECT 1 FROM rango_fundador_topes t WHERE t.zona_id = z.id)
        ORDER BY fundadores DESC, z.nombre`,
    ),
    db.prepare(
      `SELECT c.id, c.zona_id, z.nombre, c.antes, c.despues, c.por_nombre, c.otorgados, c.en
         FROM rango_fundador_cambios c LEFT JOIN zonas z ON z.id = c.zona_id
        ORDER BY c.en DESC, c.rowid DESC LIMIT 50`,
    ),
  ]);
  type F = {
    zona_id: string;
    nombre: string | null;
    pais: string | null;
    fundadores: number;
    tope: number;
    guardado: number | null;
  };
  type C = {
    id: string;
    zona_id: string;
    nombre: string | null;
    antes: number;
    despues: number;
    por_nombre: string;
    otorgados: number;
    en: string;
  };
  return {
    ciudades: ((filas?.results ?? []) as F[]).map((f) => ({
      zonaId: f.zona_id,
      ciudad: ciudadCorta(f.nombre) || f.zona_id,
      pais: f.pais,
      porDefecto: !f.guardado,
      ...cuposFundador(Number(f.tope), Number(f.fundadores)),
    })),
    cambios: ((cambios?.results ?? []) as C[]).map((c) => ({
      id: c.id,
      zonaId: c.zona_id,
      ciudad: ciudadCorta(c.nombre) || c.zona_id,
      antes: Number(c.antes),
      despues: Number(c.despues),
      porNombre: c.por_nombre,
      otorgados: Number(c.otorgados),
      en: c.en,
    })),
  };
}

/**
 * El dueño cambia el tope de una ciudad: queda guardado, con su registro (quién, de cuánto a cuánto) y,
 * si subió y hay aprobados esperando, los siguientes reciben el rango en orden en ese mismo momento.
 * Bajarlo no le quita el rango a nadie.
 */
export async function cambiarTopeFundador(
  db: D1Database,
  p: { zonaId: string; tope: number; porId: string; porNombre: string },
): Promise<{ antes: number; despues: number; otorgados: number }> {
  const antes = await db
    .prepare(`SELECT ${TOPE_SQL('?1')} AS tope`)
    .bind(p.zonaId)
    .first<{ tope: number }>();
  const id = crypto.randomUUID();
  await db.batch([
    db
      .prepare(
        `INSERT INTO rango_fundador_topes (zona_id, tope, actualizado_por, actualizado_en)
         VALUES (?1, ?2, ?3, datetime('now'))
         ON CONFLICT(zona_id) DO UPDATE SET tope = ?2, actualizado_por = ?3, actualizado_en = datetime('now')`,
      )
      .bind(p.zonaId, p.tope, p.porId),
    db
      .prepare(
        `INSERT INTO rango_fundador_cambios (id, zona_id, antes, despues, por_id, por_nombre)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(id, p.zonaId, Number(antes?.tope ?? 0), p.tope, p.porId, p.porNombre),
  ]);
  const otorgados = await otorgarRangoFundador(db, 'tope', p.zonaId);
  if (otorgados)
    await db
      .prepare('UPDATE rango_fundador_cambios SET otorgados = ? WHERE id = ?')
      .bind(otorgados, id)
      .run();
  return { antes: Number(antes?.tope ?? 0), despues: p.tope, otorgados };
}

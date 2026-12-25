/**
 * C-CASOS-SOPORTE-DOS-CAPAS (25 dic 2026, Richard) — todos los países. La ÚNICA lectura de un caso que
 * pueden usar el correo, el panel del Gerente y Camila. Este archivo solo conoce la capa pública de la
 * bitácora: la nota técnica del equipo vive en otra tabla y aquí no se nombra ni se lee. Lo exige
 * `dosCapas.test.ts`, archivo por archivo.
 */
export const ESTADOS_CASO = ['recibido', 'en_proceso', 'esperando_gerente', 'resuelto'] as const;
export type EstadoCaso = (typeof ESTADOS_CASO)[number];
export const TIPOS_CASO = ['recarga', 'retiro', 'verificacion', 'acceso', 'viaje', 'otro'] as const;
export type TipoCaso = (typeof TIPOS_CASO)[number];
export const AFECTADOS_CASO = ['conductor', 'cliente', 'comercio'] as const;
export type AfectadoCaso = (typeof AFECTADOS_CASO)[number];

export const numeroDeCaso = (n: number) => `C-${n}`;

/** «C-214», «c214», «caso 214» o «#214» → 214. */
export function leerNumeroDeCaso(texto: string): number | null {
  const m = /(?:^|[^A-Za-z0-9])C[-\s]?(\d{1,7})(?!\d)/i.exec(texto);
  const n = m ? Number(m[1]) : NaN;
  return Number.isInteger(n) && n > 0 ? n : null;
}

export type CasoPublico = {
  id: string;
  numero: number;
  codigo: string;
  persona_id: string;
  zona_id: string;
  ciudad: string;
  pais: string;
  afectado_tipo: '' | AfectadoCaso;
  afectado_id: string | null;
  afectado_nombre: string;
  tipo: TipoCaso;
  urgencia: 'normal' | 'alta';
  estado: EstadoCaso;
  resumen: string;
  hilo: string;
  creado_en: string;
  movido_en: string;
  cerrado_en: string | null;
};

export type NotaPublica = {
  id: string;
  autor: 'equipo' | 'gerente' | 'camila';
  estado: '' | EstadoCaso;
  entendimos: string;
  hicimos: string;
  falta: string;
  te_toca: string;
  texto: string;
  correo: string;
  /** Desde qué dirección escribió, si no fue la persona del caso. Vacío: fue ella. */
  desde_otra: string;
  creado_en: string;
};

const CASO = `c.id, c.numero, p.codigo, c.persona_id, c.zona_id, COALESCE(z.nombre, '') AS ciudad, c.pais,
  c.afectado_tipo, c.afectado_id, c.afectado_nombre, c.tipo, c.urgencia, c.estado, c.resumen, c.hilo,
  c.creado_en, c.movido_en, c.cerrado_en`;
const DESDE = `FROM casos_soporte c JOIN soporte_personas p ON p.id = c.persona_id
  LEFT JOIN zonas z ON z.id = c.zona_id`;
const NOTA =
  'id, autor, estado, entendimos, hicimos, falta, te_toca, texto, correo, desde_otra, creado_en';

export async function casoPublico(db: D1Database, id: string) {
  return db.prepare(`SELECT ${CASO} ${DESDE} WHERE c.id = ?`).bind(id).first<CasoPublico>();
}

export async function casoPublicoPorNumero(db: D1Database, numero: number) {
  return db.prepare(`SELECT ${CASO} ${DESDE} WHERE c.numero = ?`).bind(numero).first<CasoPublico>();
}

export async function casoPublicoPorHilo(db: D1Database, hilo: string) {
  return db.prepare(`SELECT ${CASO} ${DESDE} WHERE c.hilo = ?`).bind(hilo).first<CasoPublico>();
}

/** La bitácora que ve quien pidió el caso, de la más vieja a la más nueva. */
export async function notasPublicas(db: D1Database, casoId: string, max = 40) {
  const { results } = await db
    .prepare(
      `SELECT ${NOTA} FROM casos_soporte_publico WHERE caso_id = ? ORDER BY creado_en DESC, rowid DESC LIMIT ?`,
    )
    .bind(casoId, max)
    .all<NotaPublica>();
  return results.reverse();
}

export async function notaPublica(db: D1Database, notaId: string) {
  return db
    .prepare(`SELECT ${NOTA} FROM casos_soporte_publico WHERE id = ?`)
    .bind(notaId)
    .first<NotaPublica>();
}

/** Los casos de una persona: primero los abiertos, y de los cerrados, los últimos. */
export async function casosDePersona(db: D1Database, personaId: string, cerrados = 5) {
  const { results } = await db
    .prepare(
      `SELECT * FROM (
         SELECT ${CASO}, 0 AS orden ${DESDE} WHERE c.persona_id = ?1 AND c.estado <> 'resuelto'
         UNION ALL
         SELECT * FROM (SELECT ${CASO}, 1 AS orden ${DESDE}
                         WHERE c.persona_id = ?1 AND c.estado = 'resuelto'
                         ORDER BY c.cerrado_en DESC LIMIT ?2)
       ) ORDER BY orden, movido_en DESC LIMIT 60`,
    )
    .bind(personaId, cerrados)
    .all<CasoPublico>();
  return results;
}

/** Todos los casos de una persona, para «Mis casos» (los más movidos primero). */
export async function historialDePersona(db: D1Database, personaId: string, max = 100) {
  const { results } = await db
    .prepare(
      `SELECT ${CASO} ${DESDE} WHERE c.persona_id = ?
        ORDER BY (c.estado = 'resuelto'), c.movido_en DESC LIMIT ?`,
    )
    .bind(personaId, max)
    .all<CasoPublico>();
  return results;
}

/** Los casos de la ciudad que pidieron OTRAS gerencias: el Gerente de Zona los ve en «Mis casos». */
export async function casosDeLaCiudad(
  db: D1Database,
  zonaId: string,
  menosPersona: string,
  max = 100,
) {
  const { results } = await db
    .prepare(
      `SELECT ${CASO} ${DESDE} WHERE c.zona_id = ? AND c.persona_id <> ?
        ORDER BY (c.estado = 'resuelto'), c.movido_en DESC LIMIT ?`,
    )
    .bind(zonaId, menosPersona, max)
    .all<CasoPublico>();
  return results;
}

/** Los casos que ha tenido una cuenta (para su ficha). */
export async function casosDeAfectado(db: D1Database, usuarioId: string, max = 30) {
  const { results } = await db
    .prepare(`SELECT ${CASO} ${DESDE} WHERE c.afectado_id = ? ORDER BY c.creado_en DESC LIMIT ?`)
    .bind(usuarioId, max)
    .all<CasoPublico>();
  return results;
}

/** Los cargos de gerencia que tiene una cuenta, cada uno con su código de soporte («VAL-2»). */
const PERSONAS_DE_CUENTA = `
  SELECT p.id FROM soporte_personas p WHERE
    (p.cargo = 'gerente_zona' AND p.ref_id IN (SELECT id FROM gerentes_zona WHERE usuario_id = ?1))
    OR (p.cargo = 'fleet_partner' AND p.ref_id IN (SELECT id FROM socios_flota WHERE usuario_id = ?1))
    OR (p.cargo = 'gerente_operaciones' AND p.ref_id IN (
      SELECT o.id FROM gerentes_operaciones o JOIN usuarios u
        ON u.telefono_canonico = REPLACE(REPLACE(REPLACE(o.telefono, '+', ''), '-', ''), ' ', '')
       WHERE u.id = ?1))`;

export type CodigoDeCuenta = {
  codigo: string;
  cargo: 'gerente_zona' | 'gerente_operaciones' | 'fleet_partner';
  zona_id: string;
  ciudad: string;
  pais: string;
};

/**
 * Para la ficha del superadmin: el código de soporte de una cuenta que es gerencia (uno por cargo) y
 * los casos que ella pidió. Una cuenta que no es gerencia devuelve las dos listas vacías. Solo lee.
 */
export async function gerenciaDeCuenta(db: D1Database, usuarioId: string, max = 30) {
  const [codigos, pedidos] = await Promise.all([
    db
      .prepare(
        `SELECT p.codigo, p.cargo, p.zona_id, COALESCE(z.nombre, '') AS ciudad, COALESCE(z.pais, '') AS pais
           FROM soporte_personas p LEFT JOIN zonas z ON z.id = p.zona_id
          WHERE p.id IN (${PERSONAS_DE_CUENTA}) ORDER BY p.creado_en`,
      )
      .bind(usuarioId)
      .all<CodigoDeCuenta>(),
    db
      .prepare(
        `SELECT ${CASO} ${DESDE} WHERE c.persona_id IN (${PERSONAS_DE_CUENTA})
          ORDER BY c.creado_en DESC LIMIT ?2`,
      )
      .bind(usuarioId, max)
      .all<CasoPublico>(),
  ]);
  return { codigos: codigos.results, pedidos: pedidos.results };
}

/** La última nota del equipo: el punto en que va el caso. */
export function ultimaDelEquipo(notas: NotaPublica[]) {
  return [...notas].reverse().find((n) => n.autor === 'equipo') ?? null;
}

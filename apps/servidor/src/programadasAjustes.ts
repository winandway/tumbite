import {
  AJUSTES_PROGRAMADAS_FABRICA,
  type AjustesProgramadas,
  esquemaAjustesProgramadas,
} from '@tumbite/compartido';

/**
 * C-PROGRAMADA-ANTICIPADA (17 dic 2026): los ajustes de «Carreras programadas» (Configuración) y la
 * pregunta «¿esta operación es la programada reservada de ese conductor?». Aparte de
 * programadasAnticipadas.ts para que el despacho (operaciones.ts) los lea sin depender de él.
 */
export const CLAVE_AJUSTES_PROGRAMADAS = 'programadas_ajustes';
/** Cuánto se guarda en memoria lo leído (por servidor). */
export const CACHE_AJUSTES_PROGRAMADAS_MS = 60_000;
export function ajustesProgramadasDeValor(valor: string | null | undefined): AjustesProgramadas {
  if (!valor) return AJUSTES_PROGRAMADAS_FABRICA;
  try {
    const r = esquemaAjustesProgramadas.safeParse(JSON.parse(valor));
    if (r.success) return r.data;
  } catch {
    // Cae al aviso de abajo.
  }
  console.error('programadas: ajustes ilegibles, van los de fábrica');
  return AJUSTES_PROGRAMADAS_FABRICA;
}

const memoria = new WeakMap<D1Database, { hasta: number; ajustes: AjustesProgramadas }>();

/** Los ajustes vigentes: una lectura de la base por minuto y servidor. */
export async function leerAjustesProgramadas(db: D1Database, ahora = Date.now()) {
  const g = memoria.get(db);
  if (g && g.hasta > ahora) return g.ajustes;
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_AJUSTES_PROGRAMADAS)
    .first<{ valor: string }>();
  const ajustes = ajustesProgramadasDeValor(f?.valor);
  memoria.set(db, { hasta: ahora + CACHE_AJUSTES_PROGRAMADAS_MS, ajustes });
  return ajustes;
}

export function olvidarAjustesProgramadas(db: D1Database) {
  memoria.delete(db);
}

/**
 * ¿Esta operación es la programada que ESE conductor tiene reservada? (El turno del conductor de
 * confianza se la guarda hasta `minutosSinConexion` antes y no le pide saldo otra vez.)
 */
export async function esReservaActiva(db: D1Database, operacionId: string, conductorId: string) {
  const f = await db
    .prepare(
      "SELECT 1 FROM reservas_programadas WHERE programado_id = ? AND conductor_id = ? AND estado = 'activa'",
    )
    .bind(operacionId, conductorId)
    .first();
  return Boolean(f);
}

/** «2026-11-14 15:30:00» (UTC) → Date. */
export const deSql = (s: string) => new Date(`${s.replace(' ', 'T')}Z`);

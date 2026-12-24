import type { Env } from '../env';
import type { Canal } from './memoria';

/**
 * C-CAMILA-RAFAGA (10 dic 2026) — todos los países. Por WhatsApp la gente escribe en varios mensajes
 * cortos seguidos. Camila espera un momento y contesta UNA vez a todo junto; no repite el mismo texto.
 */
export const ESPERA_RAFAGA_MS = 8_000;
const MAX_JUNTOS = 10;
const MINUTOS_JUNTOS = 3;
/** Lo que se guarda sin contestar (sticker, respuesta automática de un negocio). */
export const SIN_RESPUESTA = 'sin_respuesta';

export async function esperarRafaga(env: Env) {
  const ms = Number(env.CAMILA_RAFAGA_MS ?? ESPERA_RAFAGA_MS);
  if (ms > 0) await new Promise((r) => setTimeout(r, Math.min(ms, 15_000)));
}

/** ¿Entró otro mensaje de la persona, todavía sin contestar, después de este? Ese contesta por todos. */
export async function llegoOtro(
  db: D1Database,
  personaId: string,
  mensajeId: string,
  canal: Canal,
) {
  const ultimo = await db
    .prepare(
      `SELECT id, autor FROM camila_mensajes
        WHERE persona_id = ? AND canal = ? AND COALESCE(herramienta, '') <> ?
        ORDER BY creado_en DESC, rowid DESC LIMIT 1`,
    )
    .bind(personaId, canal, SIN_RESPUESTA)
    .first<{ id: string; autor: string }>();
  return ultimo?.autor === 'persona' && ultimo.id !== mensajeId;
}

/**
 * Los mensajes de la persona que aún no tienen respuesta, juntos, del más viejo al más nuevo. Solo los
 * de ESE canal: lo escrito dentro de la app no se junta con WhatsApp (C-CAMILA-IA-SIN-PREGUNTAR).
 */
export async function pendientesJuntos(db: D1Database, personaId: string, canal: Canal) {
  const { results } = await db
    .prepare(
      `SELECT autor, texto, creado_en >= datetime('now', '-${MINUTOS_JUNTOS} minutes') AS reciente
         FROM camila_mensajes
        WHERE persona_id = ? AND canal = ? AND COALESCE(herramienta, '') <> ?
        ORDER BY creado_en DESC, rowid DESC LIMIT ${MAX_JUNTOS}`,
    )
    .bind(personaId, canal, SIN_RESPUESTA)
    .all<{ autor: string; texto: string; reciente: number }>();
  const juntos: string[] = [];
  for (const m of results) {
    if (m.autor !== 'persona' || Number(m.reciente) !== 1) break;
    juntos.unshift(m.texto);
  }
  return juntos.join('\n').slice(-2000);
}

/** El último mensaje de la persona ANTES de lo que está pendiente (para entender una repregunta). */
export async function anteriorDeLaPersona(db: D1Database, personaId: string) {
  const r = await db
    .prepare(
      `SELECT texto FROM camila_mensajes
        WHERE persona_id = ?1 AND autor = 'persona' AND COALESCE(herramienta, '') <> ?2
          AND creado_en >= datetime('now', '-30 minutes')
          AND rowid < (SELECT MAX(rowid) FROM camila_mensajes WHERE persona_id = ?1 AND autor <> 'persona')
        ORDER BY creado_en DESC, rowid DESC LIMIT 1`,
    )
    .bind(personaId, SIN_RESPUESTA)
    .first<{ texto: string }>();
  return r?.texto ?? null;
}

/**
 * C-CAMILA-COMPRUEBA: ¿lo último que se le escribió fue una PREGUNTA del equipo por la puerta (nadie quedó
 * mirando el hilo)? Entonces lo que la persona conteste es para el equipo.
 */
export async function elEquipoPregunto(db: D1Database, personaId: string) {
  const r = await db
    .prepare(
      `SELECT autor, autor_id, texto, creado_en >= datetime('now', '-24 hours') AS reciente
         FROM camila_mensajes WHERE persona_id = ? AND autor <> 'persona'
        ORDER BY creado_en DESC, rowid DESC LIMIT 1`,
    )
    .bind(personaId)
    .first<{ autor: string; autor_id: string | null; texto: string; reciente: number }>();
  return Boolean(
    r?.autor === 'equipo' &&
    r.autor_id?.startsWith('puerta:') &&
    Number(r.reciente) === 1 &&
    r.texto.includes('?'),
  );
}

/** ¿Camila ya mandó este mismo texto hace poco? */
export async function yaLoDije(db: D1Database, personaId: string, texto: string, minutos: number) {
  const r = await db
    .prepare(
      `SELECT 1 FROM camila_mensajes WHERE persona_id = ? AND autor = 'camila' AND texto = ?
          AND creado_en >= datetime('now', ?) LIMIT 1`,
    )
    .bind(personaId, texto, `-${minutos} minutes`)
    .first();
  return Boolean(r);
}

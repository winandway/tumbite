import { enviarCorreo } from './correo';
import { cupoDelDia, cupoPasado } from './correoCupo';
import type { Env } from './env';
import { mandarConfirmacion } from './rutas/cuentas';

/**
 * C-CORREO-REENVIAR-PERDIDOS (13 dic 2026, Richard por Gerencia) — todos los países. La noche del 12
 * el cupo de 1.000 correos se llenó y los correos indispensables que vinieron después no salieron: 38
 * enlaces de «Confirma tu correo» y 2 avisos de «Cambió tu cuenta de cobro». Esta pieza los vuelve a
 * mandar, UNA vez cada uno, solo si todavía sirven:
 * - la confirmación, si la cuenta sigue sin confirmar y no tiene un enlace vigente sacado después (sale
 *   un enlace NUEVO por la ruta del producto, con la línea de disculpa; uno por persona);
 * - el aviso de cuenta de cobro, siempre (es de seguridad del dinero), con su texto original.
 * Lo usa el botón «Reenviar lo que no salió» del panel y el reloj de cada hora, que lo corre solo
 * cuando el cupo del día ya bajó (después de que se reinicia). Cada reenvío queda en correos_reenviados.
 */
export const DIAS_PERDIDOS = 7;
export const LOTE_PERDIDOS = 40;
/** El reloj solo reenvía con el día por debajo de este tramo del cupo. */
export const CUPO_REENVIAR = 0.5;

const ASUNTOS_CONFIRMAR = ['Confirma tu correo de Divoox', 'Confirm your Divoox email'];
const ASUNTOS_COBRO = [
  'Cambió tu cuenta de cobro en Divoox',
  'Your Divoox payout account was changed',
];

export type Perdido = {
  id: string;
  usuario_id: string;
  clase: 'confirmar' | 'cobro';
  asunto: string;
  texto: string;
  creado_en: string;
  nombre: string;
  correo: string;
  idioma: string | null;
};

const SQL_PERDIDOS = `
  SELECT c.id, c.usuario_id, c.asunto, c.texto, c.creado_en, u.nombre, u.correo, u.idioma,
    CASE WHEN c.asunto IN (SELECT value FROM json_each(?1)) THEN 'confirmar' ELSE 'cobro' END AS clase
  FROM comunicaciones c JOIN usuarios u ON u.id = c.usuario_id
  WHERE c.canal = 'correo' AND c.estado = 'fallido'
    AND c.creado_en > datetime('now', '-${DIAS_PERDIDOS} days')
    AND (c.asunto IN (SELECT value FROM json_each(?1)) OR c.asunto IN (SELECT value FROM json_each(?2)))
    AND NOT EXISTS (SELECT 1 FROM correos_reenviados r WHERE r.comunicacion_id = c.id)
    AND NOT EXISTS (SELECT 1 FROM correos_rebotados b WHERE b.correo = u.correo)
    AND u.activo = 1
  ORDER BY c.creado_en`;

/** Lo que falló y todavía sirve mandar: una confirmación por persona; cada aviso de cobro. */
export async function correosPerdidos(db: D1Database): Promise<Perdido[]> {
  const { results } = await db
    .prepare(SQL_PERDIDOS)
    .bind(JSON.stringify(ASUNTOS_CONFIRMAR), JSON.stringify(ASUNTOS_COBRO))
    .all<Perdido>();
  const confirmar = results.filter((p) => p.clase === 'confirmar');
  const utiles = new Set<string>();
  if (confirmar.length) {
    const { results: sigue } = await db
      .prepare(
        `SELECT u.id FROM usuarios u WHERE u.id IN (SELECT value FROM json_each(?))
           AND u.correo_confirmado_en IS NULL
           AND NOT EXISTS (SELECT 1 FROM confirmaciones k JOIN comunicaciones c2 ON c2.usuario_id = k.usuario_id
             WHERE k.usuario_id = u.id AND k.usada_en IS NULL AND k.expira_en > datetime('now')
               AND c2.canal = 'correo' AND c2.estado = 'enviado' AND c2.asunto IN (SELECT value FROM json_each(?))
               AND c2.creado_en >= k.creada_en)`,
      )
      .bind(JSON.stringify(confirmar.map((p) => p.usuario_id)), JSON.stringify(ASUNTOS_CONFIRMAR))
      .all<{ id: string }>();
    for (const s of sigue) utiles.add(s.id);
  }
  const vistos = new Set<string>();
  return results.filter((p) => {
    if (p.clase === 'cobro') return true;
    if (!utiles.has(p.usuario_id) || vistos.has(p.usuario_id)) return false;
    vistos.add(p.usuario_id);
    return true;
  });
}

/** Cuántos hay, sin mandar nada (lo que muestra el panel). */
export async function contarPerdidos(db: D1Database) {
  const l = await correosPerdidos(db);
  return {
    total: l.length,
    confirmar: l.filter((p) => p.clase === 'confirmar').length,
    cobro: l.filter((p) => p.clase === 'cobro').length,
  };
}

/**
 * Reenvía lo perdido que todavía sirve. Cada fila se anota ANTES de mandar (nunca dos veces). Si el
 * cupo vuelve a cortar, el correo queda en la fila de aplazados y la vuelta se para.
 */
export async function reenviarPerdidos(
  env: Env,
  db: D1Database,
): Promise<{ enviados: number; fallidos: number; aplazados: number; quedan: number }> {
  const lista = await correosPerdidos(db);
  let enviados = 0;
  let fallidos = 0;
  let aplazados = 0;
  for (const p of lista.slice(0, LOTE_PERDIDOS)) {
    // Una confirmación cuenta por persona: se marcan todas las fallidas de esa persona.
    const ids =
      p.clase === 'confirmar'
        ? (
            await db
              .prepare(
                `SELECT id FROM comunicaciones WHERE usuario_id = ? AND canal = 'correo' AND estado = 'fallido'
                   AND asunto IN (SELECT value FROM json_each(?))`,
              )
              .bind(p.usuario_id, JSON.stringify(ASUNTOS_CONFIRMAR))
              .all<{ id: string }>()
          ).results.map((x) => x.id)
        : [p.id];
    const marcas = await db.batch(
      ids.map((id) =>
        db
          .prepare(
            'INSERT OR IGNORE INTO correos_reenviados (comunicacion_id, usuario_id, clase) VALUES (?, ?, ?)',
          )
          .bind(id, p.usuario_id, p.clase),
      ),
    );
    // Otra vuelta ya lo tomó: no se manda dos veces.
    if (!marcas.some((m) => m.meta.changes)) continue;
    const idioma: 'es' | 'en' = p.idioma === 'en' ? 'en' : 'es';
    const r =
      p.clase === 'confirmar'
        ? await mandarConfirmacion(
            env,
            db,
            { id: p.usuario_id, nombre: p.nombre, correo: p.correo, idioma },
            true,
          )
        : await enviarCorreo(env, {
            de: 'avisos',
            para: p.correo,
            asunto: p.asunto,
            texto: p.texto,
            prioridad: 'indispensable',
            tipo: 'cuenta de cobro cambiada',
          });
    if (r.ok) {
      enviados++;
      continue;
    }
    // El cupo volvió a cortar: quedó en la fila de aplazados (sale primero mañana, con su marca
    // puesta para no duplicarlo) y se para la vuelta.
    if (r.porCupo) {
      aplazados++;
      break;
    }
    fallidos++;
  }
  return {
    enviados,
    fallidos,
    aplazados,
    quedan: Math.max(0, lista.length - enviados - fallidos - aplazados),
  };
}

export const TAREA_CORREOS_PERDIDOS = {
  nombre: 'correos_perdidos',
  critica: false,
  cada: 'hora' as const,
  escriturasEsperadas: LOTE_PERDIDOS * 4,
  correr: async (env: Env, db: D1Database) => {
    // Solo con el cupo del día ya reiniciado: si no, lo reenviado se volvería a perder.
    // C-CORREO-CUPO-NACIONAL: el cupo es el del país (la central), no uno vacío de la base del estado.
    if (cupoPasado(await cupoDelDia(env.DB_CENTRAL ?? db), CUPO_REENVIAR))
      return { enviados: 0, fallidos: 0, aplazados: 0, quedan: -1 };
    return reenviarPerdidos(env, db);
  },
};

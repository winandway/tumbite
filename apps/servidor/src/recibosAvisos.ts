import type { Env } from './env';
import { pedirRecibos } from './notificaciones';

/**
 * C-RECIBOS-AVISOS (6 dic 2026, Guayana) — todos los países. Que Expo diga «ok» al mandar solo
 * significa que tomó el aviso. El recibo dice si lo entregó a Google o Apple, o por qué no
 * (teléfono que ya no existe, demasiados avisos, credenciales). Expo lo guarda un día; se pide
 * pasados 15 minutos.
 */

/** Guarda el ticket de cada aviso de una campaña (una escritura por lote de 50). */
export async function guardarTickets(
  db: D1Database,
  avisoId: string,
  tickets: { usuarioId: string; token: string; id: string }[],
) {
  const validos = tickets.filter((t) => t.id && t.usuarioId);
  if (!validos.length) return;
  await db.batch(
    validos.map((t) =>
      db
        .prepare(
          'INSERT OR IGNORE INTO avisos_recibos (ticket_id, aviso_id, usuario_id, token) VALUES (?, ?, ?, ?)',
        )
        .bind(t.id, avisoId, t.usuarioId, t.token),
    ),
  );
}

export type RevisionRecibos = {
  revisados: number;
  entregados: number;
  fallidos: number;
  sinRecibo: number;
};

/**
 * Lo corre el reloj. Lee hasta 1000 tickets pendientes con más de 15 minutos; si no hay, no
 * escribe nada. Un ticket que pasó el día sin recibo queda «sin_recibo» (Expo ya lo borró).
 */
export async function revisarRecibosAvisos(env: Env, db: D1Database): Promise<RevisionRecibos> {
  const res: RevisionRecibos = { revisados: 0, entregados: 0, fallidos: 0, sinRecibo: 0 };
  const vencidos = await db
    .prepare(
      `UPDATE avisos_recibos SET estado = 'sin_recibo', revisado_en = datetime('now')
        WHERE estado = 'enviado' AND creado_en < datetime('now', '-24 hours')`,
    )
    .run();
  res.sinRecibo = Number(vencidos.meta?.changes ?? 0);
  const pendientes = await db
    .prepare(
      `SELECT ticket_id AS id, token FROM avisos_recibos
        WHERE estado = 'enviado' AND creado_en < datetime('now', '-15 minutes')
        ORDER BY creado_en LIMIT 1000`,
    )
    .all<{ id: string; token: string }>();
  const filas = pendientes.results ?? [];
  if (!filas.length) return res;
  const recibos = await pedirRecibos(
    env,
    filas.map((f) => f.id),
  );
  const sentencias: D1PreparedStatement[] = [];
  for (const f of filas) {
    const r = recibos[f.id];
    if (!r) continue; // Expo todavía no lo tiene: se pregunta en la vuelta siguiente.
    res.revisados++;
    if (r.status === 'ok') {
      res.entregados++;
      sentencias.push(
        db
          .prepare(
            "UPDATE avisos_recibos SET estado = 'entregado', error = '', revisado_en = datetime('now') WHERE ticket_id = ?",
          )
          .bind(f.id),
      );
      continue;
    }
    res.fallidos++;
    const error = (r.details?.error ?? r.message ?? 'error').slice(0, 120);
    sentencias.push(
      db
        .prepare(
          "UPDATE avisos_recibos SET estado = 'fallo', error = ?, revisado_en = datetime('now') WHERE ticket_id = ?",
        )
        .bind(error, f.id),
    );
    if (error === 'DeviceNotRegistered')
      sentencias.push(
        db.prepare('UPDATE dispositivos SET activo = 0 WHERE token = ?').bind(f.token),
      );
  }
  if (sentencias.length) await db.batch(sentencias);
  return res;
}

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
  tickets: { usuarioId: string; token: string; id: string; visto_en?: string }[],
) {
  const validos = tickets.filter((t) => t.id && t.usuarioId);
  if (!validos.length) return;
  await db.batch(
    validos.map((t) =>
      db
        .prepare(
          'INSERT OR IGNORE INTO avisos_recibos (ticket_id, aviso_id, usuario_id, token, registro_visto_en) VALUES (?, ?, ?, ?, ?)',
        )
        .bind(t.id, avisoId, t.usuarioId, t.token, t.visto_en ?? null),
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
      `SELECT ticket_id AS id, token,usuario_id,creado_en,registro_visto_en FROM avisos_recibos
        WHERE estado = 'enviado' AND creado_en < datetime('now', '-15 minutes')
        ORDER BY creado_en LIMIT 1000`,
    )
    .all<{
      id: string;
      token: string;
      usuario_id: string;
      creado_en: string;
      registro_visto_en: string | null;
    }>();
  const filas = pendientes.results ?? [];
  if (!filas.length) return res;
  const recibos = await pedirRecibos(
    env,
    filas.map((f) => f.id),
  );
  const sentencias: D1PreparedStatement[] = [];
  const cierres = new Map<number, boolean>();
  for (const f of filas) {
    const r = recibos[f.id];
    if (!r || (r.status !== 'ok' && r.status !== 'error')) continue;
    const ok = r.status === 'ok';
    const error = ok ? '' : (r.details?.error ?? r.message ?? 'error').slice(0, 120);
    // Ambas sentencias en la misma transacción. Una revisión previa protege también al dispositivo.
    if (!ok && r.details?.error === 'DeviceNotRegistered')
      sentencias.push(
        db
          .prepare(
            `UPDATE dispositivos SET activo=0 WHERE token=? AND usuario_id=? AND visto_en=? AND visto_en < ? AND activo=1
        AND EXISTS (SELECT 1 FROM avisos_recibos WHERE ticket_id=? AND estado='enviado')`,
          )
          .bind(f.token, f.usuario_id, f.registro_visto_en, f.creado_en, f.id),
      );
    cierres.set(sentencias.length, ok);
    sentencias.push(
      db
        .prepare(
          `UPDATE avisos_recibos SET estado=?, error=?, revisado_en=datetime('now')
      WHERE ticket_id=? AND estado='enviado'`,
        )
        .bind(ok ? 'entregado' : 'fallo', error, f.id),
    );
  }
  if (sentencias.length) {
    const resultados = await db.batch(sentencias);
    resultados.forEach((r, i) => {
      const ok = cierres.get(i);
      if (ok === undefined || r.meta.changes !== 1) return;
      res.revisados++;
      if (ok) res.entregados++;
      else res.fallidos++;
    });
  }
  return res;
}

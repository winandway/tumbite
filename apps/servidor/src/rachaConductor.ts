import type { D1Database } from '@cloudflare/workers-types';

/**
 * C-RACHA-CONDUCTOR (14 dic 2026, Richard por Gerencia; como la racha de días de DiDi y Bolt) — todos
 * los países. La llamita de arriba del Inicio de Driver: cuántos días SEGUIDOS terminó al menos un
 * pedido, viaje, envío o carga. Cuenta hasta hoy; si hoy todavía no trabajó, la racha de ayer sigue
 * viva hasta que termine el día (no se pierde al abrir la app por la mañana).
 *
 * El día es el del celular del conductor: la app manda su desfase en minutos (`desfase`, el de
 * `new Date().getTimezoneOffset()` con el signo cambiado). Solo lee; mira los últimos 62 días.
 */
export const DIAS_MAXIMOS_RACHA = 60;

/** Pasa un desfase cualquiera a uno válido (−12 h a +14 h, en minutos enteros). */
export function desfaseValido(texto: string | undefined): number {
  const n = Math.round(Number(texto));
  if (!Number.isFinite(n)) return 0;
  return Math.min(840, Math.max(-720, n));
}

/** El día (AAAA-MM-DD) de un instante, corrido por el desfase del celular. */
export function diaLocal(instante: Date, desfaseMin: number): string {
  return new Date(instante.getTime() + desfaseMin * 60_000).toISOString().slice(0, 10);
}

/** Cuántos días seguidos hay en `dias` terminando hoy (o ayer, si hoy todavía no trabajó). */
export function rachaDesdeDias(dias: readonly string[], hoy: string): number {
  const con = new Set(dias);
  const menosUno = (d: string) =>
    new Date(Date.parse(`${d}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  let dia = con.has(hoy) ? hoy : menosUno(hoy);
  let n = 0;
  while (con.has(dia) && n < DIAS_MAXIMOS_RACHA) {
    n += 1;
    dia = menosUno(dia);
  }
  return n;
}

/** La racha del conductor, leída de sus pedidos entregados y sus operaciones terminadas. */
export async function rachaDe(
  db: D1Database,
  conductorId: string,
  desfaseMin: number,
  ahora = new Date(),
): Promise<number> {
  const corrimiento = `${desfaseMin >= 0 ? '+' : ''}${desfaseMin} minutes`;
  const filas = await db
    .prepare(
      `SELECT DISTINCT date(t, ?1) AS dia FROM (
         SELECT entregado_en AS t FROM pedidos
          WHERE repartidor_id = ?2 AND estado = 'entregado' AND entregado_en >= datetime('now', '-62 days')
         UNION ALL
         SELECT actualizado_en AS t FROM operaciones
          WHERE conductor_id = ?2 AND estado_general = 'terminada' AND actualizado_en >= datetime('now', '-62 days')
       ) WHERE t IS NOT NULL`,
    )
    .bind(corrimiento, conductorId)
    .all<{ dia: string }>();
  return rachaDesdeDias(
    (filas.results ?? []).map((f) => f.dia),
    diaLocal(ahora, desfaseMin),
  );
}

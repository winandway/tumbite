import { recordar } from './memoriaCorta';

/**
 * C-SONDEO-DEL-SERVIDOR (16 dic 2026, emergencia por base saturada, orden de Gerencia) — todos los
 * países. El servidor le dice a Driver cada cuánto preguntar, sin compilar la app de nuevo:
 * - `sondeoMs`: el carril rápido (estado, ofertas, viaje en curso). 5 s, como siempre.
 * - `sondeoLentoMs`: el carril lento (panel de servicios, billetera, ruta de Flex). 30 s; tras
 *   cualquier acción del conductor, un aviso o volver a la app, se pide en el acto.
 * Con carga alta, el equipo los sube en Configuración (fila `driver_sondeo` de `config`, JSON
 * `{"rapidoMs":8000,"lentoMs":60000}`) y llega a todos en un minuto. Los topes protegen al conductor:
 * el carril rápido nunca pasa de 15 s (una oferta no puede llegar tarde).
 */
export const SONDEO_RAPIDO_MS = 5_000;
export const SONDEO_LENTO_MS = 30_000;
const TOPE_RAPIDO_MS = 15_000;
const TOPE_LENTO_MS = 120_000;

export type RitmoSondeo = { sondeoMs: number; sondeoLentoMs: number };

export function ritmoDesde(valor: string | null | undefined): RitmoSondeo {
  let j: { rapidoMs?: unknown; lentoMs?: unknown } = {};
  try {
    j = valor ? (JSON.parse(valor) as typeof j) : {};
  } catch {
    j = {};
  }
  const entre = (v: unknown, def: number, min: number, max: number) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? Math.min(max, Math.max(min, Math.round(n))) : def;
  };
  const sondeoMs = entre(j.rapidoMs, SONDEO_RAPIDO_MS, 3_000, TOPE_RAPIDO_MS);
  return { sondeoMs, sondeoLentoMs: entre(j.lentoMs, SONDEO_LENTO_MS, sondeoMs, TOPE_LENTO_MS) };
}

export function ritmoSondeo(db: D1Database): Promise<RitmoSondeo> {
  return recordar('driver_sondeo', async () =>
    ritmoDesde(
      (
        await db
          .prepare("SELECT valor FROM config WHERE clave = 'driver_sondeo'")
          .first<{ valor: string }>()
          .catch(() => null)
      )?.valor,
    ),
  );
}

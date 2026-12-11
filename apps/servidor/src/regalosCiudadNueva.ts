import { MONEDA_SALDO_DIVOOX } from '@tumbite/compartido';
import type { Env } from './env';

/**
 * C-CIUDAD-NACE-CON-REGALOS (30 nov 2026, roadmap 0.46b, orden de Richard por Gerencia) — todos los
 * países con ciudades en dólares. Toda ciudad NUEVA nace con los tres regalos de bienvenida de 5 US$
 * encendidos (cliente, conductor y negocio), con el presupuesto y el tope del día de las ciudades que ya
 * los tienen. Una ciudad en otra moneda no nace con regalos: 500 centavos no son 5 dólares ahí, y su
 * monto lo decide el equipo en el panel.
 *
 * Solo escribe lo que falta (INSERT OR IGNORE): una ciudad que ya existía, o un regalo que el equipo ya
 * configuró o apagó a propósito, nunca se toca. Se llama SOLO cuando la ciudad acaba de crearse.
 *
 * C-REGALOS-TOPE-ZONA (9 dic 2026): desde la bola de nieve de Guayana, los tres regalos nacen
 * PREPARADOS PERO APAGADOS, y entre los tres caben en el tope de la zona (100 USD de presupuesto y
 * 25 USD al día). Los enciende solo el dueño, con su firma y su motivo (`topeRegalosZona.ts`).
 */
export const REGALOS_DE_FABRICA = {
  /** 5 US$ en centavos, 30 días de vigencia. */
  monto: 500,
  vigenciaDias: 30,
  cliente: { presupuesto: 4000, topeDiario: 1000 },
  conductor: { presupuesto: 4000, topeDiario: 1000 },
  negocio: { presupuesto: 2000, topeDiario: 500 },
} as const;

export async function encenderRegalosDeFabrica(
  env: Pick<Env, 'REGALOS_CIUDAD_NUEVA'> | undefined,
  db: D1Database,
  zonaId: string,
  autorId: string | null,
): Promise<boolean> {
  if (env?.REGALOS_CIUDAD_NUEVA === '0') return false;
  const z = await db
    .prepare('SELECT moneda FROM zonas WHERE id = ?')
    .bind(zonaId)
    .first<{ moneda: string | null }>();
  if (!z || (z.moneda ?? '').toUpperCase() !== MONEDA_SALDO_DIVOOX) return false;
  const r = REGALOS_DE_FABRICA;
  await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO saldo_reglas_regalo (id, tipo, zona_id, monto, moneda, vigencia_dias, encendida,
                                                    presupuesto, tope_diario, actualizado_por)
         VALUES (?1, 'bienvenida', ?2, ?3, '${MONEDA_SALDO_DIVOOX}', ?4, 0, ?5, ?6, ?7)`,
      )
      .bind(
        `bienvenida:${zonaId}`,
        zonaId,
        r.monto,
        r.vigenciaDias,
        r.cliente.presupuesto,
        r.cliente.topeDiario,
        autorId,
      ),
    db
      .prepare(
        `INSERT OR IGNORE INTO regalo_conductor_nuevo (zona_id, monto, presupuesto, activo, actualizado_por,
                                                       tope_diario, vigencia_dias)
         VALUES (?, ?, ?, 0, ?, ?, ?)`,
      )
      .bind(
        zonaId,
        r.monto,
        r.conductor.presupuesto,
        autorId,
        r.conductor.topeDiario,
        r.vigenciaDias,
      ),
    db
      .prepare(
        `INSERT OR IGNORE INTO regalo_comercio_nuevo (zona_id, monto, presupuesto, activo, actualizado_por,
                                                      tope_diario, vigencia_dias)
         VALUES (?, ?, ?, 0, ?, ?, ?)`,
      )
      .bind(zonaId, r.monto, r.negocio.presupuesto, autorId, r.negocio.topeDiario, r.vigenciaDias),
  ]);
  return true;
}

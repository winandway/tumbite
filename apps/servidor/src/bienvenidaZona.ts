import { corteBono, motivoFinBono } from './finBono';

/**
 * C-BIENVENIDA-CIUDAD-REABIERTA (9 dic 2026, orden de Richard por Gerencia) — Venezuela primero, todos
 * los países por zona. El corte general del regalo de bienvenida de los clientes (8 dic) cerró las
 * ciudades que lo tenían; después, el equipo lo volvió a encender desde el panel en El Vigía, Valencia y
 * Maracay, cada una con su presupuesto. El corte seguía mandando y esas ciudades no le daban nada a
 * nadie. Desde aquí: una ciudad cuya regla de bienvenida está ENCENDIDA y se encendió (o se tocó) desde
 * el corte es su propio programa, y el corte general no la cierra. Las ciudades apagadas siguen
 * cerradas. Una sola pieza para los dos lados: la que entrega el regalo y la que se lo explica al
 * cliente (Camila), para que nunca digan cosas distintas.
 */
export type ReglaBienvenida = {
  id: string;
  monto: number;
  moneda: string;
  presupuesto: number;
  encendida: boolean;
  actualizadoEn: string;
};

export async function reglaBienvenida(
  db: D1Database,
  zonaId: string,
): Promise<ReglaBienvenida | null> {
  const r = await db
    .prepare(
      "SELECT id, monto, moneda, presupuesto, encendida, actualizado_en FROM saldo_reglas_regalo WHERE tipo = 'bienvenida' AND zona_id = ?",
    )
    .bind(zonaId)
    .first<{
      id: string;
      monto: number;
      moneda: string;
      presupuesto: number;
      encendida: number;
      actualizado_en: string;
    }>();
  return r
    ? {
        id: r.id,
        monto: Number(r.monto),
        moneda: r.moneda,
        presupuesto: Number(r.presupuesto),
        encendida: Number(r.encendida) === 1,
        actualizadoEn: String(r.actualizado_en ?? ''),
      }
    : null;
}

/** ¿La ciudad volvió a abrir su regalo después del corte general? (encendida y tocada desde el corte) */
export function reabiertaTrasCorte(regla: ReglaBienvenida | null, fin: string | null): boolean {
  return Boolean(regla?.encendida && fin && regla.actualizadoEn.slice(0, 19) >= fin);
}

/**
 * Por qué esta cuenta de cliente ya no recibe el regalo de bienvenida de su ciudad, o null si todavía
 * puede: el corte general (`bono_terminado` o `plazo_vencido`), salvo que su ciudad lo haya vuelto a
 * abrir después del corte. Sin ciudad manda el corte general.
 */
export async function corteBienvenidaCliente(
  db: D1Database,
  zonaId: string | null | undefined,
  creadoEn: string | null | undefined,
  ahora: Date = new Date(),
): Promise<'bono_terminado' | 'plazo_vencido' | null> {
  const corte = await corteBono(db, 'clientes');
  const motivo = motivoFinBono(creadoEn, corte, ahora);
  if (!motivo || !zonaId) return motivo;
  return reabiertaTrasCorte(await reglaBienvenida(db, zonaId), corte.fin) ? null : motivo;
}

/** Las ciudades con el regalo de bienvenida abierto hoy (para lo que Camila sabe de memoria). */
export async function ciudadesConBienvenidaAbierta(db: D1Database): Promise<string[]> {
  const corte = await corteBono(db, 'clientes');
  const { results } = await db
    .prepare(
      `SELECT COALESCE(z.nombre, r.zona_id) AS ciudad, r.actualizado_en
         FROM saldo_reglas_regalo r LEFT JOIN zonas z ON z.id = r.zona_id
        WHERE r.tipo = 'bienvenida' AND r.encendida = 1 ORDER BY ciudad LIMIT 50`,
    )
    .all<{ ciudad: string; actualizado_en: string }>();
  return results
    .filter((r) => !corte.fin || String(r.actualizado_en).slice(0, 19) >= corte.fin)
    .map((r) => r.ciudad);
}

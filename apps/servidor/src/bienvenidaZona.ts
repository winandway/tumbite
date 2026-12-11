import { corteBono, motivoFinBono } from './finBono';

/**
 * C-CAMILA-REGALO-CLIENTE (9 dic 2026): la regla de bienvenida de una ciudad y el corte general, leídos
 * igual por quien entrega el regalo y por quien se lo explica al cliente (Camila), para que nunca digan
 * cosas distintas. El corte general manda (C-FIN-BONO-12DIC, C-CUPO-EXACTO): con una fecha puesta,
 * ninguna cuenta nueva recibe la bienvenida aunque la regla de su ciudad esté encendida; esa fecha la
 * cambia solo el dueño por su ruta (C-CORTE-BONO-RUTA), y encender una regla lo firma el dueño
 * (C-REGALOS-TOPE-ZONA).
 */
export type ReglaBienvenida = {
  id: string;
  monto: number;
  moneda: string;
  presupuesto: number;
  encendida: boolean;
  actualizadoEn: string;
  actualizadoPor: string | null;
};

export async function reglaBienvenida(
  db: D1Database,
  zonaId: string,
): Promise<ReglaBienvenida | null> {
  const r = await db
    .prepare(
      "SELECT id, monto, moneda, presupuesto, encendida, actualizado_en, actualizado_por FROM saldo_reglas_regalo WHERE tipo = 'bienvenida' AND zona_id = ?",
    )
    .bind(zonaId)
    .first<{
      id: string;
      monto: number;
      moneda: string;
      presupuesto: number;
      encendida: number;
      actualizado_en: string;
      actualizado_por: string | null;
    }>();
  return r
    ? {
        id: r.id,
        monto: Number(r.monto),
        moneda: r.moneda,
        presupuesto: Number(r.presupuesto),
        encendida: Number(r.encendida) === 1,
        actualizadoEn: String(r.actualizado_en ?? ''),
        actualizadoPor: r.actualizado_por,
      }
    : null;
}

/** Por qué esta cuenta de cliente ya no recibe la bienvenida (el corte general), o null si puede. */
export async function corteBienvenidaCliente(
  db: D1Database,
  creadoEn: string | null | undefined,
  ahora: Date = new Date(),
): Promise<'bono_terminado' | 'plazo_vencido' | null> {
  return motivoFinBono(creadoEn, await corteBono(db, 'clientes'), ahora);
}

export type BienvenidaAbierta = {
  ciudad: string;
  monto: number;
  moneda: string;
  personas: number;
  vigenciaDias: number;
};

/**
 * C-REGALO-ANUNCIO-VIVO (10 dic 2026, Richard por Gerencia: 2 US$ en Valencia y Maracay, y nada en las
 * demás) — todos los países. Las ciudades donde una cuenta NUEVA de cliente recibe hoy la bienvenida:
 * regla encendida, con lugar en su cupo y sin corte general. Es la ÚNICA fuente de lo que anuncian la
 * web, las condiciones y Camila: ningún monto ni ciudad escritos a mano.
 */
export async function bienvenidasAbiertas(
  db: D1Database,
  ahora: Date = new Date(),
): Promise<BienvenidaAbierta[]> {
  if (motivoFinBono(ahora.toISOString(), await corteBono(db, 'clientes'), ahora)) return [];
  const { results } = await db
    .prepare(
      `SELECT COALESCE(z.nombre, r.zona_id) AS ciudad, r.monto, r.moneda, r.presupuesto, r.vigencia_dias,
              (SELECT COALESCE(SUM(l.monto_inicial), 0) FROM saldo_cliente_lotes l
                WHERE l.regla_id = r.id
                  AND l.cliente_id NOT IN (SELECT id FROM usuarios WHERE es_prueba = 1)) AS dado
         FROM saldo_reglas_regalo r LEFT JOIN zonas z ON z.id = r.zona_id
        WHERE r.tipo = 'bienvenida' AND r.encendida = 1 ORDER BY ciudad LIMIT 50`,
    )
    .all<{
      ciudad: string;
      monto: number;
      moneda: string;
      presupuesto: number;
      vigencia_dias: number;
      dado: number;
    }>();
  return results
    .filter((r) => Number(r.monto) > 0 && Number(r.dado) + Number(r.monto) <= Number(r.presupuesto))
    .map((r) => ({
      ciudad: r.ciudad,
      monto: Number(r.monto),
      moneda: r.moneda,
      personas: Math.floor(Number(r.presupuesto) / Number(r.monto)),
      vigenciaDias: Number(r.vigencia_dias),
    }));
}

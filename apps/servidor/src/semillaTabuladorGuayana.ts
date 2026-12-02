import { proponer } from './tabuladorZona';
import { SALIDA_GUAYANA, SECTORES_GUAYANA } from './tabuladorGuayana';

/**
 * C-TABULADOR-SERVIDOR (2 dic 2026, Richard: «el deber de ustedes es tomar esos precios y agregárselos al
 * sistema») — Venezuela, zona VE-BOL-GUAYANA. UNA sola vez, los sectores de Ciudad Guayana de la página de
 * referencia (la propuesta de Divoox del 27 nov, NO la del Gerente) entran al tabulador del servidor en
 * «revisar» (Gerencia, 2 dic 2026: «si no son los del Gerente, déjalos en revisar hasta que él guarde los
 * suyos»): con su punto y su comparación con la tarifa, pero sin cobrarse fijo. Se aplican cuando el
 * Gerente guarda su precio (por la regla) o con un toque del superadmin.
 * Todo queda a nombre de la cuenta de sistema del tabulador (inactiva: nunca entra) y en la auditoría.
 *
 * - Si la zona no existe, no hace nada y no pone la marca: se intenta en la siguiente publicación.
 * - La marca (`config`) se toma ANTES de escribir con `INSERT OR IGNORE`: dos servidores a la vez, solo
 *   uno corre. Si falla a mitad, la marca queda en «error» y no se repite sola (se mira en el panel).
 */
export const ZONA_GUAYANA = 'VE-BOL-GUAYANA';
export const MARCA_SEMILLA_GUAYANA = 'semilla:tabulador-guayana:v1';
export const ROBOT_TABULADOR = 'robot-tabulador';

export async function asegurarCuentaTabulador(db: D1Database): Promise<void> {
  await db
    .prepare(
      `INSERT OR IGNORE INTO usuarios (id, correo, nombre, rol, clave_hash, activo, es_prueba)
       VALUES (?, 'robot.tabulador@divoox.invalid', 'Divoox (tabulador)', 'admin', '-', 0, 0)`,
    )
    .bind(ROBOT_TABULADOR)
    .run();
}

export type ResultadoSemillaGuayana = { aplicadas: number; pendientes: number; revisar: number };

export async function sembrarTabuladorGuayana(
  db: D1Database,
): Promise<ResultadoSemillaGuayana | null> {
  const zona = await db.prepare('SELECT id FROM zonas WHERE id = ?').bind(ZONA_GUAYANA).first();
  if (!zona) return null;
  const marca = await db
    .prepare("INSERT OR IGNORE INTO config (clave, valor) VALUES (?, 'corriendo')")
    .bind(MARCA_SEMILLA_GUAYANA)
    .run();
  if (!Number(marca.meta?.changes ?? 0)) return null;
  const r: ResultadoSemillaGuayana = { aplicadas: 0, pendientes: 0, revisar: 0 };
  try {
    await asegurarCuentaTabulador(db);
    await db
      .prepare(
        `INSERT OR IGNORE INTO tabulador_salidas (zona_id, nombre, lat, lng, radio_km) VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(
        ZONA_GUAYANA,
        SALIDA_GUAYANA.nombre,
        SALIDA_GUAYANA.lat,
        SALIDA_GUAYANA.lng,
        SALIDA_GUAYANA.radioKm,
      )
      .run();
    for (const s of SECTORES_GUAYANA)
      for (const servicio of ['moto', 'carro'] as const) {
        const precio = servicio === 'moto' ? s.moto : s.carro;
        if (!precio) continue;
        const p = await proponer(
          db,
          ROBOT_TABULADOR,
          {
            zona: ZONA_GUAYANA,
            servicio,
            lugar: s.lugar,
            grupo: s.grupo,
            precio,
            lat: s.lat,
            lng: s.lng,
            nota: 'Propuesta de Divoox del 27 nov: espera los precios del Gerente de Zona.',
          },
          { revisar: true },
        );
        if (p.estado === 'aplicada') r.aplicadas++;
        else if (p.estado === 'pendiente') r.pendientes++;
        else r.revisar++;
      }
    await db
      .prepare('UPDATE config SET valor = ? WHERE clave = ?')
      .bind(JSON.stringify({ hecha: true, ...r }), MARCA_SEMILLA_GUAYANA)
      .run();
    return r;
  } catch (e) {
    await db
      .prepare('UPDATE config SET valor = ? WHERE clave = ?')
      .bind(JSON.stringify({ error: String(e).slice(0, 300), ...r }), MARCA_SEMILLA_GUAYANA)
      .run();
    throw e;
  }
}

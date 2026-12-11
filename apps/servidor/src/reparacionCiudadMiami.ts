import { alSaberseLaCiudad } from './ciudadConductor';
import { zonaRealSql } from './cuentaPais';
import type { Env } from './env';
import { ZONA_POR_DEFECTO_TABLA, puntoEnMiamiSql } from './zonaPorDefecto';

/**
 * C-NUNCA-MIAMI-POR-DEFECTO (11 dic 2026, Richard; todos los países). Los conductores que ya quedaron
 * mal (7 de Valencia y Maracay en producción): la cuenta dice una ciudad y la ficha sigue en Miami por
 * defecto, o el ID es de otro país. Corre UNA vez por base (marca en `config`), por el reloj: cada
 * minuto revisa los siguientes LOTE_MIAMI conductores (en una hora van 2.400) y a los mal les pone la ciudad de su cuenta y, por el camino de siempre (`alSaberseLaCiudad`), corrige el
 * ID guardando el anterior. No toca dinero. Cada cuenta cambiada deja su fila en `auditoria_admin`.
 */
export const CLAVE_REPARACION_MIAMI = 'reparacion:ciudad-miami:v1';
export const LOTE_MIAMI = 40;
/** Filas que escribe, como mucho, una vuelta: unas 10 por cuenta (ficha, ID, plazo, equipo, auditoría). */
export const PRESUPUESTO_REPARACION_MIAMI = LOTE_MIAMI * 12 + 2;

export type ResultadoReparacionMiami = {
  reparados: number;
  fallaron: number;
  terminada: boolean;
};

type Fila = {
  id: string;
  zona: string;
  zona_fila: string;
  zona_base: string | null;
  codigo: string | null;
};

const EN_MIAMI_SIN_SERLO = `(r.zona_id = '${ZONA_POR_DEFECTO_TABLA}' AND r.ciudad_elegida_en IS NULL
  AND u.zona_id <> '${ZONA_POR_DEFECTO_TABLA}'
  AND (z.pais <> 'US' OR NOT ${puntoEnMiamiSql('r')}))`;

/** El ID dice un país y su ciudad real es de otro. */
const ID_DE_OTRO_PAIS = `(r.codigo IS NOT NULL AND substr(r.codigo, 1, 2) <>
  (SELECT zr.pais FROM zonas zr WHERE zr.id = ${zonaRealSql('r', 'u')}))`;

export async function repararCiudadMiami(
  env: Env,
  db: D1Database,
): Promise<ResultadoReparacionMiami | null> {
  const marca = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_REPARACION_MIAMI)
    .first<{ valor: string }>();
  let desde = '';
  if (marca) {
    const v = JSON.parse(marca.valor) as { terminada?: boolean; desde?: string };
    if (v.terminada) return null;
    desde = v.desde ?? '';
  }
  // Por la llave, un tramo de fichas por vuelta: nunca se recorre toda la tabla de una vez.
  const { results: tramo } = await db
    .prepare(
      'SELECT usuario_id AS id FROM repartidores WHERE usuario_id > ? ORDER BY usuario_id LIMIT ?',
    )
    .bind(desde, LOTE_MIAMI)
    .all<{ id: string }>();
  const hasta = tramo.at(-1)?.id ?? desde;
  const { results: lote } = tramo.length
    ? await db
        .prepare(
          `SELECT u.id, u.zona_id AS zona, r.zona_id AS zona_fila, r.zona_base_id AS zona_base, r.codigo
             FROM repartidores r CROSS JOIN usuarios u ON u.id = r.usuario_id
             CROSS JOIN zonas z ON z.id = u.zona_id
            WHERE r.usuario_id IN (${tramo.map(() => '?').join(',')}) AND u.rol = 'repartidor'
              AND (${EN_MIAMI_SIN_SERLO} OR ${ID_DE_OTRO_PAIS})`,
        )
        .bind(...tramo.map((t) => t.id))
        .all<Fila>()
    : { results: [] as Fila[] };
  const r: ResultadoReparacionMiami = {
    reparados: 0,
    fallaron: 0,
    terminada: tramo.length < LOTE_MIAMI,
  };
  for (const f of lote) {
    try {
      await db
        .prepare(
          // Solo la ficha que sigue en el valor por defecto: la que ya está en otra ciudad no se mueve.
          `UPDATE repartidores SET
             zona_id = CASE WHEN zona_id = ?1 AND ciudad_elegida_en IS NULL THEN ?2 ELSE zona_id END,
             area_id = CASE WHEN zona_id = ?1 AND ciudad_elegida_en IS NULL THEN NULL ELSE area_id END,
             zona_base_id = CASE WHEN zona_base_id = ?1 AND ciudad_elegida_en IS NULL THEN ?2 ELSE zona_base_id END
           WHERE usuario_id = ?3`,
        )
        .bind(ZONA_POR_DEFECTO_TABLA, f.zona, f.id)
        .run();
      await alSaberseLaCiudad(env, db, f.id);
      const despues = await db
        .prepare('SELECT zona_id, codigo FROM repartidores WHERE usuario_id = ?')
        .bind(f.id)
        .first<{ zona_id: string; codigo: string | null }>();
      await db
        .prepare(
          'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
        )
        // La auditoría exige una cuenta como actor: la misma cuenta, con la acción del sistema.
        .bind(
          f.id,
          'conductor.ciudad_reparada',
          `conductor:${f.id}`,
          JSON.stringify({ zonaId: f.zona_fila, base: f.zona_base, codigo: f.codigo }),
          JSON.stringify({ zonaId: despues?.zona_id ?? null, codigo: despues?.codigo ?? null }),
        )
        .run();
      r.reparados++;
    } catch (e) {
      r.fallaron++;
      console.error('reparación de Miami: no se pudo', f.id, e);
    }
  }
  await db
    .prepare('INSERT OR REPLACE INTO config (clave, valor) VALUES (?, ?)')
    .bind(
      CLAVE_REPARACION_MIAMI,
      JSON.stringify({ ...r, desde: hasta, en: new Date().toISOString() }),
    )
    .run();
  // Si alguna falló, que la corrida del reloj se ponga en rojo (las demás ya quedaron).
  if (r.fallaron) throw new Error(`reparación de Miami: ${r.fallaron} sin reparar`);
  return r;
}

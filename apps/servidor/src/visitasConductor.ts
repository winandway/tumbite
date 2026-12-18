import {
  type Celda,
  baseCentral,
  baseDeCelda,
  celdaDeZonaConCatalogo,
  celdasEncendidas,
  tieneCelda,
} from './celdas';
import type { Env } from './env';

/**
 * C-DESPACHO-VISITANTE (18 dic 2026, orden de Gerencia) — Venezuela y todos · servidor.
 *
 * Un conductor que vive en un estado (por ejemplo Aragua, en la central) y se conecta en Valencia
 * (Carabobo, en su propia base) entra al despacho de Valencia y recibe sus ofertas SIN mudarse: su
 * cuenta, su saldo y su vehículo siguen en la base donde viven. La mudanza va después, al aceptar (la
 * hace la entrada, `celdas.ts`).
 *
 * La pieza es la tabla `visitas_conductor` de la CENTRAL: una fila por conductor con la base donde vive
 * (`celda_casa`, 'CENTRAL' = la central) y la base y la zona donde está (`celda_lugar`, `zona_id`).
 * - Al conectarse o al cambiar de lugar se anota (una escritura); al desconectarse o volver a su estado
 *   se borra. Una ubicación igual no escribe nada.
 * - El despacho del lugar la lee para sumar a los visitantes de su zona (`operaciones.ts`) y la lista de
 *   ofertas del conductor la lee para mostrarle también las de allí (`rutas/viajes.ts`).
 * - Con todas las celdas apagadas, nada de esto lee ni escribe.
 */

/** Cómo se guarda la central en `visitas_conductor` (una celda es su código; la central, esto). */
export const EN_LA_CENTRAL = 'CENTRAL';

const aTexto = (c: Celda | null) => c ?? EN_LA_CENTRAL;

/** La celda guardada → `Celda`, `null` (la central) o `undefined` (una celda que ya no existe). */
function deTexto(env: Pick<Env, 'CELDAS_ENCENDIDAS'>, t: string): Celda | null | undefined {
  if (t === EN_LA_CENTRAL) return null;
  return tieneCelda(t) && celdasEncendidas(env).has(t) ? t : undefined;
}

/** La celda que atiende esta petición (la base donde vive la cuenta), o `null` = la central. */
export function celdaQueAtiende(env: Pick<Env, 'CELDA' | 'CELDAS_ENCENDIDAS'>): Celda | null {
  const c = env.CELDA ?? '';
  return tieneCelda(c) && celdasEncendidas(env).has(c) ? c : null;
}

/** La base de una celda (o la central con `null`) desde cualquier petición. */
export function baseDeLaCelda(env: Env, celda: Celda | null): D1Database | undefined {
  return celda ? baseDeCelda(env, celda) : baseCentral(env);
}

/**
 * Lo último que esta instancia escribió de cada conductor (clave de su visita, o '' = sin visita). Solo
 * para no reescribir con cada ubicación igual; vence sola para no fiarse de lo que otra instancia cambió.
 */
const ANOTADAS = new Map<string, { clave: string; hasta: number }>();
const MS_ANOTADA = 600_000;
export function olvidarVisitasAnotadas() {
  ANOTADAS.clear();
}

/**
 * Anota (o borra) la visita del conductor según la zona donde está. `nueva` = una conexión nueva (o
 * desconectarse): escribe siempre, sin fiarse de la memoria. Nunca frena la petición: si falla, lo dice
 * en el registro y el conductor sigue en su despacho de siempre.
 */
export async function anotarVisita(
  env: Env,
  usuarioId: string,
  p: { conectado: boolean; zonaId: string | null; nueva: boolean },
): Promise<void> {
  if (!celdasEncendidas(env).size) return;
  const central = baseCentral(env);
  if (!central) return;
  try {
    const casa = celdaQueAtiende(env);
    let clave = '';
    let lugar: Celda | null = null;
    if (p.conectado && p.zonaId) {
      const deLaZona = await celdaDeZonaConCatalogo({ DB: central }, p.zonaId);
      lugar = deLaZona && celdasEncendidas(env).has(deLaZona) ? deLaZona : null;
      if (lugar !== casa) clave = `${aTexto(casa)}|${aTexto(lugar)}|${p.zonaId}`;
    } else if (p.conectado && !p.nueva) {
      // Sin zona (fuera de cobertura): la visita que tenía se queda como estaba.
      return;
    }
    const ahora = Date.now();
    const antes = ANOTADAS.get(usuarioId);
    if (!p.nueva && antes && antes.hasta > ahora && antes.clave === clave) return;
    if (clave)
      await central
        .prepare(
          `INSERT INTO visitas_conductor (usuario_id, celda_casa, celda_lugar, zona_id) VALUES (?1, ?2, ?3, ?4)
           ON CONFLICT(usuario_id) DO UPDATE SET celda_casa = excluded.celda_casa,
             desde = CASE WHEN visitas_conductor.celda_lugar = excluded.celda_lugar
                          THEN visitas_conductor.desde ELSE datetime('now') END,
             celda_lugar = excluded.celda_lugar, zona_id = excluded.zona_id,
             actualizado_en = datetime('now')`,
        )
        .bind(usuarioId, aTexto(casa), aTexto(lugar), p.zonaId)
        .run();
    else
      await central
        .prepare('DELETE FROM visitas_conductor WHERE usuario_id = ?')
        .bind(usuarioId)
        .run();
    if (ANOTADAS.size > 50_000) ANOTADAS.clear();
    ANOTADAS.set(usuarioId, { clave, hasta: ahora + MS_ANOTADA });
  } catch (e) {
    console.error('visitas: no se pudo anotar la visita del conductor', usuarioId, e);
  }
}

/**
 * La celda donde está de visita el conductor: una celda, `null` (está de visita en la central) o
 * `undefined` (no está de visita en ninguna). La usa la entrada al aceptar una oferta de otro estado.
 * Con las celdas apagadas no lee nada.
 */
export async function celdaDeLaVisita(
  env: Env,
  usuarioId: string,
): Promise<Celda | null | undefined> {
  const v = await visitaDe(env, usuarioId);
  return v ? v.lugar : undefined;
}

export type Visita = { casa: Celda | null; lugar: Celda | null; zonaId: string };

/** La visita entera del conductor (dónde vive y dónde está), o `null` si no tiene. */
export async function visitaDe(env: Env, usuarioId: string): Promise<Visita | null> {
  if (!celdasEncendidas(env).size) return null;
  const central = baseCentral(env);
  if (!central) return null;
  const f = await central
    .prepare('SELECT celda_casa, celda_lugar, zona_id FROM visitas_conductor WHERE usuario_id = ?')
    .bind(usuarioId)
    .first<{ celda_casa: string; celda_lugar: string; zona_id: string }>();
  if (!f) return null;
  const casa = deTexto(env, f.celda_casa);
  const lugar = deTexto(env, f.celda_lugar);
  if (casa === undefined || lugar === undefined || casa === lugar) return null;
  return { casa, lugar, zonaId: f.zona_id };
}

/**
 * Los conductores de visita en una zona de esta base, agrupados por la base donde viven. Lo usa el
 * despacho. Con las celdas apagadas (o env sin bases) no lee nada.
 */
export async function visitantesDeLaZona(
  env: Env,
  zonaId: string,
): Promise<{ casa: Celda | null; db: D1Database; ids: string[] }[]> {
  if (!celdasEncendidas(env).size) return [];
  const central = baseCentral(env);
  if (!central) return [];
  const aqui = celdaQueAtiende(env);
  const { results } = await central
    .prepare(
      'SELECT usuario_id, celda_casa FROM visitas_conductor WHERE celda_lugar = ? AND zona_id = ?',
    )
    .bind(aTexto(aqui), zonaId)
    .all<{ usuario_id: string; celda_casa: string }>();
  const grupos = new Map<string, { casa: Celda | null; db: D1Database; ids: string[] }>();
  for (const r of results) {
    const casa = deTexto(env, r.celda_casa);
    // Una visita vieja (ya vive aquí, o su celda se apagó) no suma a nadie.
    if (casa === undefined || casa === aqui) continue;
    const db = baseDeLaCelda(env, casa);
    if (!db) continue;
    const g = grupos.get(aTexto(casa)) ?? { casa, db, ids: [] };
    g.ids.push(r.usuario_id);
    grupos.set(aTexto(casa), g);
  }
  return [...grupos.values()];
}

/**
 * Para crear la oferta en la base del viaje, la fila de `ofertas_operacion` nombra al conductor y a su
 * vehículo (llaves foráneas). Se copian de su base como REFLEJO: la cuenta sin clave con la que entrar
 * ('!reflejo') y anotadas en `filas_reflejo`, como hace la mudanza. Nunca se copia dinero. Si la cuenta
 * se muda después, la mudanza pisa el reflejo con la fila de verdad. Sin disparadores de esas dos tablas
 * mientras se copia (el rastro del vehículo no es de esta base), en un solo lote.
 */
export async function reflejarConductor(
  destino: D1Database,
  casa: D1Database,
  conductorId: string,
  vehiculoId: string,
): Promise<void> {
  const ya = await destino
    .prepare(
      `SELECT (SELECT COUNT(*) FROM usuarios WHERE id = ?1) AS u,
              (SELECT COUNT(*) FROM vehiculos WHERE id = ?2) AS v`,
    )
    .bind(conductorId, vehiculoId)
    .first<{ u: number; v: number }>();
  if (Number(ya?.u) && Number(ya?.v)) return;
  const [usuario, vehiculo] = await Promise.all([
    casa
      .prepare("SELECT * FROM usuarios WHERE id = ? AND clave_hash <> '!reflejo'")
      .bind(conductorId)
      .first<Record<string, unknown>>(),
    casa
      .prepare('SELECT * FROM vehiculos WHERE id = ? AND conductor_id = ?')
      .bind(vehiculoId, conductorId)
      .first<Record<string, unknown>>(),
  ]);
  if (!usuario || !vehiculo)
    throw new Error('visitas: el conductor o su vehículo no están en su base');
  const insertar = (
    tabla: string,
    fila: Record<string, unknown>,
    cambiar: ReadonlyMap<string, string>,
  ) => {
    const cols = Object.keys(fila).filter((c) => /^[a-z_0-9]+$/.test(c));
    const valores = cols.map((c) => cambiar.get(c) ?? `json_extract(?1, '$.${c}')`);
    return destino
      .prepare(
        `INSERT INTO ${tabla} (${cols.join(', ')}) SELECT ${valores.join(', ')} WHERE true ON CONFLICT DO NOTHING`,
      )
      .bind(JSON.stringify(fila));
  };
  const { results: disp } = await destino
    .prepare(
      "SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name IN ('usuarios', 'vehiculos') AND sql IS NOT NULL",
    )
    .all<{ name: string; sql: string }>();
  await destino.batch([
    destino.prepare('PRAGMA defer_foreign_keys = on'),
    ...disp.map((d) => destino.prepare(`DROP TRIGGER IF EXISTS "${d.name.replace(/"/g, '""')}"`)),
    insertar('usuarios', usuario, new Map([['clave_hash', `'!reflejo'`]])),
    // Quien aprobó el vehículo es del equipo y puede no existir en esta base: el reflejo no lo nombra.
    insertar(
      'vehiculos',
      vehiculo,
      new Map([
        ['aprobado_por', `(SELECT id FROM usuarios WHERE id = json_extract(?1, '$.aprobado_por'))`],
      ]),
    ),
    destino
      .prepare(
        "INSERT OR IGNORE INTO filas_reflejo (tabla, llave) VALUES ('usuarios', ?1), ('vehiculos', ?2)",
      )
      .bind(conductorId, vehiculoId),
    ...disp.map((d) => destino.prepare(d.sql)),
  ]);
}

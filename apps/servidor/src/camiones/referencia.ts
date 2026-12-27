import { type ConfigCamiones, PAISES_CAMIONES } from '@tumbite/compartido';
import type { Env } from '../env';
import { comisionConductor } from '../finanzas/conductor';
import {
  claveContadorRutas,
  consultarGoogle,
  llaveRutas,
  rutaCreible,
  topeRutasDia,
} from '../rutaPorCalles';
import { puntoDe } from './anillos';
import type { Zona } from './comun';
import { type FilaCarga, SERVICIO_FINANCIERO } from './trato';

/**
 * C-CAMIONES-REFERENCIA (26 dic 2026, orden de Richard por Gerencia) — Venezuela. Los kilómetros por
 * carretera de una carga, para decir entre cuánto y cuánto suele costar su ruta. Es una guía: nunca
 * bloquea un precio ni frena la publicación. Sin ruta de verdad no se dice nada.
 *
 * Una sola consulta por carga: los metros quedan dentro de ELLA (como en la cotización de un viaje),
 * nunca en una tabla de caché. Gasta del cupo diario que comparte con los viajes, y por eso lleva
 * además dos topes suyos, mucho más chicos: Camiones no puede dejar sin rutas a los viajes.
 */
export const TOPE_RUTAS_CAMIONES_DIA = 60;
export const TOPE_RUTAS_CAMIONES_CLIENTE_DIA = 8;

const hoyUtc = () => new Date().toISOString().slice(0, 10);
export const claveRutasCamiones = (clienteId = '') =>
  `rutas-camiones:${clienteId ? `${clienteId}:` : ''}${hoyUtc()}`;

/** Aparta una consulta de un contador del día, en una sola sentencia. `false` = ya no quedan. */
async function apartar(db: D1Database, clave: string, tope: number): Promise<boolean> {
  if (tope <= 0) return false;
  const r = await db
    .prepare(
      `INSERT INTO contadores (clave, n) VALUES (?1, 1)
       ON CONFLICT(clave) DO UPDATE SET n = n + 1 WHERE n < ?2`,
    )
    .bind(clave, tope)
    .run();
  return Number(r.meta?.changes ?? 0) > 0;
}

/** Solo donde los montos por kilómetro (que son en dólares) sirven. */
const aplica = (zona: Pick<Zona, 'pais' | 'moneda'>, cfg: ConfigCamiones) =>
  cfg.precioReferencia && PAISES_CAMIONES.includes(zona.pais) && zona.moneda === 'USD';

/** Mide la ruta de una carga que todavía no la tiene. Nunca lanza: la carga ya está publicada. */
export async function medirRuta(
  env: Env,
  db: D1Database,
  cfg: ConfigCamiones,
  zona: Zona,
  cargaId: string,
): Promise<void> {
  const llave = llaveRutas(env);
  if (!llave || !aplica(zona, cfg)) return;
  try {
    const g = await db
      .prepare('SELECT * FROM camiones_cargas WHERE id = ?')
      .bind(cargaId)
      .first<FilaCarga>();
    const desde = puntoDe(g?.recoger_lat, g?.recoger_lng);
    const hasta = puntoDe(g?.entregar_lat, g?.entregar_lng);
    if (!g || g.ruta_m !== null || !desde || !hasta) return;
    for (const [clave, tope] of [
      [claveRutasCamiones(g.cliente_id), TOPE_RUTAS_CAMIONES_CLIENTE_DIA],
      [claveRutasCamiones(), TOPE_RUTAS_CAMIONES_DIA],
      [claveContadorRutas(), topeRutasDia(env)],
    ] as const)
      if (!(await apartar(db, clave, tope))) return;
    const r = await consultarGoogle(llave, desde, hasta);
    if (!r.ok || !rutaCreible(desde, hasta, r.distanciaM, r.duracionS)) {
      console.warn('camiones: sin ruta para el precio de referencia', r.ok ? 'absurda' : r.motivo);
      return;
    }
    // Si mientras tanto cambió de lugar, esos metros ya no son los suyos.
    await db
      .prepare(
        `UPDATE camiones_cargas SET ruta_m = ? WHERE id = ? AND recoger_lat = ? AND recoger_lng = ?
            AND entregar_lat = ? AND entregar_lng = ?`,
      )
      .bind(r.distanciaM, g.id, desde.lat, desde.lng, hasta.lat, hasta.lng)
      .run();
  } catch (e) {
    console.error('camiones: medir la ruta', String(e));
  }
}

const MUESTRA = 10_000;

/**
 * La comisión de la ciudad, en centésimas de punto, para sumarla al rango. `null` = no hay rango: está
 * apagado, no aplica ahí, o la ciudad no tiene comisión (sin ella no se inventa un cero).
 */
export async function comisionDeReferencia(
  db: D1Database,
  cfg: ConfigCamiones,
  zona: Pick<Zona, 'id' | 'pais' | 'moneda'>,
): Promise<number | null> {
  if (!aplica(zona as Zona, cfg)) return null;
  const c = await comisionConductor(db, {
    servicio: SERVICIO_FINANCIERO,
    pais: zona.pais,
    ciudad: zona.id,
    moneda: zona.moneda,
    valor: MUESTRA,
  });
  return c ? Math.max(0, c.monto) : null;
}

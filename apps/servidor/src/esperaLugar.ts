/**
 * C-ESPERA-LUGAR-REAL (2 dic 2026, Richard por Gerencia) — Venezuela y Estados Unidos (los países con
 * catálogo). La ciudad de quien se anota en la lista de espera sale de su UBICACIÓN: ciudad, municipio
 * y estado reales del catálogo, calculados aquí en el servidor (no se confía en el nombre que mande la
 * app). Sin ubicación vale el lugar elegido en el catálogo; lo escrito a mano, solo si no hay ninguno.
 *
 * También completa a los que ya estaban anotados: con sus coordenadas, o con el lugar de su cuenta
 * (mismo correo o mismo celular).
 */
import {
  type LugarCuenta,
  crearCatalogoLugares,
  lugarDeCoordenadas,
  lugarEnSuEstado,
  soloLugar,
} from '@tumbite/compartido';
import type { Env } from './env';
import { TELEFONO_DIEZ } from './esquema';

export type OrigenLugarEspera = 'ubicacion' | 'elegido' | 'cuenta' | 'escrito';

/**
 * El catálogo de lugares leído de los archivos del sitio (los mismos que usan las apps). Uno nuevo por
 * petición: su caché guarda promesas, y una promesa nunca se comparte entre peticiones.
 */
export function catalogoDelSitio(env: Env) {
  const assets = env.ASSETS;
  if (!assets) return null;
  return crearCatalogoLugares({
    base: 'https://assets.local',
    fetch: (u) => assets.fetch(u),
  });
}

/** El lugar real de unas coordenadas, o null (sin catálogo, fuera de VE y EE. UU., o lejos de todo). */
export async function lugarDePunto(
  env: Env,
  lat: number | null | undefined,
  lng: number | null | undefined,
  pais?: string | null,
): Promise<LugarCuenta | null> {
  if (lat == null || lng == null) return null;
  const catalogo = catalogoDelSitio(env);
  if (!catalogo) return null;
  const l = await lugarDeCoordenadas(catalogo, lat, lng, pais || null).catch((e: unknown) => {
    console.error('espera: no se pudo leer el catálogo de lugares', e);
    return null;
  });
  return l ? soloLugar(l) : null;
}

/** El lugar de quien se anota: su ubicación, el lugar que eligió o nada (queda lo escrito). */
export async function lugarAlAnotarse(
  env: Env,
  d: { lat: number | null; lng: number | null; lugar: LugarCuenta | null; pais: string },
): Promise<{ lugar: LugarCuenta | null; origen: OrigenLugarEspera }> {
  const porUbicacion = await lugarDePunto(env, d.lat, d.lng, d.pais);
  if (porUbicacion) return { lugar: porUbicacion, origen: 'ubicacion' };
  if (d.lugar && lugarEnSuEstado(d.lugar)) return { lugar: d.lugar, origen: 'elegido' };
  return { lugar: null, origen: 'escrito' };
}

/** Las sentencias que guardan el lugar en una fila de la lista de espera. */
export function guardarLugarEspera(
  db: D1Database,
  id: string,
  lugar: LugarCuenta,
  origen: OrigenLugarEspera,
) {
  return db
    .prepare(
      `UPDATE lista_espera SET lugar_pais = ?, lugar_estado = ?, lugar_municipio = ?, lugar_ciudad = ?,
         lugar_id = ?, lugar_lat = ?, lugar_lng = ?, lugar_origen = ?,
         pais = CASE WHEN pais = '' THEN ? ELSE pais END WHERE id = ?`,
    )
    .bind(
      lugar.pais,
      lugar.estado,
      lugar.municipio ?? null,
      lugar.ciudad,
      lugar.lugarId,
      lugar.lat,
      lugar.lng,
      origen,
      lugar.pais,
      id,
    );
}

export type ResultadoCompletar = {
  revisados: number;
  porUbicacion: number;
  porCuenta: number;
  sinDato: number;
};

/**
 * Completa la ciudad real de los anotados que todavía no la tienen: con sus coordenadas, o con el
 * lugar de su cuenta del mismo correo o del mismo celular. Solo la llama el equipo con su botón (nunca
 * al mirar). Idempotente: quien ya tiene lugar no se toca.
 */
export async function completarListaEspera(env: Env, db: D1Database): Promise<ResultadoCompletar> {
  const { results } = await db
    .prepare(
      `SELECT id, correo, telefono, pais, lat, lng FROM lista_espera
        WHERE lugar_id IS NULL ORDER BY creado_en LIMIT 300`,
    )
    .all<{
      id: string;
      correo: string;
      telefono: string;
      pais: string;
      lat: number | null;
      lng: number | null;
    }>();
  const r: ResultadoCompletar = {
    revisados: results.length,
    porUbicacion: 0,
    porCuenta: 0,
    sinDato: 0,
  };
  const lotes: D1PreparedStatement[] = [];
  for (const f of results) {
    const porPunto = await lugarDePunto(env, f.lat, f.lng, f.pais);
    if (porPunto) {
      lotes.push(guardarLugarEspera(db, f.id, porPunto, 'ubicacion'));
      r.porUbicacion++;
      continue;
    }
    const diez = f.telefono.replace(/\D/g, '').slice(-10);
    const cuenta = await db
      .prepare(
        `SELECT lugar_pais AS pais, lugar_estado AS estado, lugar_municipio AS municipio,
                lugar_ciudad AS ciudad, lugar_id AS lugarId, lugar_lat AS lat, lugar_lng AS lng
           FROM usuarios WHERE lugar_id IS NOT NULL
            AND (correo = ?1 COLLATE NOCASE OR (length(?2) >= 7 AND ${TELEFONO_DIEZ} = ?2))
          ORDER BY creado_en LIMIT 1`,
      )
      .bind(f.correo, diez)
      .first<LugarCuenta>();
    if (cuenta && lugarEnSuEstado(cuenta)) {
      lotes.push(guardarLugarEspera(db, f.id, cuenta, 'cuenta'));
      r.porCuenta++;
    } else r.sinDato++;
  }
  if (lotes.length) await db.batch(lotes);
  return r;
}

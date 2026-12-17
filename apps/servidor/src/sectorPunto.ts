import { distanciaKm } from '@tumbite/compartido';
import type { Env } from './env';

/**
 * C-SECTOR-EN-OFERTA (16 dic 2026, Richard por Gerencia: «poner el viaje de destino tal cual como usted
 * hizo la sugerencia») — todos los países; cargado con detalle para Ciudad Guayana.
 *
 * En San Félix hay barrios donde los conductores no entran de noche, y la oferta solo decía lo que
 * escribió el cliente («C. Guanipa, Ciudad Guayana 8050»). Ahora cada punto del viaje (recogida,
 * paradas y destino) lleva su ciudad y su sector, sacados del PUNTO EXACTO del mapa, nunca del texto:
 *
 * 1. El lugar propio de la ciudad más cercano, a 400 m o menos (lo carga el equipo: «El Tubo»).
 * 2. El sector del tabulador que contiene el punto (el de centro más cercano; los por revisar no).
 * 3. El barrio que da Google cerca del punto (Places «searchNearby», SIEMPRE por el servidor), guardado
 *    por celda de unos 110 m en `sectores_google` para no pagarlo dos veces, y con tope diario.
 * 4. Si no hay nada, solo la ciudad.
 *
 * La ciudad es la parte de la zona donde cae el punto (Puerto Ordaz o San Félix, divididos por el río
 * Caroní) o, sin partes cargadas, el nombre de la zona. Se calcula UNA vez al nacer el viaje (en segundo
 * plano) y se guarda en `viajes.sectores_json`; la oferta y el viaje activo solo lo leen.
 */

export type FuenteSector = 'lugar' | 'tabulador' | 'google' | 'ciudad';
export type SectorPunto = {
  ciudad: string | null;
  sector: string | null;
  fuente: FuenteSector;
  /** El punto con que se calculó (si el viaje cambia de punto, lo guardado ya no vale). */
  lat?: number;
  lng?: number;
  /** En las paradas, su número (1, 2…). */
  orden?: number;
};
export type SectoresViaje = {
  origen: SectorPunto;
  paradas: SectorPunto[];
  destino: SectorPunto;
};
type Punto = { lat: number; lng: number };

/** Un lugar propio cuenta como sector del punto si está a esta distancia o menos. */
export const RADIO_LUGAR_PROPIO_KM = 0.4;
/** Radio de la búsqueda de Google alrededor del punto (metros). */
export const RADIO_GOOGLE_M = 300;
/**
 * Tope de llamadas a Google por día (todas las ciudades). Places «Nearby Search Pro» trae 5.000 gratis
 * al mes; 150 al día son 4.500. Pasado el tope, el punto sale con su ciudad (nunca se gasta de más).
 */
export const TOPE_GOOGLE_SECTOR_DIA = 150;
/** Cuánto guarda cada servidor los sectores y lugares de una ciudad. */
export const CACHE_SECTORES_MS = 5 * 60_000;
const TIEMPO_GOOGLE_MS = 5_000;
/** Si el punto del viaje se movió más que esto, lo guardado ya no vale (se recalcula sin Google). */
export const MOVIDO_KM = 0.08;

// ───────────────────────── Partes de una zona (localidades) ─────────────────────────

/** Una parte con nombre de una zona: un polígono [lat, lng] (sin cerrar). */
export type Localidad = { nombre: string; poligono: readonly (readonly [number, number])[] };

/**
 * El río Caroní, de la represa de Caruachi a su desembocadura en el Orinoco, con puntos de Google
 * Places (16 dic 2026): Represa de Caruachi, Represa de Las Macagua, Salto La Llovizna, Puente Caroní
 * (Av. Guayana) y Puente Angosturita. Al oeste, Puerto Ordaz; al este, San Félix.
 */
const RIO_CARONI: readonly (readonly [number, number])[] = [
  [8.16, -62.7986],
  [8.30389, -62.66806],
  [8.31042, -62.67678],
  [8.32241, -62.69127],
  [8.33927, -62.71253],
  [8.362, -62.726],
];

/** Las partes de cada zona que tiene más de una ciudad dentro. Una sola pieza, en código. */
export const LOCALIDADES_POR_ZONA: ReadonlyMap<string, readonly Localidad[]> = new Map([
  [
    'VE-BOL-GUAYANA',
    [
      {
        nombre: 'San Félix',
        poligono: [[8.12, -62.7986], ...RIO_CARONI, [8.45, -62.726], [8.45, -62.5], [8.12, -62.5]],
      },
      {
        nombre: 'Puerto Ordaz',
        poligono: [
          [8.12, -62.7986],
          ...RIO_CARONI,
          [8.45, -62.726],
          [8.45, -62.95],
          [8.12, -62.95],
        ],
      },
    ],
  ],
]);

/** ¿El punto cae dentro del polígono? (rayo hacia el este; los bordes, del lado que toque). */
export function dentroDePoligono(p: Punto, poligono: Localidad['poligono']): boolean {
  let dentro = false;
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const [ai, oi] = poligono.at(i) ?? [0, 0];
    const [aj, oj] = poligono.at(j) ?? [0, 0];
    if (ai > p.lat !== aj > p.lat && p.lng < ((oj - oi) * (p.lat - ai)) / (aj - ai) + oi)
      dentro = !dentro;
  }
  return dentro;
}

/** «Novi (pruebas)» → «Novi». */
export const ciudadDeZona = (nombre: string | null | undefined): string | null =>
  nombre?.replace(/\s*\([^)]*\)\s*$/, '').trim() || null;

/**
 * La ciudad del punto: la parte de la zona donde cae; si la zona tiene partes y el punto no cae en
 * ninguna (Upata, desde Guayana), ninguna; si la zona no tiene partes, el nombre de la zona.
 */
export function ciudadDelPunto(
  zonaId: string,
  zonaNombre: string | null,
  p: Punto,
): { ciudad: string | null; conPartes: boolean } {
  const partes = LOCALIDADES_POR_ZONA.get(zonaId);
  if (!partes?.length) return { ciudad: ciudadDeZona(zonaNombre), conPartes: false };
  return {
    ciudad: partes.find((l) => dentroDePoligono(p, l.poligono))?.nombre ?? null,
    conPartes: true,
  };
}

// ───────────────────────── Sectores y lugares de la ciudad ─────────────────────────

export type SectorCiudad = { nombre: string; lat: number; lng: number; radioKm: number };
export type LugarSector = { nombre: string; lat: number; lng: number };
export type DatosSectores = {
  zonaNombre: string | null;
  sectores: SectorCiudad[];
  lugares: LugarSector[];
};

/** El sector del tabulador que contiene el punto (el de centro más cercano), o null. */
export function sectorDelTabulador(sectores: readonly SectorCiudad[], p: Punto): string | null {
  let mejor: { nombre: string; d: number } | null = null;
  for (const s of sectores) {
    const d = distanciaKm(p, s);
    if (d > s.radioKm) continue;
    if (!mejor || d < mejor.d) mejor = { nombre: s.nombre, d };
  }
  return mejor?.nombre ?? null;
}

/** El lugar propio más cercano a 400 m o menos, o null. */
export function lugarCercano(lugares: readonly LugarSector[], p: Punto): string | null {
  let mejor: { nombre: string; d: number } | null = null;
  for (const l of lugares) {
    const d = distanciaKm(p, l);
    if (d > RADIO_LUGAR_PROPIO_KM) continue;
    if (!mejor || d < mejor.d) mejor = { nombre: l.nombre, d };
  }
  return mejor?.nombre ?? null;
}

const igual = (a: string | null, b: string | null) =>
  Boolean(a && b && a.localeCompare(b, 'es', { sensitivity: 'base' }) === 0);

/** El sector y la ciudad de un punto SIN Google (lugar propio, tabulador o la ciudad sola). */
export function sectorLocal(zonaId: string, datos: DatosSectores, p: Punto): SectorPunto {
  const { ciudad } = ciudadDelPunto(zonaId, datos.zonaNombre, p);
  const lugar = lugarCercano(datos.lugares, p);
  if (lugar) return armar(ciudad, lugar, 'lugar');
  const sector = sectorDelTabulador(datos.sectores, p);
  if (sector) return armar(ciudad, sector, 'tabulador');
  return armar(ciudad ?? ciudadDeZona(datos.zonaNombre), null, 'ciudad');
}

function armar(ciudad: string | null, sector: string | null, fuente: FuenteSector): SectorPunto {
  // «Upata · Upata» no: si el sector es la ciudad, va solo una vez.
  if (igual(ciudad, sector)) return { ciudad, sector: null, fuente };
  return { ciudad, sector, fuente };
}

type FilaRuta = {
  hasta_nombre: string;
  hasta_lat: number;
  hasta_lng: number;
  hasta_radio_km: number;
  revisar: number | null;
};

/** Arma los sectores (sin repetir moto y carro, sin las vueltas escritas aparte ni los por revisar). */
export function armarSectores(rutas: readonly FilaRuta[]): SectorCiudad[] {
  const vistos = new Map<string, SectorCiudad>();
  for (const r of rutas) {
    if (r.revisar === 1 || r.hasta_nombre.includes(' · ')) continue;
    const clave = r.hasta_nombre.trim().toLowerCase();
    if (!clave || vistos.has(clave)) continue;
    vistos.set(clave, {
      nombre: r.hasta_nombre.trim(),
      lat: Number(r.hasta_lat),
      lng: Number(r.hasta_lng),
      radioKm: Number(r.hasta_radio_km),
    });
  }
  return [...vistos.values()];
}

const cache = new Map<string, { hasta: number; datos: DatosSectores }>();

/** Solo para pruebas. */
export function olvidarSectores(): void {
  cache.clear();
}

/** Los sectores y lugares de la ciudad: UNA lectura (lote) cada CACHE_SECTORES_MS por servidor. */
export async function sectoresDeLaCiudad(
  db: D1Database,
  zona: string,
  ahora = Date.now(),
): Promise<DatosSectores> {
  const g = cache.get(zona);
  if (g && g.hasta > ahora) return g.datos;
  const [z, r, l] = await db.batch([
    db.prepare('SELECT nombre FROM zonas WHERE id = ?').bind(zona),
    db
      .prepare(
        `SELECT hasta_nombre, hasta_lat, hasta_lng, hasta_radio_km, revisar FROM rutas_precio_zona
          WHERE zona_id = ? AND activa = 1 ORDER BY hasta_nombre LIMIT 600`,
      )
      .bind(zona),
    db
      .prepare(
        'SELECT nombre, lat, lng FROM lugares_propios WHERE zona_id = ? AND activo = 1 LIMIT 500',
      )
      .bind(zona),
  ]);
  const datos: DatosSectores = {
    zonaNombre: ((z?.results ?? [])[0] as { nombre?: string } | undefined)?.nombre ?? null,
    sectores: armarSectores((r?.results ?? []) as FilaRuta[]),
    lugares: ((l?.results ?? []) as LugarSector[]).map((x) => ({
      nombre: String(x.nombre),
      lat: Number(x.lat),
      lng: Number(x.lng),
    })),
  };
  cache.set(zona, { hasta: ahora + CACHE_SECTORES_MS, datos });
  return datos;
}

// ───────────────────────── Google (solo si no hay sector propio) ─────────────────────────

/** La celda de unos 110 m del punto (la llave del guardado de Google). */
export const celdaDe = (p: Punto) => `${p.lat.toFixed(3)},${p.lng.toFixed(3)}`;

const TIPOS_BARRIO = [
  'neighborhood',
  'sublocality_level_2',
  'sublocality_level_1',
  'sublocality',
] as const;

type ComponenteGoogle = { longText?: string; types?: string[] };

/**
 * El barrio que dicen los lugares de Google más cercanos al punto (el primero, por distancia, que trae
 * uno; el más fino: vecindario antes que sector) y su localidad.
 */
export function barrioDeLugares(lugares: readonly { addressComponents?: ComponenteGoogle[] }[]): {
  barrio: string | null;
  localidad: string | null;
} {
  let localidad: string | null = null;
  for (const l of lugares) {
    const comps = l.addressComponents ?? [];
    localidad ??= comps.find((c) => c.types?.includes('locality'))?.longText?.trim() || null;
    for (const tipo of TIPOS_BARRIO) {
      const c = comps.find((x) => x.types?.includes(tipo));
      const texto = c?.longText?.trim();
      if (texto) return { barrio: texto, localidad };
    }
  }
  return { barrio: null, localidad };
}

async function llamarGoogle(
  llave: string,
  p: Punto,
): Promise<{ barrio: string | null; localidad: string | null } | null> {
  const r = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
    method: 'POST',
    headers: {
      'X-Goog-Api-Key': llave,
      'X-Goog-FieldMask': 'places.addressComponents',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      maxResultCount: 5,
      rankPreference: 'DISTANCE',
      languageCode: 'es',
      locationRestriction: {
        circle: { center: { latitude: p.lat, longitude: p.lng }, radius: RADIO_GOOGLE_M },
      },
    }),
    signal: AbortSignal.timeout(TIEMPO_GOOGLE_MS),
  }).catch((e: unknown) => {
    console.error('sectores: Google no respondió', e);
    return null;
  });
  if (!r?.ok) {
    if (r) console.error('sectores: Google respondió', r.status);
    return null;
  }
  const d = (await r.json().catch(() => ({}))) as {
    places?: { addressComponents?: ComponenteGoogle[] }[];
  };
  return barrioDeLugares(d.places ?? []);
}

/**
 * El barrio de Google para el punto: primero lo guardado de su celda; si no, Google (con llave y bajo
 * el tope del día) y se guarda. Una celda sin barrio también se guarda (no se vuelve a preguntar).
 */
export async function barrioGoogle(
  env: Pick<Env, 'GOOGLE_PLACES_KEY'>,
  db: D1Database,
  zona: string,
  p: Punto,
): Promise<{ barrio: string | null; localidad: string | null } | null> {
  const celda = celdaDe(p);
  const guardado = await db
    .prepare('SELECT sector, localidad FROM sectores_google WHERE celda = ?')
    .bind(celda)
    .first<{ sector: string | null; localidad: string | null }>();
  if (guardado) return { barrio: guardado.sector, localidad: guardado.localidad };
  const llave = env.GOOGLE_PLACES_KEY;
  if (!llave) return null;
  const hoy = await db
    .prepare("SELECT COUNT(*) AS n FROM sectores_google WHERE creado_en >= date('now')")
    .first<{ n: number }>();
  if (Number(hoy?.n ?? 0) >= TOPE_GOOGLE_SECTOR_DIA) return null;
  const g = await llamarGoogle(llave, p);
  if (!g) return null;
  await db
    .prepare(
      'INSERT OR IGNORE INTO sectores_google (celda, zona_id, sector, localidad) VALUES (?, ?, ?, ?)',
    )
    .bind(celda, zona, g.barrio, g.localidad)
    .run();
  return g;
}

/** El sector de un punto: lo propio primero; si no hay, Google; si tampoco, la ciudad. */
export async function sectorDelPunto(
  env: Pick<Env, 'GOOGLE_PLACES_KEY'>,
  db: D1Database,
  zona: string,
  datos: DatosSectores,
  p: Punto,
): Promise<SectorPunto> {
  const local = sectorLocal(zona, datos, p);
  if (local.fuente !== 'ciudad') return local;
  const g = await barrioGoogle(env, db, zona, p).catch((e: unknown) => {
    console.error('sectores: no se pudo leer el barrio', e);
    return null;
  });
  const { ciudad, conPartes } = ciudadDelPunto(zona, datos.zonaNombre, p);
  // Fuera de las partes de la zona (Upata desde Guayana), la localidad de Google es la ciudad.
  const ciudadFinal =
    ciudad ??
    (conPartes ? (g?.localidad ?? ciudadDeZona(datos.zonaNombre)) : ciudadDeZona(datos.zonaNombre));
  if (g?.barrio) return armar(ciudadFinal, g.barrio, 'google');
  return armar(ciudadFinal, null, 'ciudad');
}

// ───────────────────────── El viaje ─────────────────────────

type PuntosViaje = {
  zona_id: string;
  origen_lat: number;
  origen_lng: number;
  destino_lat: number;
  destino_lng: number;
};

const puntoDe = (lat: unknown, lng: unknown): Punto | null => {
  const a = Number(lat);
  const o = Number(lng);
  if (!Number.isFinite(a) || !Number.isFinite(o) || (a === 0 && o === 0)) return null;
  return { lat: a, lng: o };
};

/**
 * Calcula y guarda el sector de cada punto del viaje (una escritura). Nunca lanza: si algo falla, el
 * viaje sigue y la oferta muestra lo que se pueda sacar sin Google.
 */
export async function guardarSectoresDelViaje(
  env: Pick<Env, 'GOOGLE_PLACES_KEY'>,
  db: D1Database,
  operacionId: string,
): Promise<SectoresViaje | null> {
  try {
    const [v, pr] = await db.batch([
      db
        .prepare(
          `SELECT o.zona_id, v.origen_lat, v.origen_lng, v.destino_lat, v.destino_lng
             FROM viajes v JOIN operaciones o ON o.id = v.operacion_id WHERE v.operacion_id = ?`,
        )
        .bind(operacionId),
      db
        .prepare('SELECT orden, lat, lng FROM paradas_viaje WHERE operacion_id = ? ORDER BY orden')
        .bind(operacionId),
    ]);
    const f = (v?.results ?? [])[0] as PuntosViaje | undefined;
    if (!f) return null;
    const datos = await sectoresDeLaCiudad(db, f.zona_id);
    const de = async (lat: unknown, lng: unknown): Promise<SectorPunto> => {
      const p = puntoDe(lat, lng);
      return p
        ? { ...(await sectorDelPunto(env, db, f.zona_id, datos, p)), lat: p.lat, lng: p.lng }
        : { ciudad: null, sector: null, fuente: 'ciudad' };
    };
    const paradas = (pr?.results ?? []) as { orden: number; lat: number; lng: number }[];
    const sectores: SectoresViaje = {
      origen: await de(f.origen_lat, f.origen_lng),
      paradas: await Promise.all(
        paradas.map(async (x) => ({ ...(await de(x.lat, x.lng)), orden: Number(x.orden) })),
      ),
      destino: await de(f.destino_lat, f.destino_lng),
    };
    await db
      .prepare('UPDATE viajes SET sectores_json = ? WHERE operacion_id = ?')
      .bind(JSON.stringify(sectores), operacionId)
      .run();
    return sectores;
  } catch (e) {
    console.error('sectores: no se pudieron guardar los del viaje', operacionId, e);
    return null;
  }
}

/** Lanza el cálculo después de responder (waitUntil); en las pruebas, en el momento. */
export async function sectoresEnSegundoPlano(env: Env, db: D1Database, operacionId: string) {
  const trabajo = guardarSectoresDelViaje(env, db, operacionId);
  if (env.ESPERAR_DESPUES) env.ESPERAR_DESPUES(trabajo);
  else await trabajo;
}

/** Lee lo guardado; null si no hay o está dañado. */
export function leerSectores(json: unknown): SectoresViaje | null {
  if (typeof json !== 'string' || !json) return null;
  try {
    const s = JSON.parse(json) as SectoresViaje;
    return s?.origen && s.destino ? { ...s, paradas: s.paradas ?? [] } : null;
  } catch {
    return null;
  }
}

/** Lo que va en la oferta y en el viaje activo (sin la fuente). */
export type SectorParaApp = { ciudad: string | null; sector: string | null };
const paraApp = (s: SectorPunto): SectorParaApp | null =>
  s.ciudad || s.sector ? { ciudad: s.ciudad, sector: s.sector } : null;

/**
 * Los campos nuevos de la oferta y del viaje activo. Lo guardado con el viaje, si es del mismo punto;
 * si no hay (un viaje de antes, o el primer instante) o el punto se movió (cambió el destino o la
 * recogida), lo que sale sin Google de los sectores de la ciudad (en memoria, sin escribir).
 */
export async function sectoresParaApp(
  db: D1Database,
  f: {
    sectores_json?: unknown;
    zona_id?: unknown;
    origen_lat?: unknown;
    origen_lng?: unknown;
    destino_lat?: unknown;
    destino_lng?: unknown;
  },
  paradas: readonly (Punto & { orden?: number })[] = [],
): Promise<{
  origenSector: SectorParaApp | null;
  destinoSector: SectorParaApp | null;
  paradasSector: (SectorParaApp | null)[];
}> {
  const guardado = leerSectores(f.sectores_json);
  const zona = typeof f.zona_id === 'string' ? f.zona_id : null;
  let datos: DatosSectores | null | undefined;
  const local = async (p: Punto | null): Promise<SectorPunto | null> => {
    if (!p || !zona) return null;
    if (datos === undefined) datos = await sectoresDeLaCiudad(db, zona).catch(() => null);
    return datos ? sectorLocal(zona, datos, p) : null;
  };
  /** Lo guardado si se calculó para este mismo punto; si no, lo de la ciudad. */
  const de = async (g: SectorPunto | undefined, p: Punto | null) => {
    const vale =
      g &&
      (!p ||
        g.lat == null ||
        g.lng == null ||
        distanciaKm(p, { lat: g.lat, lng: g.lng }) <= MOVIDO_KM);
    const s = vale ? g : await local(p);
    return s ? paraApp(s) : null;
  };
  return {
    origenSector: await de(guardado?.origen, puntoDe(f.origen_lat, f.origen_lng)),
    destinoSector: await de(guardado?.destino, puntoDe(f.destino_lat, f.destino_lng)),
    paradasSector: await Promise.all(
      paradas.map((p, i) =>
        de(
          guardado?.paradas.find((x) => x.orden === (p.orden ?? i + 1)) ??
            (guardado?.paradas.every((x) => x.orden == null) ? guardado.paradas.at(i) : undefined),
          puntoDe(p.lat, p.lng),
        ),
      ),
    ),
  };
}

/* eslint-disable security/detect-object-injection -- las claves son la lista cerrada 'moto' | 'carro' (SERVICIOS_SECTOR) */
import { Hono } from 'hono';
import { z } from 'zod';
import {
  type SectorLeido,
  type TarifaViaje,
  cotizarViaje,
  distanciaKm,
  estimarRuta,
  grupoDeZona,
  leerTabulador,
  zonaDeGrupo,
} from '@tumbite/compartido';
import type { Env } from './env';
import { nuevoId } from './cripto';
import { type Variables, base, exigir } from './sesion';
import { ErrorDatos, leerCuerpo } from './validar';
import { filaATarifa, guardarTarifaViaje, tarifaActiva } from './rutas/viajesPasajero';
import { olvidarLugaresDe } from './lugaresPropios';
import type { FilaRutaPrecio } from './precioZona';
import { asegurarCuentaTabulador, ROBOT_TABULADOR } from './semillaTabuladorGuayana';
import {
  NUCLEO_ALTA_VISTA,
  type SectorFijo,
  TABULADOR_GUAYANA_8DIC,
  UPATA_A_GUAYANA,
  ZONA_GUAYANA_SECTORES,
  ZONA_UPATA,
} from './tabuladorSectoresGuayana';

/**
 * C-TABULADOR-SECTORES (8 dic 2026, orden de Richard: «que los precios sean exactos y serios»; los
 * conductores de Guayana decían que la app «no está sectorizada») — todos los países; cargado para
 * Venezuela, Ciudad Guayana y Upata.
 *
 * 1. Cada sector del tabulador es una ruta fija (`rutas_precio_zona`) desde el núcleo de la ciudad (la
 *    salida de `tabulador_salidas`), con su zona en el grupo («Zona 3 · 8 a 14 km») y su precio de moto
 *    y de carro. El buscador de destino los sugiere por su nombre (C-LUGARES-PROPIOS).
 * 2. En una ciudad con tabulador exacto (`tabulador_ciudades`), el viaje núcleo ↔ sector cobra el
 *    precio del tabulador TAL CUAL, en los dos sentidos (`rutaExacta`, `conPrecioZona` con `exacto`).
 * 3. Lo que no está en la tabla cobra la tarifa por km de la ciudad, CALIBRADA con los precios del
 *    tabulador (`calibrarTarifa`: la base y el precio por km que menos se apartan de la tabla). Como
 *    Uber: precio fijo donde está acordado y el calculado, ajustado, en lo demás. No se usa una matriz
 *    de zona a zona: las zonas del tabulador son anillos alrededor de Alta Vista y dos sectores de la
 *    misma zona pueden estar a 15 km (Core 8 y Vista al Sol).
 * 4. Todo se edita en el superadmin: Configuración → Tarifas por país o ciudad.
 */
export const tabuladorSectores = new Hono<{ Bindings: Env; Variables: Variables }>();

export const SERVICIOS_SECTOR = ['moto', 'carro'] as const;
type Servicio = (typeof SERVICIOS_SECTOR)[number];
type Punto = { lat: number; lng: number };
type Nucleo = Punto & { nombre: string; radioKm: number };
type Zona = {
  id: string;
  nombre: string;
  moneda: string;
  lat: number;
  lng: number;
  radio_km: number;
};

/** Radio de un sector: la mitad de la distancia a su vecino más cercano, entre estos topes. */
export const RADIO_SECTOR = { minimo: 0.6, maximo: 2 } as const;
/** Diferencia con la tarifa calibrada que se marca en la tabla para revisar (Uber y la ficha del 8 dic). */
export const AVISO_DIFERENCIA_PB = 1500;
export const MARCA_SEMILLA_SECTORES = 'semilla:tabulador-guayana:v3-sectores';
const ORDEN_RICHARD = 'Tabulador del equipo de Ciudad Guayana (Richard, 8 dic 2026)';
/** La ruta de moto del sector con ese nombre (el lugar propio va atado a ella: el buscador dice el precio). */
const RUTA_MOTO_DEL_LUGAR = `(SELECT id FROM rutas_precio_zona WHERE zona_id = ? AND servicio_id = 'moto' AND activa = 1
  AND lower(hasta_nombre) = lower(?) ORDER BY creada_en LIMIT 1)`;

// ───────────────────────────── Piezas puras ─────────────────────────────

/** El radio de cada sector con la distancia a su vecino más cercano (o el que trae a mano). */
export function radiosDeSectores(
  sectores: readonly { nombre: string; lat: number; lng: number; radioKm?: number | null }[],
): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of sectores) {
    if (s.radioKm) {
      out.set(s.nombre, s.radioKm);
      continue;
    }
    let cerca = Infinity;
    for (const o of sectores) if (o !== s && !o.radioKm) cerca = Math.min(cerca, distanciaKm(s, o));
    const r = Number.isFinite(cerca) ? cerca / 2 : RADIO_SECTOR.maximo;
    out.set(
      s.nombre,
      Math.round(Math.min(RADIO_SECTOR.maximo, Math.max(RADIO_SECTOR.minimo, r)) * 100) / 100,
    );
  }
  return out;
}

export type PuntoCalibrar = { punto: Punto; precio: number };
export type Calibracion = {
  antes: { base: number; porKm: number; porMinuto: number; minimo: number; errorMedio: number };
  despues: { base: number; porKm: number; porMinuto: number; minimo: number; errorMedio: number };
  puntos: number;
};

/**
 * La tarifa por km que menos se aparta del tabulador (suma de diferencias absolutas: un precio raro de
 * la tabla no tuerce la tarifa). Se mueven la base y el precio por km; el precio por minuto y lo demás
 * se quedan; el mínimo pasa a ser el precio más bajo de la tabla. Pura: la usan el servidor y su prueba.
 */
export function calibrarTarifa(
  t: TarifaViaje,
  salida: Punto,
  puntos: readonly PuntoCalibrar[],
): Calibracion | null {
  const rutas = puntos
    .map((p) => ({ ruta: estimarRuta(t, salida, p.punto), precio: p.precio }))
    .filter((p) => p.ruta.distanciaM >= 300);
  if (rutas.length < 3) return null;
  const minimo = Math.min(...puntos.map((p) => p.precio));
  const error = (x: TarifaViaje) =>
    rutas.reduce((s, p) => s + Math.abs(cotizarViaje(x, p.ruta).total - p.precio), 0) /
    rutas.length;
  const tope = Math.max(...puntos.map((p) => p.precio));
  let mejor = { base: t.base, porKm: t.porKm, e: Infinity };
  for (let b = 0; b <= Math.min(500, tope); b += 5)
    for (let k = 0; k <= 150; k += 1) {
      const e = error({ ...t, base: b, porKm: k, minimo });
      if (e < mejor.e - 1e-9) mejor = { base: b, porKm: k, e };
    }
  return {
    antes: {
      base: t.base,
      porKm: t.porKm,
      porMinuto: t.porMinuto,
      minimo: t.minimo,
      errorMedio: Math.round(error(t)),
    },
    despues: {
      base: mejor.base,
      porKm: mejor.porKm,
      porMinuto: t.porMinuto,
      minimo,
      errorMedio: Math.round(mejor.e),
    },
    puntos: rutas.length,
  };
}

// ───────────────────────────── Lecturas ─────────────────────────────

async function zonaDe(db: D1Database, id: string): Promise<Zona> {
  const z0 = await db
    .prepare('SELECT id, nombre, moneda, lat, lng, radio_km FROM zonas WHERE id = ?')
    .bind(id.toUpperCase())
    .first<Zona>();
  if (!z0) throw new ErrorDatos('Esa ciudad no existe.', 'zona', 404);
  return z0;
}

async function nucleoDe(db: D1Database, zona: Zona): Promise<Nucleo> {
  const s = await db
    .prepare('SELECT nombre, lat, lng, radio_km FROM tabulador_salidas WHERE zona_id = ?')
    .bind(zona.id)
    .first<{ nombre: string; lat: number; lng: number; radio_km: number }>();
  if (s) return { nombre: s.nombre, lat: s.lat, lng: s.lng, radioKm: s.radio_km };
  return { nombre: zona.nombre, lat: zona.lat, lng: zona.lng, radioKm: 3 };
}

/** Las rutas de ida del tabulador de la ciudad (las de vuelta escritas a mano no son sectores). */
async function rutasDeSectores(db: D1Database, zona: string): Promise<FilaRutaPrecio[]> {
  const { results } = await db
    .prepare(
      `SELECT * FROM rutas_precio_zona WHERE zona_id = ? AND activa = 1 AND servicio_id IN ('moto', 'carro')
        AND hasta_nombre NOT LIKE '% · desde %' ORDER BY hasta_nombre LIMIT 600`,
    )
    .bind(zona)
    .all<FilaRutaPrecio>();
  return results;
}

export type SectorVista = {
  nombre: string;
  zona: number | null;
  rango: string | null;
  lat: number;
  lng: number;
  radioKm: number;
  km: number;
  revisar: boolean;
  todaLaCiudad: boolean;
  moto: { id: string; precio: number; calculado: number | null } | null;
  carro: { id: string; precio: number; calculado: number | null } | null;
};

function agrupar(
  rutas: readonly FilaRutaPrecio[],
  nucleo: Nucleo,
  tarifas: Partial<Record<Servicio, TarifaViaje>>,
): SectorVista[] {
  const porNombre = new Map<string, SectorVista>();
  for (const r of rutas) {
    const clave = r.hasta_nombre.toLowerCase();
    const punto = { lat: r.hasta_lat, lng: r.hasta_lng };
    const { zona, rango } = zonaDeGrupo(r.grupo);
    const s =
      porNombre.get(clave) ??
      ({
        nombre: r.hasta_nombre,
        zona,
        rango,
        lat: r.hasta_lat,
        lng: r.hasta_lng,
        radioKm: r.hasta_radio_km,
        km: Math.round(distanciaKm(nucleo, punto) * 10) / 10,
        revisar: r.revisar === 1,
        todaLaCiudad: r.desde_lat == null,
        moto: null,
        carro: null,
      } satisfies SectorVista);
    const t = tarifas[r.servicio_id as Servicio];
    const calculado = t ? cotizarViaje(t, estimarRuta(t, nucleo, punto)).total : null;
    if (r.servicio_id === 'moto' || r.servicio_id === 'carro')
      s[r.servicio_id] = { id: r.id, precio: r.precio, calculado };
    s.revisar = s.revisar || r.revisar === 1;
    porNombre.set(clave, s);
  }
  return [...porNombre.values()].sort(
    (a, b) => (a.zona ?? 99) - (b.zona ?? 99) || a.km - b.km || a.nombre.localeCompare(b.nombre),
  );
}

async function tarifasDe(db: D1Database, zona: Zona) {
  const out: Partial<Record<Servicio, TarifaViaje>> = {};
  for (const s of SERVICIOS_SECTOR) {
    const f = await tarifaActiva(db, s, zona.id);
    if (f && f.moneda === zona.moneda) out[s] = filaATarifa(f);
  }
  return out;
}

function calibracionesDe(
  sectores: readonly SectorVista[],
  nucleo: Nucleo,
  tarifas: Partial<Record<Servicio, TarifaViaje>>,
): Partial<Record<Servicio, Calibracion | null>> {
  const out: Partial<Record<Servicio, Calibracion | null>> = {};
  for (const s of SERVICIOS_SECTOR) {
    const t = tarifas[s];
    if (!t) continue;
    out[s] = calibrarTarifa(
      t,
      nucleo,
      sectores
        .filter((x) => !x.revisar && !x.todaLaCiudad && x[s])
        .map((x) => ({ punto: { lat: x.lat, lng: x.lng }, precio: x[s]?.precio ?? 0 })),
    );
  }
  return out;
}

// ───────────────────────────── Escritura (una sola pieza) ─────────────────────────────

export type SectorAGuardar = {
  nombre: string;
  zona: number;
  rango: string | null;
  moto: number | null;
  carro: number | null;
  lat: number;
  lng: number;
  radioKm: number;
  revisar: boolean;
  /** La ruta vale desde cualquier punto de la ciudad (sin núcleo), como Upata. */
  todaLaCiudad?: boolean;
};

export type ResumenGuardado = {
  nuevos: number;
  cambiados: number;
  iguales: number;
  apagados: number;
};

/**
 * Las sentencias que dejan cada sector como dice la tabla: cambia la ruta que ya existe (por su nombre,
 * en el mismo servicio) o la crea; un vehículo sin precio apaga la suya. Cada cambio, a la auditoría.
 */
export async function sentenciasSectores(
  db: D1Database,
  zona: Zona,
  nucleo: Nucleo,
  sectores: readonly SectorAGuardar[],
  actor: string,
  motivo: string,
): Promise<{ sentencias: D1PreparedStatement[]; resumen: ResumenGuardado }> {
  const actuales = await rutasDeSectores(db, zona.id);
  const porClave = new Map(
    actuales.map((r) => [`${r.servicio_id}|${r.hasta_nombre.toLowerCase()}`, r]),
  );
  const sentencias: D1PreparedStatement[] = [];
  const resumen: ResumenGuardado = { nuevos: 0, cambiados: 0, iguales: 0, apagados: 0 };
  const audit = (accion: string, id: string, antes: unknown, despues: unknown) =>
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        actor,
        accion,
        `precio-zona:${id}`,
        JSON.stringify(antes ?? null),
        JSON.stringify({ ...(despues as object), motivo }),
      );
  for (const s of sectores) {
    const grupo = grupoDeZona(s.zona, s.rango);
    const desde = s.todaLaCiudad ? null : nucleo;
    let cambio = false;
    let nuevo = false;
    for (const servicio of SERVICIOS_SECTOR) {
      const precio = s[servicio];
      const ya = porClave.get(`${servicio}|${s.nombre.toLowerCase()}`);
      if (precio == null) {
        if (ya) {
          sentencias.push(
            db
              .prepare(
                "UPDATE rutas_precio_zona SET activa = 0, actualizada_por = ?, actualizada_en = datetime('now') WHERE id = ?",
              )
              .bind(actor, ya.id),
            audit('viaje.precio_zona.apagar', ya.id, ya, { activa: false }),
          );
          resumen.apagados++;
        }
        continue;
      }
      const despues = {
        precio,
        hasta: { lat: s.lat, lng: s.lng, radioKm: s.radioKm, nombre: s.nombre },
        desde,
        grupo,
        revisar: s.revisar,
      };
      if (ya) {
        const igual =
          ya.precio === precio &&
          ya.hasta_lat === s.lat &&
          ya.hasta_lng === s.lng &&
          ya.hasta_radio_km === s.radioKm &&
          (ya.grupo ?? null) === grupo &&
          (ya.revisar ?? 0) === (s.revisar ? 1 : 0) &&
          (ya.desde_lat == null) === (desde == null) &&
          (desde == null ||
            (ya.desde_lat === desde.lat &&
              ya.desde_lng === desde.lng &&
              ya.desde_radio_km === desde.radioKm));
        if (igual) continue;
        cambio = true;
        sentencias.push(
          db
            .prepare(
              `UPDATE rutas_precio_zona SET precio = ?, hasta_lat = ?, hasta_lng = ?, hasta_radio_km = ?,
                 hasta_nombre = ?, desde_lat = ?, desde_lng = ?, desde_radio_km = ?, desde_nombre = ?, grupo = ?,
                 revisar = ?, actualizada_por = ?, actualizada_en = datetime('now')
               WHERE id = ?`,
            )
            .bind(
              precio,
              s.lat,
              s.lng,
              s.radioKm,
              s.nombre,
              desde?.lat ?? null,
              desde?.lng ?? null,
              desde?.radioKm ?? null,
              desde?.nombre ?? null,
              grupo,
              s.revisar ? 1 : 0,
              actor,
              ya.id,
            ),
          audit('viaje.precio_zona.editar', ya.id, ya, despues),
        );
      } else {
        nuevo = true;
        const id = nuevoId();
        sentencias.push(
          db
            .prepare(
              `INSERT INTO rutas_precio_zona (id, zona_id, servicio_id, moneda, desde_lat, desde_lng, desde_radio_km,
                 desde_nombre, hasta_lat, hasta_lng, hasta_radio_km, hasta_nombre, precio, creada_por, actualizada_por,
                 grupo, revisar)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .bind(
              id,
              zona.id,
              servicio,
              zona.moneda,
              desde?.lat ?? null,
              desde?.lng ?? null,
              desde?.radioKm ?? null,
              desde?.nombre ?? null,
              s.lat,
              s.lng,
              s.radioKm,
              s.nombre,
              precio,
              actor,
              actor,
              grupo,
              s.revisar ? 1 : 0,
            ),
          audit('viaje.precio_zona.agregar', id, null, despues),
        );
      }
    }
    if (nuevo) resumen.nuevos++;
    else if (cambio) resumen.cambiados++;
    else resumen.iguales++;
  }
  return { sentencias, resumen };
}

/** Enciende (o apaga) el tabulador exacto de la ciudad. */
function sentenciaExacto(db: D1Database, zona: string, exacto: boolean, actor: string) {
  return db
    .prepare(
      `INSERT INTO tabulador_ciudades (zona_id, exacto, actualizado_por) VALUES (?, ?, ?)
       ON CONFLICT(zona_id) DO UPDATE SET exacto = excluded.exacto, actualizado_por = excluded.actualizado_por,
         actualizado_en = datetime('now')`,
    )
    .bind(zona, exacto ? 1 : 0, actor);
}

// ───────────────────────────── Google Places (por el servidor) ─────────────────────────────

/** El punto de un sector nuevo: Google Places, solo dentro de la ciudad. null si no lo encuentra. */
export async function buscarSector(
  env: Env,
  zona: Zona,
  nombre: string,
): Promise<{ lat: number; lng: number; direccion: string } | null> {
  const llave = env.GOOGLE_PLACES_KEY;
  if (!llave) return null;
  try {
    const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      signal: AbortSignal.timeout(8_000),
      headers: {
        'content-type': 'application/json',
        'X-Goog-Api-Key': llave,
        'X-Goog-FieldMask': 'places.formattedAddress,places.location',
      },
      body: JSON.stringify({
        textQuery: `${nombre}, ${zona.nombre}`,
        languageCode: 'es',
        maxResultCount: 1,
        locationRestriction: {
          rectangle: {
            low: {
              latitude: zona.lat - zona.radio_km / 111,
              longitude: zona.lng - zona.radio_km / 111,
            },
            high: {
              latitude: zona.lat + zona.radio_km / 111,
              longitude: zona.lng + zona.radio_km / 111,
            },
          },
        },
      }),
    });
    if (!r.ok) return null;
    const d = (await r.json()) as {
      places?: { formattedAddress?: string; location?: { latitude: number; longitude: number } }[];
    };
    const p = d.places?.[0];
    if (!p?.location) return null;
    const punto = { lat: p.location.latitude, lng: p.location.longitude };
    if (distanciaKm(zona, punto) > zona.radio_km) return null;
    return { ...punto, direccion: p.formattedAddress ?? nombre };
  } catch {
    // Sin respuesta de Google: el sector queda sin punto (por revisar) y se dice en la pantalla.
    return null;
  }
}

// ───────────────────────────── Rutas del superadmin ─────────────────────────────

async function vistaDe(db: D1Database, zona: Zona) {
  const nucleo = await nucleoDe(db, zona);
  const tarifas = await tarifasDe(db, zona);
  const sectores = agrupar(await rutasDeSectores(db, zona.id), nucleo, tarifas);
  const exacto = await db
    .prepare('SELECT exacto FROM tabulador_ciudades WHERE zona_id = ?')
    .bind(zona.id)
    .first<{ exacto: number }>();
  const resumenTarifa = (t?: TarifaViaje) =>
    t ? { base: t.base, porKm: t.porKm, porMinuto: t.porMinuto, minimo: t.minimo } : null;
  return {
    zona: { id: zona.id, nombre: zona.nombre, moneda: zona.moneda },
    nucleo,
    exacto: exacto?.exacto === 1,
    sectores,
    tarifas: { moto: resumenTarifa(tarifas.moto), carro: resumenTarifa(tarifas.carro) },
    calibracion: calibracionesDe(sectores, nucleo, tarifas),
    avisoDiferenciaPb: AVISO_DIFERENCIA_PB,
  };
}

tabuladorSectores.get('/admin/tabulador/sectores', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const q = z.object({ zona: z.string().trim().min(2).max(40).optional() }).parse(c.req.query());
  const { results: ciudades } = await db
    .prepare(
      `SELECT z.id, z.nombre, z.pais,
              EXISTS (SELECT 1 FROM rutas_precio_zona r WHERE r.zona_id = z.id AND r.activa = 1) AS con_tabulador
         FROM zonas z WHERE z.activa = 1 ORDER BY con_tabulador DESC, z.pais, z.nombre LIMIT 300`,
    )
    .all<{ id: string; nombre: string; pais: string; con_tabulador: number }>();
  const lista = ciudades.map((x) => ({
    id: x.id,
    nombre: x.nombre,
    pais: x.pais,
    conTabulador: x.con_tabulador === 1,
  }));
  if (!q.zona) return c.json({ ciudades: lista });
  return c.json({ ciudades: lista, ...(await vistaDe(db, await zonaDe(db, q.zona))) });
});

const esquemaSector = z.object({
  nombre: z.string().trim().min(2).max(80),
  zona: z.number().int().min(1).max(20),
  rango: z.string().trim().max(40).nullable().optional(),
  moto: z.number().int().min(1).max(10_000_000).nullable(),
  carro: z.number().int().min(1).max(10_000_000).nullable(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  radioKm: z.number().min(0.1).max(30).nullable().optional(),
  revisar: z.boolean().optional(),
});

/**
 * Lo que se va a guardar, sin guardar nada: cada sector nuevo con el punto que da Google (o sin punto),
 * y cada uno que ya existe con su precio de antes y el de ahora. La usan «Importar» y «Guardar».
 */
async function prepararSectores(
  env: Env,
  db: D1Database,
  zona: Zona,
  entrada: readonly z.infer<typeof esquemaSector>[],
) {
  const nucleo = await nucleoDe(db, zona);
  const actuales = agrupar(await rutasDeSectores(db, zona.id), nucleo, {});
  const porNombre = new Map(actuales.map((s) => [s.nombre.toLowerCase(), s]));
  const filas: (SectorAGuardar & {
    estado: 'nuevo' | 'cambia' | 'igual';
    antes: { moto: number | null; carro: number | null } | null;
    direccion: string | null;
    sinPunto: boolean;
  })[] = [];
  const conPunto: { nombre: string; lat: number; lng: number; radioKm?: number | null }[] = [];
  // Primero los puntos: el que trae la fila, el que ya tenía o el de Google (por el servidor).
  const puntos = new Map<string, { lat: number; lng: number; direccion: string | null } | null>();
  for (const s of entrada) {
    const ya = porNombre.get(s.nombre.toLowerCase());
    if (s.lat != null && s.lng != null)
      puntos.set(s.nombre, { lat: s.lat, lng: s.lng, direccion: null });
    else if (ya) puntos.set(s.nombre, { lat: ya.lat, lng: ya.lng, direccion: null });
    else puntos.set(s.nombre, await buscarSector(env, zona, s.nombre));
  }
  for (const s of entrada) {
    const p = puntos.get(s.nombre);
    const ya = porNombre.get(s.nombre.toLowerCase());
    if (p)
      conPunto.push({
        nombre: s.nombre,
        lat: p.lat,
        lng: p.lng,
        radioKm: s.radioKm ?? ya?.radioKm,
      });
  }
  // Los sectores que ya estaban y no vienen en la lista también cuentan para el radio de sus vecinos.
  for (const a of actuales)
    if (!entrada.some((s) => s.nombre.toLowerCase() === a.nombre.toLowerCase()))
      conPunto.push({ nombre: a.nombre, lat: a.lat, lng: a.lng, radioKm: a.radioKm });
  const radios = radiosDeSectores(conPunto);
  for (const s of entrada) {
    const ya = porNombre.get(s.nombre.toLowerCase());
    const p = puntos.get(s.nombre) ?? null;
    const punto = p ?? { lat: zona.lat, lng: zona.lng, direccion: null };
    const fila: SectorAGuardar = {
      nombre: ya?.nombre ?? s.nombre,
      zona: s.zona,
      rango: s.rango ?? ya?.rango ?? null,
      moto: s.moto,
      carro: s.carro,
      lat: punto.lat,
      lng: punto.lng,
      radioKm: s.radioKm ?? ya?.radioKm ?? radios.get(s.nombre) ?? RADIO_SECTOR.minimo,
      // Sin punto: se guarda en el centro de la ciudad marcado «por revisar» (no se cobra fijo).
      revisar: !p || (s.revisar ?? ya?.revisar ?? false),
      todaLaCiudad: ya?.todaLaCiudad ?? false,
    };
    const antes = ya ? { moto: ya.moto?.precio ?? null, carro: ya.carro?.precio ?? null } : null;
    const igual =
      ya &&
      antes?.moto === s.moto &&
      antes?.carro === s.carro &&
      ya.zona === s.zona &&
      ya.lat === fila.lat &&
      ya.lng === fila.lng &&
      ya.revisar === fila.revisar;
    filas.push({
      ...fila,
      estado: !ya ? 'nuevo' : igual ? 'igual' : 'cambia',
      antes,
      direccion: p?.direccion ?? null,
      sinPunto: !p,
    });
  }
  return { zona, nucleo, filas };
}

/** «Importar»: lee el texto o el CSV y dice qué va a cambiar (no guarda). */
tabuladorSectores.post('/admin/tabulador/sectores/vista', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const d = await leerCuerpo(
    c,
    z.object({ zona: z.string().trim().min(2).max(40), texto: z.string().max(60_000) }),
  );
  const zona = await zonaDe(db, d.zona);
  const { sectores, errores } = leerTabulador(d.texto);
  const entrada = sectores.map((s: SectorLeido) => ({
    nombre: s.nombre,
    zona: s.zona,
    rango: s.rango,
    moto: s.moto,
    carro: s.carro,
    lat: s.lat,
    lng: s.lng,
  }));
  const { filas } = await prepararSectores(c.env, db, zona, entrada);
  return c.json({ filas, errores });
});

/** «Guardar»: deja la tabla como se manda (lo que no viene no se toca) y, si se pide, el modo exacto. */
tabuladorSectores.put('/admin/tabulador/sectores', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const d = await leerCuerpo(
    c,
    z.object({
      zona: z.string().trim().min(2).max(40),
      exacto: z.boolean().optional(),
      sectores: z.array(esquemaSector).max(300).default([]),
      motivo: z.string().trim().min(3).max(200).default('Tabulador de la ciudad (panel)'),
    }),
  );
  const zona = await zonaDe(db, d.zona);
  const { nucleo, filas } = await prepararSectores(c.env, db, zona, d.sectores);
  const { sentencias, resumen } = await sentenciasSectores(
    db,
    zona,
    nucleo,
    filas,
    admin.id,
    d.motivo,
  );
  if (d.exacto !== undefined) sentencias.push(sentenciaExacto(db, zona.id, d.exacto, admin.id));
  if (sentencias.length) await db.batch(sentencias);
  olvidarLugaresDe(zona.id);
  return c.json({
    resumen,
    sinPunto: filas.filter((f) => f.sinPunto).map((f) => f.nombre),
    ...(await vistaDe(db, zona)),
  });
});

/** «Calibrar»: la tarifa por km que más se parece al tabulador; con `aplicar`, la guarda. */
tabuladorSectores.post('/admin/tabulador/calibrar', async (c) => {
  const admin = exigir(c, 'admin');
  const db = base(c);
  const d = await leerCuerpo(
    c,
    z.object({ zona: z.string().trim().min(2).max(40), aplicar: z.boolean().default(false) }),
  );
  const zona = await zonaDe(db, d.zona);
  const vista = await vistaDe(db, zona);
  if (d.aplicar) await aplicarCalibracion(db, zona, admin.id, 'Calibrada con el tabulador (panel)');
  return c.json({
    calibracion: vista.calibracion,
    ...(d.aplicar ? await vistaDe(db, zona) : {}),
  });
});

/** Guarda la tarifa calibrada de moto y de carro (una versión nueva, como el panel de tarifas). */
export async function aplicarCalibracion(
  db: D1Database,
  zona: Zona,
  actor: string,
  motivo: string,
): Promise<Partial<Record<Servicio, Calibracion | null>>> {
  const vista = await vistaDe(db, zona);
  for (const s of SERVICIOS_SECTOR) {
    const cal = vista.calibracion[s];
    const fila = await tarifaActiva(db, s, zona.id);
    if (!cal || !fila) continue;
    const t = filaATarifa(fila);
    if (
      t.base === cal.despues.base &&
      t.porKm === cal.despues.porKm &&
      t.minimo === cal.despues.minimo
    )
      continue;
    await guardarTarifaViaje(db, actor, {
      servicio: s,
      zona: zona.id,
      tarifa: {
        ...t,
        base: cal.despues.base,
        porKm: cal.despues.porKm,
        minimo: cal.despues.minimo,
      },
      dePrueba: fila.de_prueba === 1,
      motivo,
    });
  }
  return vista.calibracion;
}

// ───────────────────────────── La carga de Guayana y Upata (una sola vez) ─────────────────────────────

function aGuardar(s: SectorFijo, radios: Map<string, number>): SectorAGuardar {
  return {
    nombre: s.nombre,
    zona: s.zona,
    rango: s.rango,
    moto: s.moto,
    carro: s.carro,
    lat: s.lat,
    lng: s.lng,
    radioKm: s.radioKm ?? radios.get(s.nombre) ?? RADIO_SECTOR.minimo,
    revisar: s.revisar === true,
    todaLaCiudad: s.desdeTodaLaCiudad === true,
  };
}

/**
 * C-TABULADOR-SECTORES: carga UNA vez el tabulador del 8 dic en Ciudad Guayana (y su viaje desde Upata):
 * enciende el modo exacto en las dos ciudades, deja los 33 sectores como dice el equipo, apaga las rutas
 * de vuelta escritas aparte (ahora la ida vale en los dos sentidos), pone los otros nombres en el
 * buscador y calibra la tarifa por km de Guayana. Sin la zona de Guayana no hace nada ni pone marca.
 */
export async function sembrarTabuladorSectores(
  db: D1Database,
): Promise<{ resumen: ResumenGuardado; upata: boolean } | null> {
  const guayana = await db
    .prepare('SELECT id, nombre, moneda, lat, lng, radio_km FROM zonas WHERE id = ?')
    .bind(ZONA_GUAYANA_SECTORES)
    .first<Zona>();
  if (!guayana) return null;
  const marca = await db
    .prepare("INSERT OR IGNORE INTO config (clave, valor) VALUES (?, 'corriendo')")
    .bind(MARCA_SEMILLA_SECTORES)
    .run();
  if (!Number(marca.meta?.changes ?? 0)) return null;
  try {
    await asegurarCuentaTabulador(db);
    const actor = ROBOT_TABULADOR;
    await db
      .prepare(
        'INSERT OR IGNORE INTO tabulador_salidas (zona_id, nombre, lat, lng, radio_km) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        guayana.id,
        NUCLEO_ALTA_VISTA.nombre,
        NUCLEO_ALTA_VISTA.lat,
        NUCLEO_ALTA_VISTA.lng,
        NUCLEO_ALTA_VISTA.radioKm,
      )
      .run();
    const nucleo = await nucleoDe(db, guayana);
    const radios = radiosDeSectores(TABULADOR_GUAYANA_8DIC.filter((s) => !s.desdeTodaLaCiudad));
    const { sentencias, resumen } = await sentenciasSectores(
      db,
      guayana,
      nucleo,
      TABULADOR_GUAYANA_8DIC.map((s) => aGuardar(s, radios)),
      actor,
      ORDEN_RICHARD,
    );
    const lote = [
      ...sentencias,
      sentenciaExacto(db, guayana.id, true, actor),
      // Las rutas de vuelta escritas aparte («Alta Vista · desde Core 8»): la ida ya vale de vuelta.
      db
        .prepare(
          `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
           SELECT ?, 'viaje.precio_zona.apagar', 'precio-zona:' || id, json_object('hasta', hasta_nombre, 'precio', precio),
                  json_object('activa', 0, 'motivo', ?)
             FROM rutas_precio_zona WHERE zona_id = ? AND activa = 1 AND hasta_nombre LIKE '% · desde %'`,
        )
        .bind(actor, `${ORDEN_RICHARD}: la ida vale en los dos sentidos`, guayana.id),
      db
        .prepare(
          `UPDATE rutas_precio_zona SET activa = 0, actualizada_por = ?, actualizada_en = datetime('now')
            WHERE zona_id = ? AND activa = 1 AND hasta_nombre LIKE '% · desde %'`,
        )
        .bind(actor, guayana.id),
    ];
    // Los otros nombres en el buscador de destino (lugares propios atados a la ruta de moto).
    const otros = TABULADOR_GUAYANA_8DIC.filter((s) => s.otros?.length);
    for (const s of otros)
      lote.push(
        db
          .prepare(
            `INSERT INTO lugares_propios (id, zona_id, nombre, otros_nombres, lat, lng, ruta_id, creado_por, actualizado_por)
             SELECT ?, ?, ?, ?, ?, ?, ${RUTA_MOTO_DEL_LUGAR}, ?, ?
              WHERE NOT EXISTS (SELECT 1 FROM lugares_propios WHERE zona_id = ? AND lower(nombre) = lower(?))`,
          )
          .bind(
            nuevoId(),
            guayana.id,
            s.nombre,
            JSON.stringify(s.otros),
            s.lat,
            s.lng,
            guayana.id,
            s.nombre,
            actor,
            actor,
            guayana.id,
            s.nombre,
          ),
      );
    // Upata: el mismo viaje desde Upata hasta Puerto Ordaz y San Félix, y el modo exacto.
    const upata = await db
      .prepare('SELECT id, nombre, moneda, lat, lng, radio_km FROM zonas WHERE id = ?')
      .bind(ZONA_UPATA)
      .first<Zona>();
    if (upata) {
      const u = await sentenciasSectores(
        db,
        upata,
        await nucleoDe(db, upata),
        [
          {
            nombre: UPATA_A_GUAYANA.nombre,
            zona: UPATA_A_GUAYANA.zona,
            rango: UPATA_A_GUAYANA.rango,
            moto: UPATA_A_GUAYANA.moto,
            carro: UPATA_A_GUAYANA.carro,
            lat: UPATA_A_GUAYANA.lat,
            lng: UPATA_A_GUAYANA.lng,
            radioKm: UPATA_A_GUAYANA.radioKm,
            revisar: false,
            todaLaCiudad: true,
          },
        ],
        actor,
        ORDEN_RICHARD,
      );
      lote.push(...u.sentencias, sentenciaExacto(db, upata.id, true, actor));
      lote.push(
        db
          .prepare(
            `INSERT INTO lugares_propios (id, zona_id, nombre, otros_nombres, lat, lng, ruta_id, creado_por, actualizado_por)
             SELECT ?, ?, ?, ?, ?, ?, ${RUTA_MOTO_DEL_LUGAR}, ?, ?
              WHERE NOT EXISTS (SELECT 1 FROM lugares_propios WHERE zona_id = ? AND lower(nombre) = lower(?))`,
          )
          .bind(
            nuevoId(),
            upata.id,
            UPATA_A_GUAYANA.nombre,
            JSON.stringify(UPATA_A_GUAYANA.otros),
            NUCLEO_ALTA_VISTA.lat,
            NUCLEO_ALTA_VISTA.lng,
            upata.id,
            UPATA_A_GUAYANA.nombre,
            actor,
            actor,
            upata.id,
            UPATA_A_GUAYANA.nombre,
          ),
      );
    }
    await db.batch(lote);
    // La tarifa por km de Guayana, calibrada con el tabulador (versión nueva, con su auditoría).
    await aplicarCalibracion(db, guayana, actor, `${ORDEN_RICHARD}: calibrada con los 33 precios`);
    await db
      .prepare('UPDATE config SET valor = ? WHERE clave = ?')
      .bind(
        JSON.stringify({ hecha: true, ...resumen, upata: Boolean(upata) }),
        MARCA_SEMILLA_SECTORES,
      )
      .run();
    olvidarLugaresDe(guayana.id);
    olvidarLugaresDe(ZONA_UPATA);
    return { resumen, upata: Boolean(upata) };
  } catch (e) {
    // Sin marca: la siguiente publicación lo intenta otra vez (lo ya hecho no se repite: compara antes).
    await db.prepare('DELETE FROM config WHERE clave = ?').bind(MARCA_SEMILLA_SECTORES).run();
    throw e;
  }
}

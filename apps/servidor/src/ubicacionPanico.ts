import { conLimite, metrosEntre } from '@tumbite/compartido';
import { z } from 'zod';
import type { Idioma } from './notificaciones';

/**
 * C-EMERGENCIA-UBICACION-CON-HORA (26 dic 2026) — todos los países. La ubicación de una emergencia
 * nunca se presenta como actual si no lo es: siempre va con su antigüedad («hace 12 min») o dice
 * «hora desconocida». Una vieja y dicha es mejor que nada: no se descarta. Si el pasajero no mandó la
 * suya, va la del CONDUCTOR del viaje, dicha como tal.
 */

/** Hasta aquí una lectura cuenta como de este momento. */
export const RECIENTE_S = 120;
/** El teléfono no dijo la hora y Divoox tiene otra de hace menos de esto: manda la que tiene hora. */
const MEJOR_CON_HORA_S = 600;
/** Desde aquí el aviso dice con todas sus letras que no es reciente. */
const NO_RECIENTE_S = 600;
/** Más cerca que esto es el mismo sitio: la hora de la guardada vale para la que llegó. */
const MISMO_SITIO_M = 150;

/**
 * Lo que manda la app. `edadS`: segundos que tiene la lectura (los calcula el teléfono con su propio
 * reloj; las apps de antes no lo mandan). Un dato mal formado se ignora: nada frena una emergencia.
 */
export const camposUbicacion = {
  lat: z.number().min(-90).max(90).nullish().catch(null),
  lng: z.number().min(-180).max(180).nullish().catch(null),
  edadS: z
    .number()
    .min(0)
    .max(366 * 86_400)
    .nullish()
    .catch(null),
};
export type UbicacionEnviada = {
  lat?: number | null;
  lng?: number | null;
  edadS?: number | null;
};
/** La que Divoox ya tenía del conductor (`repartidores`), con su hora en la base. */
export type UbicacionGuardada = {
  lat: number | null;
  lng: number | null;
  en: string | null;
  /** 1 = el destino de un viaje ya terminado (`en` = cuándo terminó), no la posición de nadie. */
  destino?: number;
};

type Punto = { lat: number; lng: number; edadS: number | null };
export type Dueno = 'pasajero' | 'conductor' | 'repartidor';
export type LugarPanico = {
  lat: number | null;
  lng: number | null;
  /** Segundos que tiene; null = hora desconocida. */
  edadS: number | null;
  /** Quién pidió ayuda: la ubicación es suya, salvo `deConductor`. El aviso lo dice siempre. */
  de: Dueno;
  /** Es la del conductor del viaje, no la de quien pidió ayuda (que no la mandó). */
  deConductor?: boolean;
  /** Es el destino de un viaje que ya terminó: el conductor ya no va con quien pidió ayuda. */
  delDestino?: boolean;
  /** Una segunda, cuando la primera no es de este momento. */
  otra?: Punto & { origen: 'conductor' | 'servidor' | 'telefono' };
};

export const sinLugar = (de: Dueno): LugarPanico => ({ lat: null, lng: null, edadS: null, de });

const SQL_DEL_PASAJERO = `SELECT lat, lng, ubicacion_en AS en, destino FROM (
  SELECT r.lat, r.lng, r.ubicacion_en, 0 AS destino
    FROM operaciones o JOIN repartidores r ON r.usuario_id = o.conductor_id
    LEFT JOIN viajes v ON v.operacion_id = o.id
   WHERE o.id = ?1 AND COALESCE(v.estado, '') NOT IN ('terminado', 'cancelado', 'no_show', 'sin_conductor')
  UNION ALL
  SELECT destino_lat, destino_lng, terminado_en, 1 FROM viajes
   WHERE operacion_id = ?1 AND estado = 'terminado' AND terminado_en >= datetime('now', '-1 day')) LIMIT 1`;

/** ¿Es la ubicación de quien pidió ayuda? Solo esa se guarda en su alerta. */
export const esSuya = (l: LugarPanico) => !l.deConductor && !l.delDestino;

/** Lo más que un aviso espera por la ubicación guardada: después sale sin ella. */
const ESPERA_UBICACION_MS = 800;

/**
 * La última posición que Divoox tiene de esa persona. NUNCA frena la emergencia: si la consulta falla o
 * se cuelga, el aviso sale igual, sin ella. `de` es la persona o, con `pasajero`, la operación (el
 * conductor de ese viaje). Al PASAJERO de un viaje terminado se le da el destino: el conductor ya no va con
 * esa persona; si se canceló o terminó hace más de un día, nada.
 */
export function ubicacionGuardada(
  db: D1Database,
  de: string,
  rol: 'pasajero' | 'conductor' = 'conductor',
): Promise<UbicacionGuardada | null> {
  const leer = async () => {
    try {
      return await db
        .prepare(
          rol === 'pasajero'
            ? SQL_DEL_PASAJERO
            : 'SELECT lat, lng, ubicacion_en AS en FROM repartidores WHERE usuario_id = ?',
        )
        .bind(de)
        .first<UbicacionGuardada>();
    } catch (e) {
      console.error('emergencia: la ubicación guardada', e);
      return null;
    }
  };
  return conLimite(leer(), ESPERA_UBICACION_MS, null);
}

/** Anota de cuándo es la ubicación de la alerta. Aparte: si falla, la alerta ya quedó guardada. */
export async function anotarHora(
  db: D1Database,
  tabla: 'emergencias_viaje' | 'incidentes_repartidor',
  id: string,
  en: string | null,
): Promise<void> {
  if (!en) return;
  try {
    await db
      .prepare(
        tabla === 'emergencias_viaje'
          ? 'UPDATE emergencias_viaje SET ubicacion_en = ? WHERE id = ?'
          : 'UPDATE incidentes_repartidor SET ubicacion_en = ? WHERE id = ?',
      )
      .bind(en, id)
      .run();
  } catch (e) {
    console.error('emergencia: la hora de la ubicación', e);
  }
}

/** Segundos desde una hora de la base («AAAA-MM-DD HH:MM:SS», UTC). */
export function edadDe(en: string | null | undefined, ahora = Date.now()): number | null {
  if (!en) return null;
  const ms = Date.parse(/Z$/i.test(en) ? en : `${en.replace(' ', 'T')}Z`);
  return Number.isFinite(ms) ? Math.max(0, Math.round((ahora - ms) / 1000)) : null;
}

/** La hora de la lectura como la guarda la base. */
export const horaDeLectura = (edadS: number | null, ahora = Date.now()): string | null =>
  edadS == null
    ? null
    : new Date(ahora - edadS * 1000).toISOString().slice(0, 19).replace('T', ' ');

const punto = (lat: unknown, lng: unknown, edadS: number | null): Punto | null =>
  lat == null || lng == null ? null : { lat: Number(lat), lng: Number(lng), edadS };

/** La ubicación que se dice en el aviso: la de mejor hora, sin callar la otra si hay duda. */
export function elegirLugar(
  enviada: UbicacionEnviada,
  guardada: UbicacionGuardada | null,
  rol: Dueno,
  ahora = Date.now(),
): LugarPanico {
  return { ...lugarDe(enviada, guardada, rol, ahora), de: rol };
}

function lugarDe(
  enviada: UbicacionEnviada,
  guardada: UbicacionGuardada | null,
  rol: Dueno,
  ahora: number,
): Omit<LugarPanico, 'de'> {
  const nada = { lat: null, lng: null, edadS: null };
  const e = punto(enviada.lat, enviada.lng, enviada.edadS ?? null);
  const g = guardada ? punto(guardada.lat, guardada.lng, edadDe(guardada.en, ahora)) : null;
  if (rol === 'pasajero') {
    if (!e)
      return g
        ? { ...g, ...(guardada?.destino ? { delDestino: true } : { deConductor: true }) }
        : nada;
    const reciente = e.edadS != null && e.edadS <= RECIENTE_S;
    return g && !reciente && !guardada?.destino ? { ...e, otra: { ...g, origen: 'conductor' } } : e;
  }
  if (!e || !g) return e ?? g ?? nada;
  // Las dos son de la misma persona.
  if (g.edadS == null) return e;
  if (e.edadS != null) return g.edadS < e.edadS ? g : e;
  if (metrosEntre(e, g) <= MISMO_SITIO_M) return { ...e, edadS: g.edadS };
  return g.edadS <= MEJOR_CON_HORA_S
    ? { ...g, otra: { ...e, origen: 'telefono' } }
    : { ...e, otra: { ...g, origen: 'servidor' } };
}

/** «hace 12 min», «hace 3 h», «hace 2 días» o «hora desconocida». */
export function textoEdad(edadS: number | null | undefined, i: Idioma = 'es'): string {
  const en = i === 'en';
  if (edadS == null) return en ? 'time unknown' : 'hora desconocida';
  if (edadS < 60) return en ? 'less than 1 min ago' : 'hace menos de 1 min';
  const min = Math.floor(edadS / 60);
  if (min < 60) return en ? `${min} min ago` : `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 48) return en ? `${h} h ago` : `hace ${h} h`;
  const d = Math.floor(h / 24);
  return en ? `${d} days ago` : `hace ${d} días`;
}

const enlace = (p: { lat: number; lng: number }) =>
  `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;

const duenoEn = (d: Dueno) =>
  d === 'pasajero' ? 'passenger' : d === 'conductor' ? 'driver' : 'courier';

/**
 * De quién es la ubicación, de cuándo, si no es reciente y, al final, el enlace del mapa: los recortes
 * de los SMS conservan lo que va antes del enlace.
 */
export function textoLugar(l: LugarPanico, i: Idioma = 'es'): string {
  const en = i === 'en';
  if (l.lat == null || l.lng == null) {
    if (l.de === 'pasajero')
      return en
        ? 'no location: the passenger’s did not arrive and there is none from the driver'
        : 'sin ubicación: no llegó la del pasajero ni hay una del conductor';
    return en
      ? `no location: the ${duenoEn(l.de)}’s did not arrive`
      : `sin ubicación: no llegó la del ${l.de}`;
  }
  if (l.delDestino) {
    const hace = l.edadS == null ? '' : ` ${textoEdad(l.edadS, i)}`;
    return `${
      en
        ? `destination of the ride, which already ended${hace}, the passenger’s location did not arrive`
        : `destino del viaje, que ya terminó${hace}, la ubicación del pasajero no llegó`
    }: ${enlace({ lat: l.lat, lng: l.lng })}`;
  }
  const de = l.deConductor ? 'conductor' : l.de;
  const partes = [
    en ? `${duenoEn(de)}’s location` : `ubicación del ${de}`,
    textoEdad(l.edadS, i),
    ...(l.edadS != null && l.edadS > NO_RECIENTE_S ? [en ? 'not recent' : 'no es reciente'] : []),
    ...(l.deConductor ? [en ? 'the passenger’s did not arrive' : 'la del pasajero no llegó'] : []),
  ];
  return `${partes.join(', ')}: ${enlace({ lat: l.lat, lng: l.lng })}`;
}

const OTRA = {
  es: {
    conductor: 'Ubicación del conductor',
    servidor: 'La última que tenía Divoox',
    telefono: 'La que mandó el teléfono',
  },
  en: {
    conductor: 'Driver’s location',
    servidor: 'The last one Divoox had',
    telefono: 'The one the phone sent',
  },
};
/** La segunda ubicación, o vacío. */
export function textoOtra(l: LugarPanico, i: Idioma = 'es'): string {
  if (!l.otra) return '';
  const t = i === 'en' ? OTRA.en : OTRA.es;
  const nombre =
    l.otra.origen === 'conductor'
      ? t.conductor
      : l.otra.origen === 'servidor'
        ? t.servidor
        : t.telefono;
  return `${nombre}, ${textoEdad(l.otra.edadS, i)}: ${enlace(l.otra)}`;
}

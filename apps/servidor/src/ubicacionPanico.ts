import { metrosEntre } from '@tumbite/compartido';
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
export type UbicacionGuardada = { lat: number | null; lng: number | null; en: string | null };

type Punto = { lat: number; lng: number; edadS: number | null };
export type LugarPanico = {
  lat: number | null;
  lng: number | null;
  /** Segundos que tiene; null = hora desconocida. */
  edadS: number | null;
  /** Es la del conductor del viaje, no la de quien pidió ayuda. */
  deConductor?: boolean;
  /** Una segunda, cuando la primera no es de este momento. */
  otra?: Punto & { origen: 'conductor' | 'servidor' | 'telefono' };
};

export const SIN_LUGAR: LugarPanico = { lat: null, lng: null, edadS: null };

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
  rol: 'pasajero' | 'conductor' | 'repartidor',
  ahora = Date.now(),
): LugarPanico {
  const e = punto(enviada.lat, enviada.lng, enviada.edadS ?? null);
  const g = guardada ? punto(guardada.lat, guardada.lng, edadDe(guardada.en, ahora)) : null;
  if (rol === 'pasajero') {
    if (!e) return g ? { ...g, deConductor: true } : SIN_LUGAR;
    const reciente = e.edadS != null && e.edadS <= RECIENTE_S;
    return g && !reciente ? { ...e, otra: { ...g, origen: 'conductor' } } : e;
  }
  if (!e || !g) return e ?? g ?? SIN_LUGAR;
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

/** El enlace del mapa con su antigüedad (y de quién es, si no es de quien pidió ayuda). */
export function textoLugar(l: LugarPanico, i: Idioma = 'es'): string {
  if (l.lat == null || l.lng == null)
    return i === 'en'
      ? 'no location (they did not share GPS)'
      : 'sin ubicación (no compartió el GPS)';
  const de = l.deConductor
    ? i === 'en'
      ? 'driver’s location, '
      : 'ubicación del conductor, '
    : '';
  return `${enlace({ lat: l.lat, lng: l.lng })} (${de}${textoEdad(l.edadS, i)})`;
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

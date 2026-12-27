import { ciudadBloqueadaASecas, lugarBloqueado, busquedaBloqueada } from './geobloqueo';

/**
 * C-DATOS-FUERA-DE-LA-CONSULTA (25 dic 2026, todos los países): lo que la persona le dice al buscador
 * de la portada (dónde está y la dirección que escribió) pasa a la app web por el almacenamiento de
 * la sesión del navegador, no por la dirección de la página. La página de la app se mide, y lo que va
 * después del «?» viaja en la medición. El almacenamiento de sesión es del mismo sitio, no sale del
 * navegador y se borra al cerrar la pestaña.
 */
export const LLAVE_LLEGADA_PORTADA = 'divoox.llegada';

/** Los nombres con los que esos datos viajaban antes en la consulta (enlaces viejos). */
export const PARAMETROS_DE_LLEGADA = ['lat', 'lng', 'direccion'] as const;

export interface LlegadaPortada {
  lat?: number;
  lng?: number;
  direccion?: string;
}

/** Lo mínimo del almacenamiento de sesión del navegador (`sessionStorage`). */
export interface AlmacenDeSesion {
  getItem(llave: string): string | null;
  setItem(llave: string, valor: string): void;
  removeItem(llave: string): void;
}

const DIRECCION_MAX = 200;

/**
 * C-LUGARES-SANCIONADOS (27 dic 2026): ¿lo que trae el enlace (`/app/?direccion=cuba`) es un lugar donde
 * Divoox no puede prestar servicio? Se descarta entero y la app lo dice.
 */
export function llegadaBloqueada(x: unknown): boolean {
  if (!x || typeof x !== 'object') return false;
  const d = x as { lat?: unknown; lng?: unknown; direccion?: unknown };
  const direccion = typeof d.direccion === 'string' ? d.direccion : '';
  return Boolean(
    lugarBloqueado({ direccion, lat: d.lat, lng: d.lng }) ??
    busquedaBloqueada(direccion) ??
    ciudadBloqueadaASecas(direccion),
  );
}

/** Deja solo lo que sirve: un punto real del mapa y una dirección corta. Lo demás se descarta. */
export function limpiarLlegada(x: unknown): LlegadaPortada | null {
  if (!x || typeof x !== 'object' || llegadaBloqueada(x)) return null;
  const d = x as Record<string, unknown>;
  const salida: LlegadaPortada = {};
  const lat = typeof d.lat === 'string' && d.lat.trim() ? Number(d.lat) : d.lat;
  const lng = typeof d.lng === 'string' && d.lng.trim() ? Number(d.lng) : d.lng;
  if (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  ) {
    salida.lat = lat;
    salida.lng = lng;
  }
  if (typeof d.direccion === 'string' && d.direccion.trim())
    salida.direccion = d.direccion.trim().slice(0, DIRECCION_MAX);
  return salida.lat !== undefined || salida.direccion ? salida : null;
}

function leer(almacen: AlmacenDeSesion | null | undefined): LlegadaPortada | null {
  try {
    const crudo = almacen?.getItem(LLAVE_LLEGADA_PORTADA);
    return crudo ? limpiarLlegada(JSON.parse(crudo)) : null;
  } catch {
    return null;
  }
}

function escribir(almacen: AlmacenDeSesion, datos: LlegadaPortada | null): void {
  if (datos) almacen.setItem(LLAVE_LLEGADA_PORTADA, JSON.stringify(datos));
  else almacen.removeItem(LLAVE_LLEGADA_PORTADA);
}

/**
 * La portada guarda lo que le dijo la persona. Devuelve `false` si el navegador no deja guardar
 * (modo privado estricto): entonces quien llama decide cómo seguir.
 */
export function guardarLlegadaPortada(
  almacen: AlmacenDeSesion | null | undefined,
  datos: LlegadaPortada,
): boolean {
  const limpio = limpiarLlegada(datos);
  if (!almacen || !limpio) return false;
  try {
    escribir(almacen, limpio);
    return leer(almacen) !== null;
  } catch {
    return false;
  }
}

/** La app toma el punto UNA vez (después ya es su ubicación guardada) y deja la dirección. */
export function tomarPuntoDeLlegada(
  almacen: AlmacenDeSesion | null | undefined,
): { lat: number; lng: number } | null {
  const d = leer(almacen);
  if (!almacen || !d || d.lat === undefined || d.lng === undefined) return null;
  try {
    escribir(almacen, d.direccion ? { direccion: d.direccion } : null);
  } catch {
    /* si no deja borrar, se acaba con la pestaña */
  }
  return { lat: d.lat, lng: d.lng };
}

/** El carrito toma la dirección escrita UNA vez y la quita. */
export function tomarDireccionDeLlegada(
  almacen: AlmacenDeSesion | null | undefined,
): string | null {
  const d = leer(almacen);
  if (!almacen || !d?.direccion) return null;
  try {
    escribir(almacen, d.lat !== undefined ? { lat: d.lat, lng: d.lng } : null);
  } catch {
    /* si no deja borrar, se acaba con la pestaña */
  }
  return d.direccion;
}

/** El almacenamiento de sesión de este navegador, o `null` fuera de un navegador o si está cerrado. */
export function almacenDeSesion(): AlmacenDeSesion | null {
  try {
    const s = (globalThis as { sessionStorage?: AlmacenDeSesion }).sessionStorage;
    return s && typeof s.getItem === 'function' ? s : null;
  } catch {
    return null;
  }
}

/** La dirección de una página sin los datos de la llegada (para limpiar la barra del navegador). */
export function sinDatosDeLlegada(url: string): string {
  const u = new URL(url, 'https://divoox.com');
  for (const p of PARAMETROS_DE_LLEGADA) u.searchParams.delete(p);
  return `${u.pathname}${u.search}${u.hash}`;
}

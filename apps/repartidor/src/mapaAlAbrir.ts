/**
 * C-MAPA-AL-ABRIR (17 dic 2026, todos los países; pedido de los conductores de El Vigía, sin buen
 * internet): el mapa del inicio aparece EN EL ACTO, como en DiDi o inDrive, con el último lugar donde
 * estuvo el conductor, y no queda un hueco gris hasta que el GPS da una lectura nueva (que podía
 * tardar hasta 15 s y mucho más sin internet, porque el GPS en frío usa datos de ayuda de la red).
 *
 * Es SOLO para dibujar el mapa: nada que decida (zona, ofertas, «ya llegué», distancias) usa este
 * punto; esas cosas siguen leyendo la ubicación de verdad. Sin React ni Expo, para probarla en node.
 */
export type Punto = { lat: number; lng: number };
export type PuntoGuardado = Punto & { en: number };

export const LLAVE_ULTIMA_POSICION = 'divoox.driver.ultima-posicion';
/** No se vuelve a guardar si pasó menos de este tiempo y se movió menos de MOVIMIENTO_M. */
export const GUARDAR_CADA_MS = 60_000;
export const MOVIMIENTO_M = 200;
/** Una posición guardada más vieja que esto ya no sirve para abrir el mapa. */
export const VIGENCIA_MS = 30 * 24 * 3600_000;

const metros = (a: Punto, b: Punto) => {
  const R = 6_371_000;
  const rad = (g: number) => (g * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
};

type Almacen = {
  leer: (k: string) => Promise<string | null> | string | null;
  guardar: (k: string, v: string) => Promise<void> | void;
};

const valido = (p: unknown): p is PuntoGuardado => {
  const x = p as Partial<PuntoGuardado> | null;
  return (
    !!x &&
    Number.isFinite(x.lat) &&
    Number.isFinite(x.lng) &&
    Number.isFinite(x.en) &&
    Math.abs(x.lat as number) <= 90 &&
    Math.abs(x.lng as number) <= 180
  );
};

/** La última posición guardada (o null si no hay, está dañada o ya es muy vieja). */
export async function leerUltimaPosicion(
  almacen: Pick<Almacen, 'leer'>,
  ahora = Date.now(),
): Promise<PuntoGuardado | null> {
  try {
    const texto = await almacen.leer(LLAVE_ULTIMA_POSICION);
    if (!texto) return null;
    const p: unknown = JSON.parse(texto);
    return valido(p) && ahora - p.en <= VIGENCIA_MS ? p : null;
  } catch {
    return null;
  }
}

/** ¿Toca guardar esta posición? Cada minuto como mucho, o si se movió más de 200 m. */
export function tocaGuardar(
  ultima: PuntoGuardado | null,
  actual: Punto,
  ahora = Date.now(),
): boolean {
  if (!ultima) return true;
  const movido = metros(ultima, actual);
  // Se movió bastante, o pasó el minuto y se movió algo (quieto no se escribe).
  return movido >= MOVIMIENTO_M || (ahora - ultima.en >= GUARDAR_CADA_MS && movido >= 20);
}

/** Guarda la posición si toca. Nunca lanza: un almacén lleno no puede romper el inicio. */
export async function guardarUltimaPosicion(
  almacen: Almacen,
  actual: Punto,
  ultima: PuntoGuardado | null,
  ahora = Date.now(),
): Promise<PuntoGuardado | null> {
  if (!tocaGuardar(ultima, actual, ahora)) return ultima;
  const nueva = { lat: actual.lat, lng: actual.lng, en: ahora };
  try {
    await almacen.guardar(LLAVE_ULTIMA_POSICION, JSON.stringify(nueva));
    return nueva;
  } catch {
    return ultima;
  }
}

/**
 * Dónde abrir el mapa: la lectura de verdad si ya hay; si no, la última conocida del sistema (el
 * GPS la tiene al instante), y si no, la que guardó la app. Nunca una ciudad fija.
 */
export function centroAlAbrir(o: {
  aqui: Punto | null;
  sistema: Punto | null;
  guardada: Punto | null;
}): Punto | null {
  return o.aqui ?? o.sistema ?? o.guardada ?? null;
}

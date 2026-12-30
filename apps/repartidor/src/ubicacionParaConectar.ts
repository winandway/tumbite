/**
 * C-UBICACION-AL-CONECTAR (18 nov 2026, todos los países): la ubicación para conectarse. Como Uber
 * Driver y Dasher, «Conectarme» no espera a una lectura nueva del GPS si ya hay una reciente; si no,
 * espera como mucho `topeMs` y después usa la última conocida del sistema (con su propio tope). El
 * robot de Android vio «Buscando tu ubicación…» unos 3 minutos en el primer arranque. Sin React ni
 * Expo, para probarla en node.
 */
type Lectura = {
  coords: { latitude: number; longitude: number; accuracy?: number | null };
  timestamp?: number;
  mocked?: boolean;
};

export const VIGENCIA_LECTURA_MS = 60_000;
/** El reloj del teléfono puede ir un poco por detrás del GPS: hasta aquí la lectura es de ahora. */
export const ADELANTO_TOLERADO_MS = 5_000;
export const TOPE_GPS_MS = 10_000;
export const TOPE_ULTIMA_MS = 3_000;

/** C-UBICACION-DEL-PASO. La lectura conserva su identidad al reintentar o al pasar al motor de fondo. */
export function ubicacionPuntual(
  l: Lectura | null,
  viajeId: string | null,
  enviadaEn = Date.now(),
) {
  if (!l || l.timestamp == null || !Number.isFinite(l.timestamp)) return null;
  const { latitude: lat, longitude: lng, accuracy } = l.coords;
  const leidaEn = Math.round(l.timestamp);
  const edadMs = Math.max(0, enviadaEn - leidaEn);
  if (
    !Number.isSafeInteger(leidaEn) ||
    leidaEn <= 0 ||
    l.timestamp > enviadaEn + ADELANTO_TOLERADO_MS ||
    edadMs >= VIGENCIA_LECTURA_MS ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180 ||
    (accuracy != null && (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > 100_000))
  )
    return null;
  return {
    lat,
    lng,
    precision: accuracy ?? null,
    simulada: l.mocked === true,
    leidaEn,
    enviadaEn,
    edadMs,
    ...(viajeId ? { viajeId } : {}),
  };
}

const conTope = <T>(p: Promise<T>, ms: number): Promise<T | null> =>
  Promise.race([
    p.catch(() => null),
    new Promise<null>((r) => {
      setTimeout(() => r(null), ms);
    }),
  ]);

export async function ubicacionParaConectar(o: {
  reciente: (Lectura & { recibidaEn?: number }) | null;
  ahora: number;
  reloj?: () => number;
  leer: () => Promise<Lectura | null>;
  ultimaConocida: () => Promise<Lectura | null>;
}): Promise<{ lat: number; lng: number; edadMs: number; lectura: Lectura } | null> {
  const punto = (l: Lectura | null, ahora: number) => {
    if (!l || l.mocked || !Number.isFinite(l.timestamp) || !l.timestamp) return null;
    const { latitude: lat, longitude: lng, accuracy } = l.coords;
    const edadMs = Math.round(ahora - l.timestamp);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180 ||
      edadMs < -ADELANTO_TOLERADO_MS ||
      edadMs >= VIGENCIA_LECTURA_MS ||
      (accuracy != null && (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > 100))
    )
      return null;
    return { lat, lng, edadMs: Math.max(0, edadMs), lectura: l };
  };
  const reciente = punto(o.reciente, o.ahora);
  if (reciente) return reciente;
  const reloj = o.reloj ?? Date.now;
  const nueva = punto(await conTope(o.leer(), TOPE_GPS_MS), reloj());
  if (nueva) return nueva;
  return punto(await conTope(o.ultimaConocida(), TOPE_ULTIMA_MS), reloj());
}

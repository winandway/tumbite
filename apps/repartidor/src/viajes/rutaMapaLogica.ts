/**
 * C-RUTA-AL-PASAJERO (17 dic 2026, todos los países; sobre el mapa de Google: Android siempre, iPhone
 * solo con su llave, C-MAPA-GOOGLE-EN-IPHONE): la lógica, sin React ni Expo, de la línea
 * por las calles que Driver dibuja al aceptar un viaje. El servidor da la línea de la etapa en que va
 * (`/datos/conductor/operaciones/:id/ruta-mapa`); aquí se decodifica y se decide CUÁNDO volver a pedirla,
 * porque cada consulta cuesta megas y dinero: una vez por etapa, y otra solo si se salió de la ruta.
 */
export type Punto = { lat: number; lng: number };

/** Decodifica una «encoded polyline» de Google (precisión 5) a puntos. Texto dañado: lista vacía. */
export function decodificarPolilinea(texto: string): Punto[] {
  const puntos: Punto[] = [];
  let i = 0;
  let lat = 0;
  let lng = 0;
  const siguiente = (): number | null => {
    let resultado = 0;
    let desplazar = 0;
    let b: number;
    do {
      if (i >= texto.length) return null;
      b = texto.charCodeAt(i++) - 63;
      if (b < 0 || b > 63) return null;
      resultado |= (b & 0x1f) << desplazar;
      desplazar += 5;
    } while (b >= 0x20);
    return resultado & 1 ? ~(resultado >> 1) : resultado >> 1;
  };
  while (i < texto.length) {
    const dLat = siguiente();
    const dLng = siguiente();
    if (dLat === null || dLng === null) return [];
    lat += dLat;
    lng += dLng;
    const p = { lat: lat / 1e5, lng: lng / 1e5 };
    if (Math.abs(p.lat) > 90 || Math.abs(p.lng) > 180) return [];
    puntos.push(p);
  }
  return puntos;
}

const metrosEntre = (a: Punto, b: Punto) => {
  const R = 6_371_000;
  const rad = (g: number) => (g * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
};

/** Distancia (m) de un punto a la línea: la menor a sus tramos (plano local, bien para cientos de m). */
export function distanciaALinea(p: Punto, linea: readonly Punto[]): number {
  if (linea.length === 0) return Infinity;
  if (linea.length === 1) return metrosEntre(p, linea[0]!);
  const kx = Math.cos((p.lat * Math.PI) / 180);
  let mejor = Infinity;
  let a = linea[0]!;
  for (const b of linea.slice(1)) {
    const ax = (a.lng - p.lng) * kx;
    const ay = a.lat - p.lat;
    const bx = (b.lng - p.lng) * kx;
    const by = b.lat - p.lat;
    const dx = bx - ax;
    const dy = by - ay;
    const largo = dx * dx + dy * dy;
    const t = largo === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / largo));
    const px = ax + t * dx;
    const py = ay + t * dy;
    const grados = Math.sqrt(px * px + py * py);
    mejor = Math.min(mejor, grados * 111_320);
    a = b;
  }
  return mejor;
}

/** Más lejos que esto de la línea cuenta como «se salió de la ruta». */
export const SALIDA_DE_RUTA_M = 150;
/** Entre una consulta y la siguiente de la misma etapa: nunca antes de esto. */
export const ESPERA_REPEDIR_MS = 90_000;
/** Si la consulta no trajo línea (sin señal, sin tope), se reintenta pasado esto, hasta 3 veces. */
export const ESPERA_REINTENTO_MS = 60_000;
export const REINTENTOS_MAXIMOS = 3;

export type EstadoRuta = {
  /** La etapa de la última consulta (`id|etapa`). */
  clave: string | null;
  linea: readonly Punto[] | null;
  pedidaEn: number;
  /** Consultas seguidas que no trajeron línea. */
  fallos: number;
};

export const RUTA_VACIA: EstadoRuta = { clave: null, linea: null, pedidaEn: 0, fallos: 0 };

/** La etapa en que va el conductor: igual que el servidor (recogida, parada que toca, destino). */
export function claveDeEtapa(
  viajeId: string,
  estado: string,
  indiceParada: number,
  hayParadas: boolean,
): string {
  if (estado !== 'en_curso') return `${viajeId}|recogida`;
  return `${viajeId}|${hayParadas && indiceParada >= 0 ? `parada${indiceParada}` : 'destino'}`;
}

/** ¿Toca pedir la línea ahora? Una vez por etapa; después, solo si se salió de la ruta o falló. */
export function debePedirRuta(o: {
  /** ¿El mapa de este teléfono es el de Google? (Android siempre; iPhone solo con su llave). */
  mapaDeGoogle: boolean;
  yo: Punto | null;
  clave: string;
  estado: EstadoRuta;
  ahora: number;
}): boolean {
  // Solo el mapa de Google: la ruta de Google no se dibuja sobre el mapa de Apple ni de OSM.
  if (!o.mapaDeGoogle || !o.yo) return false;
  const e = o.estado;
  if (e.clave !== o.clave) return true;
  const desde = o.ahora - e.pedidaEn;
  if (!e.linea) return e.fallos < REINTENTOS_MAXIMOS && desde >= ESPERA_REINTENTO_MS;
  return desde >= ESPERA_REPEDIR_MS && distanciaALinea(o.yo, e.linea) > SALIDA_DE_RUTA_M;
}

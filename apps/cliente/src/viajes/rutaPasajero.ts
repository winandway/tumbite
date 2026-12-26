import { distanciaKm } from '@tumbite/compartido';

/**
 * C-MAPA-DEL-PASAJERO (26 dic 2026, Richard tras su prueba de Carro en Novi; todos los países). El
 * pasajero veía una raya punteada recta entre los pines, y además apuntaba al destino aunque el
 * conductor viniera a buscarlo. Aquí vive la decisión, sin pantalla (se prueba sola):
 *  - la línea es la REAL por las calles que manda el servidor, o ninguna: nunca una recta que parezca ruta;
 *  - se borra lo ya recorrido, y si el carro se salió de la línea se oculta hasta el cálculo siguiente;
 *  - solo sobre el mapa de Google (sus términos): en iPhone, mientras el mapa sea el de Apple, no se pinta;
 *  - el carro va ENCAJADO sobre la línea (el GPS lo pone unos metros al lado de la calle);
 *  - la marca del conductor sigue siendo el isotipo (C-MAPA-ISOTIPO): no se cambia por otro dibujo;
 *  - la cámara respeta a la persona: si movió el mapa, no se le vuelve a encuadrar hasta que lo pida.
 * Ficha: docs/investigaciones-rea/2026-12-26-mapa-del-pasajero-en-viaje.md.
 */
export type Punto = { lat: number; lng: number };

/** Más lejos que esto de la línea, el carro va por otro lado: la línea se oculta. */
export const SALIDA_DE_LINEA_M = 150;

const metros = (a: Punto, b: Punto) => distanciaKm(a, b) * 1000;

/** El punto del tramo a-b más cercano a p (en un plano local: alcanza para unos cientos de metros). */
function proyectar(p: Punto, a: Punto, b: Punto): Punto {
  const kx = Math.cos((p.lat * Math.PI) / 180);
  const ax = (a.lng - p.lng) * kx;
  const ay = a.lat - p.lat;
  const bx = (b.lng - p.lng) * kx;
  const by = b.lat - p.lat;
  const dx = bx - ax;
  const dy = by - ay;
  const largo = dx * dx + dy * dy;
  const t = largo === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / largo));
  return { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t };
}

/**
 * La parte de la línea que falta por recorrer, empezando en el carro. Null si no hay línea, si el carro
 * no se sabe dónde está o si se salió de la línea.
 */
export function lineaPorDelante(
  linea: readonly Punto[] | null | undefined,
  carro: Punto | null | undefined,
): Punto[] | null {
  if (!linea || linea.length < 2 || !carro) return null;
  let mejor = { i: 0, punto: linea.at(0) as Punto, d: Infinity };
  linea.slice(0, -1).forEach((a, i) => {
    const punto = proyectar(carro, a, linea.at(i + 1) as Punto);
    const d = metros(carro, punto);
    if (d < mejor.d) mejor = { i, punto, d };
  });
  if (mejor.d > SALIDA_DE_LINEA_M) return null;
  return [mejor.punto, ...linea.slice(mejor.i + 1)];
}

/**
 * Lo que se pinta en el mapa del pasajero. `mapaDeGoogle` es falso en iPhone mientras el mapa sea el
 * de Apple: ahí no va la línea de Google. Sin señal del conductor tampoco (no se presenta como en vivo).
 */
export function lineaDelPasajero(o: {
  mapaDeGoogle: boolean;
  linea: readonly Punto[] | null | undefined;
  carro: Punto | null | undefined;
  sinSenal?: boolean;
}): Punto[] | null {
  if (!o.mapaDeGoogle || o.sinSenal) return null;
  return lineaPorDelante(o.linea, o.carro);
}

/**
 * Dónde se pinta el carro: encajado en el comienzo de la línea cuando hay línea (así no se ve al lado
 * de la calle ni cruzando casas); sin línea, donde dice el GPS.
 */
export function carroEnElMapa(
  carro: Punto | null | undefined,
  linea: readonly Punto[] | null,
): Punto | null {
  return linea?.[0] ?? carro ?? null;
}

/**
 * ¿Se encuadra la cámara ahora? Sí al abrir y cuando cambia la etapa (viene a buscarte, vas al
 * destino). Entre medias, solo si la persona no ha movido el mapa. «Volver a centrar» la suelta.
 */
export function debeEncuadrar(o: {
  etapa: string;
  etapaEncuadrada: string | null;
  laMovio: boolean;
}): boolean {
  if (o.etapaEncuadrada !== o.etapa) return true;
  return !o.laMovio;
}

/** ¿Hay que pedir la línea al servidor? Solo cuando la marca que trae el viaje cambió. */
export function debePedirLinea(
  marcaDelViaje: number | null | undefined,
  marcaTenida: number | null,
) {
  return marcaDelViaje != null && marcaDelViaje !== marcaTenida;
}

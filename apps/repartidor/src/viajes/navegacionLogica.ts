/**
 * C-VIAJE-MAPA-COMPLETO (20 dic 2026, Richard; todos los países, Driver): la lógica, sin React ni
 * Expo, de la pantalla del viaje con el mapa a pantalla completa, como Uber Driver. Sale de la línea
 * por las calles que ya da el servidor (C-RUTA-AL-PASAJERO): por dónde va el conductor en ella, qué
 * queda por recorrer, cuál es la próxima vuelta y hacia dónde mira el mapa. No pide nada a la red.
 */
export type Punto = { lat: number; lng: number };

const rad = (g: number) => (g * Math.PI) / 180;

function metrosEntre(a: Punto, b: Punto): number {
  const R = 6_371_000;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Rumbo de `a` a `b`, en grados desde el norte (0 a 360, en el sentido del reloj). */
export function rumboEntre(a: Punto, b: Punto): number {
  const y = Math.sin(rad(b.lng - a.lng)) * Math.cos(rad(b.lat));
  const x =
    Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) -
    Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lng - a.lng));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Largo de la línea, en metros. */
export function metrosDeLinea(linea: readonly Punto[]): number {
  let total = 0;
  for (let i = 1; i < linea.length; i++) total += metrosEntre(linea.at(i - 1)!, linea.at(i)!);
  return total;
}

/**
 * La línea que falta por recorrer: empieza en el punto de la línea más cercano al conductor y sigue
 * hasta el final. Lo que ya pasó no se dibuja. Sin conductor, la línea entera.
 */
export function recortarRuta(
  linea: readonly Punto[] | null | undefined,
  yo: Punto | null | undefined,
): Punto[] | null {
  if (!linea || linea.length < 2) return linea ? [...linea] : null;
  if (!yo) return [...linea];
  const kx = Math.cos(rad(yo.lat));
  let mejor = Infinity;
  let tramo = 0;
  let pie: Punto = linea.at(0)!;
  for (let i = 1; i < linea.length; i++) {
    const a = linea.at(i - 1)!;
    const b = linea.at(i)!;
    const ax = (a.lng - yo.lng) * kx;
    const ay = a.lat - yo.lat;
    const dx = (b.lng - a.lng) * kx;
    const dy = b.lat - a.lat;
    const largo = dx * dx + dy * dy;
    const t = largo === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / largo));
    const px = ax + t * dx;
    const py = ay + t * dy;
    const d = px * px + py * py;
    // Con empate gana el tramo más adelantado: en una esquina ya se va por la calle siguiente.
    if (d <= mejor) {
      mejor = d;
      tramo = i;
      pie = { lat: a.lat + t * (b.lat - a.lat), lng: a.lng + t * (b.lng - a.lng) };
    }
  }
  return [pie, ...linea.slice(tramo)];
}

/** Desde cuántos grados de cambio de rumbo se cuenta una vuelta (una curva de la misma calle, no). */
/**
 * C-VIAJE-MAPA-COMPLETO · La flecha de la próxima vuelta («gira a la derecha en 200 m») en el letrero.
 * APAGADA. Los términos de Google Maps Platform (3.2.3 d iv) prohíben armar navegación en tiempo real
 * parecida a la de Google Maps juntando su ruta, la ubicación y su mapa; para eso venden el Navigation
 * SDK. El riesgo es la llave del mapa, que también usa la app del cliente. Apagada, el letrero dice a
 * dónde va el conductor y cuánto falta, y «Navegar» abre su app de mapas para la guía paso a paso.
 * Solo se enciende con orden escrita de Richard (o al pasar al Navigation SDK).
 */
export const VUELTAS_EN_EL_LETRERO = false;

export const GRADOS_DE_VUELTA = 40;
/** A menos de esto del final ya se dice «llegaste». */
export const METROS_DE_LLEGADA = 40;
/** El rumbo de la calle se mide con este tramo antes y después de cada punto. */
const VENTANA_M = 28;

export type Maniobra = {
  tipo: 'izquierda' | 'derecha' | 'recto' | 'llegada';
  /** Metros hasta la vuelta (o hasta el final, si sigue recto o está llegando). */
  metros: number;
};

/** El punto que queda a `s` metros del inicio de la línea. */
function puntoEn(linea: readonly Punto[], s: number): Punto {
  let recorrido = 0;
  for (let i = 1; i < linea.length; i++) {
    const a = linea.at(i - 1)!;
    const b = linea.at(i)!;
    const tramo = metrosEntre(a, b);
    if (recorrido + tramo >= s && tramo > 0) {
      const t = (s - recorrido) / tramo;
      return { lat: a.lat + t * (b.lat - a.lat), lng: a.lng + t * (b.lng - a.lng) };
    }
    recorrido += tramo;
  }
  return linea.at(linea.length - 1)!;
}

/**
 * La próxima vuelta de la línea que falta (ya recortada con `recortarRuta`): se busca el primer
 * vértice donde la calle cambia de rumbo más de GRADOS_DE_VUELTA, midiendo el rumbo un tramo antes y
 * un tramo después (así una curva suave o un vértice torcido no cuenta).
 */
export function proximaManiobra(restante: readonly Punto[] | null | undefined): Maniobra | null {
  if (!restante || restante.length < 2) return null;
  const total = metrosDeLinea(restante);
  if (total <= METROS_DE_LLEGADA) return { tipo: 'llegada', metros: total };
  let s = 0;
  for (let i = 1; i < restante.length - 1; i++) {
    s += metrosEntre(restante.at(i - 1)!, restante.at(i)!);
    if (s < 6 || total - s < 6) continue;
    const antes = puntoEn(restante, Math.max(0, s - VENTANA_M));
    const despues = puntoEn(restante, Math.min(total, s + VENTANA_M));
    const aqui = restante.at(i)!;
    const giro = ((rumboEntre(aqui, despues) - rumboEntre(antes, aqui) + 540) % 360) - 180;
    if (Math.abs(giro) >= GRADOS_DE_VUELTA)
      return { tipo: giro > 0 ? 'derecha' : 'izquierda', metros: s };
  }
  return { tipo: 'recto', metros: total };
}

/**
 * C-MAPA-EN-3D (Richard, 20 dic 2026): manejando, el mapa va inclinado, con los edificios en
 * relieve, mirando hacia donde va el conductor. Grados de inclinación de la cámara.
 */
export const INCLINACION_MANEJANDO = 55;
/** Qué tan cerca se ve el mapa mientras espera carreras (C-ESPERA-EN-MAPA). */
export const ZOOM_ESPERANDO = 17;
/**
 * Qué tan cerca se ve mientras maneja en el viaje. C-MAPA-GOOGLE-AL-MANEJAR: 17 o más, que es desde
 * donde el mapa de Google levanta los edificios.
 */
export const ZOOM_MANEJANDO = 17;

/** Menos que esto entre dos lecturas no cuenta como movimiento (el GPS quieto «baila»). */
export const METROS_PARA_RUMBO = 6;

/**
 * Hacia dónde mira el conductor: si se movió, el rumbo de su movimiento; quieto, el de la línea que
 * sigue; sin nada de eso, el que traía.
 */
export function rumboDelConductor(o: {
  antes: Punto | null;
  ahora: Punto;
  linea: readonly Punto[] | null | undefined;
  rumboAnterior: number;
}): number {
  if (o.antes && metrosEntre(o.antes, o.ahora) >= METROS_PARA_RUMBO)
    return rumboEntre(o.antes, o.ahora);
  const l = o.linea;
  if (l && l.length >= 2) {
    const adelante = puntoEn(l, Math.min(metrosDeLinea(l), 25));
    if (metrosEntre(l.at(0)!, adelante) >= 3) return rumboEntre(l.at(0)!, adelante);
  }
  return o.rumboAnterior;
}

/**
 * El punto al que va el conductor en esta etapa y de qué tipo es. El mapa encuadra SOLO ese tramo:
 * yendo a recoger no se ve el destino; con el pasajero a bordo no se ve la recogida.
 */
export function encuadreDeEtapa(o: {
  estado: string;
  origen: Punto;
  destino: Punto;
  parada: Punto | null;
}): { punto: Punto; tipo: 'recogida' | 'parada' | 'destino' } {
  if (o.estado === 'en_curso')
    return o.parada ? { punto: o.parada, tipo: 'parada' } : { punto: o.destino, tipo: 'destino' };
  return { punto: o.origen, tipo: 'recogida' };
}

/**
 * «250 m» de 10 en 10; desde un kilómetro, «1,2 km» (en inglés, «1.2 km»). Con `millas`
 * (C-DISTANCIA-POR-PAIS: Estados Unidos, o el conductor que eligió millas): «400 ft» de 50 en 50 y,
 * desde una décima de milla, «1.1 mi».
 */
export function textoDistanciaNav(metros: number, idioma: string, millas = false): string {
  if (millas) {
    if (metros < 161) return `${Math.max(50, Math.round((metros * 3.28084) / 50) * 50)} ft`;
    const mi = (metros / 1609.344).toFixed(1);
    return `${idioma === 'en' ? mi : mi.replace('.', ',')} mi`;
  }
  if (metros >= 1000) {
    const km = (metros / 1000).toFixed(1);
    return `${idioma === 'en' ? km : km.replace('.', ',')} km`;
  }
  return `${Math.max(10, Math.round(metros / 10) * 10)} m`;
}

/** «7 min»: nunca menos de uno. */
export function textoMinutosNav(segundos: number): string {
  return `${Math.max(1, Math.ceil(segundos / 60))} min`;
}

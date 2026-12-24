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

/**
 * C-MAPA-CUADRA-AL-ACEPTAR (21 dic 2026, Richard en Novi: «cuando acepté la carrera el mapa no se
 * cuadró… tuve que tocar el centro para que se ubicara»). Quieto, el GPS repite la misma posición:
 * el rumbo se recalcula también cuando llega (o cambia) la línea, no solo cuando se mueve.
 */
export function hayQueRecalcularRumbo(
  antes: { p: Punto | null; ruta: unknown },
  yo: Punto | null,
  ruta: unknown,
): boolean {
  if (!yo) return false;
  return antes.p?.lat !== yo.lat || antes.p?.lng !== yo.lng || antes.ruta !== ruta;
}

/** Desde cuántos grados la cámara no mira hacia donde va el conductor. */
export const GRADOS_CAMARA_DESVIADA = 12;
/** Cuántas veces seguidas se corrige la cámara sola (después espera otro cambio). */
export const MAX_CORRECCIONES_CAMARA = 4;

/** C-MAPA-CUADRA-AL-ACEPTAR: ¿la cámara quedó mirando a otro lado que el conductor? */
export function camaraDesviada(headingCamara: number, rumbo: number): boolean {
  if (!Number.isFinite(headingCamara) || !Number.isFinite(rumbo)) return false;
  const d = Math.abs(((headingCamara - rumbo + 540) % 360) - 180);
  return d > GRADOS_CAMARA_DESVIADA;
}

/**
 * C-MAPA-COMO-GOOGLE (22 dic 2026, Richard tras manejar en Novi: «el mapa hace zoom, se estira,
 * alarga… Google lo hace»). El zoom de manejo, como un navegador: de cerca en recta y despacio, más
 * lejos cuanto más rápido (se ve lo que viene) y otra vez de cerca antes de cada giro y al llegar.
 * Valores de la ficha docs/investigaciones-rea/2026-12-22-mapa-de-manejo-como-google.md.
 */
export const ZOOM_RECTA_DESPACIO = 17.5;
export const ZOOM_CIUDAD = 17;
export const ZOOM_RAPIDO = 16;
export const ZOOM_AUTOPISTA = 15.5;
export const ZOOM_ANTES_DEL_GIRO = 18;
export const ZOOM_LLEGANDO_CERCA = 18.5;
/** A menos de esto del giro (o del punto), el mapa se acerca. */
export const METROS_ANTES_DEL_GIRO = 150;
/** A menos de esto del punto, todavía más cerca. */
export const METROS_LLEGANDO_CERCA = 60;

export function zoomDeManejo(o: {
  /** m/s del GPS (null sin dato). */
  velocidad: number | null | undefined;
  metrosAlGiro: number | null | undefined;
  metrosAlPunto: number | null | undefined;
}): number {
  const alPunto = o.metrosAlPunto ?? Infinity;
  if (alPunto <= METROS_LLEGANDO_CERCA) return ZOOM_LLEGANDO_CERCA;
  if (alPunto <= METROS_ANTES_DEL_GIRO || (o.metrosAlGiro ?? Infinity) <= METROS_ANTES_DEL_GIRO)
    return ZOOM_ANTES_DEL_GIRO;
  const kmh = (o.velocidad ?? 0) * 3.6;
  if (kmh >= 85) return ZOOM_AUTOPISTA;
  if (kmh >= 60) return ZOOM_RAPIDO;
  if (kmh >= 35) return ZOOM_CIUDAD;
  return ZOOM_RECTA_DESPACIO;
}

/** Menos que esto de diferencia no mueve el zoom (sin temblor entre lecturas). */
export const ZOOM_MINIMO_CAMBIO = 0.5;
/** Lo más que cambia el zoom en una lectura: se acerca o se aleja de a poco, nunca de golpe. */
export const ZOOM_PASO_MAXIMO = 0.75;

export function suavizarZoom(actual: number | null, objetivo: number): number {
  if (actual == null) return objetivo;
  const d = objetivo - actual;
  if (Math.abs(d) < ZOOM_MINIMO_CAMBIO) return actual;
  return actual + Math.sign(d) * Math.min(Math.abs(d), ZOOM_PASO_MAXIMO);
}

/** Grados de inclinación por debajo de los que la cámara se cuenta «plana». */
export const GRADOS_CAMARA_PLANA = 15;
/** Diferencia de zoom desde la que la cámara se cuenta «lejos de su sitio». */
export const ZOOM_CAMARA_DESVIADA = 1;

/**
 * C-MAPA-COMO-GOOGLE: en los videos de Novi la cámara quedaba plana y lejos aunque se le pedía
 * inclinada y de cerca. Se mira todo lo que dejó el mapa (rumbo, inclinación y zoom) y, si quedó fuera
 * de su sitio, se vuelve a poner. Google baja la inclinación máxima de lejos: unos grados menos no
 * cuentan.
 */
export function camaraFueraDeLugar(
  c: { heading: number; pitch: number; zoom?: number | null },
  quiere: { rumbo: number; inclinacion: number; zoom: number },
): boolean {
  if (camaraDesviada(c.heading, quiere.rumbo)) return true;
  if (Number.isFinite(c.pitch) && c.pitch < quiere.inclinacion - GRADOS_CAMARA_PLANA) return true;
  return (
    c.zoom != null &&
    Number.isFinite(c.zoom) &&
    Math.abs(c.zoom - quiere.zoom) > ZOOM_CAMARA_DESVIADA
  );
}

/**
 * C-MAPA-CUADRA-AL-ACEPTAR: en Android el primer giro de la cámara se pierde mientras el mapa termina
 * de cargar y de poner sus márgenes. Quieto, nada lo repetía y el mapa quedaba con el norte arriba y
 * la línea por detrás del carro. Se repite a estos milisegundos de tener el mapa (y de cambiar los
 * márgenes).
 */
export const MS_REPETIR_CAMARA = [700, 1800] as const;

/** Menos que esto entre dos lecturas no cuenta como movimiento (el GPS quieto «baila»). */
export const METROS_PARA_RUMBO = 6;
/** Cuántos metros de la línea se miran para saber hacia dónde va, parado. */
export const METROS_ADELANTE_RUMBO = 50;

/**
 * C-MAPA-SIGUE-AL-CONDUCTOR (21 dic 2026, Richard tras manejar con la app: «muy lento, se tuerce, se
 * desconecta») — todos los países. Desde esta velocidad (metros por segundo, unos 7 km/h) manda el
 * rumbo que da el GPS; más despacio el GPS «baila» y se usa el movimiento o la línea.
 */
export const VELOCIDAD_PARA_RUMBO_GPS = 2;

/**
 * Hacia dónde mira el conductor: rodando, el rumbo del GPS; si se movió, el de su movimiento; quieto,
 * el de la línea que sigue; sin nada de eso, el que traía.
 */
export function rumboDelConductor(o: {
  antes: Punto | null;
  ahora: Punto;
  linea: readonly Punto[] | null | undefined;
  rumboAnterior: number;
  /** Lo que dice el GPS del teléfono: grados desde el norte y metros por segundo. */
  rumboGps?: number | null;
  velocidad?: number | null;
}): number {
  if (
    o.rumboGps != null &&
    o.velocidad != null &&
    Number.isFinite(o.rumboGps) &&
    o.rumboGps >= 0 &&
    o.velocidad >= VELOCIDAD_PARA_RUMBO_GPS
  )
    return o.rumboGps % 360;
  // C-MAPA-CUADRA-AL-ACEPTAR: si el GPS dice que está parado (o casi), un salto entre dos lecturas es el
  // «temblor» del GPS, no movimiento: no gira el mapa (antes lo hacía girar a cualquier lado).
  const parado =
    o.velocidad != null && Number.isFinite(o.velocidad) && o.velocidad < VELOCIDAD_PARA_RUMBO_GPS;
  if (!parado && o.antes && metrosEntre(o.antes, o.ahora) >= METROS_PARA_RUMBO)
    return rumboEntre(o.antes, o.ahora);
  const l = o.linea;
  if (l && l.length >= 2) {
    // C-MAPA-CUADRA-AL-ACEPTAR: se mira 50 m adelante (no 25): un tramito corto al salir (la entrada de
    // un estacionamiento, el punto pegado a la calle) ya no tuerce el mapa.
    const adelante = puntoEn(l, Math.min(metrosDeLinea(l), METROS_ADELANTE_RUMBO));
    if (metrosEntre(l.at(0)!, adelante) >= 3) return rumboEntre(l.at(0)!, adelante);
  }
  return o.rumboAnterior;
}

/**
 * C-MAPA-SIGUE-AL-CONDUCTOR: cada cuánto pide la posición la app ABIERTA. Con un viaje, pedido o
 * ruta en curso, cada segundo (el mapa se mueve con el carro, como un navegador); esperando carreras,
 * cada pocos segundos (cuida la batería). Antes era cada diez segundos o treinta metros en los dos
 * casos: el mapa iba «a saltos». Lo que se MANDA al servidor no cambia (lo decide el modo de rastreo).
 */
export function ritmoGpsAlFrente(conTrabajo: boolean): {
  navegacion: boolean;
  cadaMs: number;
  cadaMetros: number;
} {
  return conTrabajo
    ? { navegacion: true, cadaMs: 1000, cadaMetros: 2 }
    : { navegacion: false, cadaMs: 4000, cadaMetros: 8 };
}

/** Cuánto tarda la cámara en llegar a cada lectura: lo mismo que tarda la siguiente en llegar. */
export const MS_CAMARA_SIGUIENDO = 1000;

/**
 * C-MAPA-VUELVE-A-SEGUIR (21 dic 2026, Richard: tocó el mapa, abrió Google Maps y al volver «la
 * aplicación iba muerta»: el mapa se había quedado donde aceptó la carrera). Si el conductor mueve
 * el mapa con el dedo, a estos segundos sin tocarlo el mapa vuelve solo a seguirlo. También vuelve al
 * regresar a la app y al cambiar de etapa. «Centrar» sigue ahí para no esperar.
 */
export const SEGUNDOS_PARA_VOLVER_A_SEGUIR = 6;

/** Milisegundos que faltan para volver a seguir (0 = ya). */
export function faltaParaVolverASeguir(ultimoToqueMs: number, ahoraMs: number): number {
  return Math.max(0, ultimoToqueMs + SEGUNDOS_PARA_VOLVER_A_SEGUIR * 1000 - ahoraMs);
}

/**
 * C-CONDUCTOR-ABAJO (21 dic 2026): como en Google Maps, el conductor va en la parte de abajo del
 * mapa libre, mirando hacia arriba, con más calle por delante que por detrás. 0 = arriba, 1 = abajo.
 */
export const ALTURA_DEL_CONDUCTOR = 0.7;

/**
 * Dónde queda el conductor y cuánto margen de arriba pedirle al mapa para que su centro caiga ahí.
 * `alto` es el alto total del mapa; `arriba` y `abajo`, lo que tapan el letrero y la hoja.
 */
export function lugarDelConductor(o: { alto: number; arriba: number; abajo: number }): {
  y: number;
  margenArriba: number;
} {
  const libre = Math.max(0, o.alto - o.arriba - o.abajo);
  return {
    y: Math.round(o.arriba + ALTURA_DEL_CONDUCTOR * libre),
    // El centro del mapa es el medio de lo que dejan libre los márgenes.
    margenArriba: Math.round(o.arriba + (2 * ALTURA_DEL_CONDUCTOR - 1) * libre),
  };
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
 * «250 m» de 10 en 10; desde un kilómetro, «1.2 km». Con `millas` (C-DISTANCIA-POR-PAIS: Estados
 * Unidos, o el conductor que eligió millas): «400 ft» de 50 en 50 y, desde una décima de milla,
 * «1.1 mi». C-DISTANCIA-UN-FORMATO (23 dic 2026): con punto en los dos idiomas, igual que la oferta,
 * el resto de la app, el servidor y el panel (antes, en español, el letrero ponía coma).
 */
export function textoDistanciaNav(metros: number, _idioma: string, millas = false): string {
  if (millas) {
    if (metros < 161) return `${Math.max(50, Math.round((metros * 3.28084) / 50) * 50)} ft`;
    return `${(metros / 1609.344).toFixed(1)} mi`;
  }
  if (metros >= 1000) return `${(metros / 1000).toFixed(1)} km`;
  return `${Math.max(10, Math.round(metros / 10) * 10)} m`;
}

/** «7 min»: nunca menos de uno. */
export function textoMinutosNav(segundos: number): string {
  return `${Math.max(1, Math.ceil(segundos / 60))} min`;
}

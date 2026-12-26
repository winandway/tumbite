/**
 * C-MAPA-EN-MARCO (26 dic 2026, hallazgo del revisor de calidad) — todos los países. El mapa de Google
 * le manda a Google la dirección completa de la página que lo carga (observado en la red: va en el
 * cuerpo de una llamada a maps.googleapis.com, y ninguna política de referente lo evita). En una
 * página que se abre con un código secreto, eso entregaba el código. Por eso el mapa de esas páginas
 * vive en un marco aparte, con una dirección fija y sin código; la página le pasa por mensajes qué
 * pintar. Esta es la dirección de ese marco y la forma de los mensajes.
 */
export const RUTA_MARCO_MAPA = '/map-frame';

type PuntoMarco = { lat: number; lng: number };

/** Lo que la página le pide pintar al marco (todo se puede mandar en un mensaje). */
export type DatosMapaEnMarco = {
  idioma: 'es' | 'en';
  centro: PuntoMarco;
  zoom?: number;
  alto: number;
  etiqueta: string;
  abierto?: boolean;
  deslizar?: boolean;
  conAjuste?: boolean;
  /** La página quiere saber el punto que queda bajo el pin fijo cuando la persona arrastra. */
  mueveCentro?: boolean;
  puntos: {
    id: string;
    lat: number;
    lng: number;
    color: string;
    radio?: number;
    etiqueta?: string;
    texto?: string;
    isotipo?: boolean;
    apagado?: boolean;
  }[];
  lineas?: {
    id: string;
    puntos: PuntoMarco[];
    color: string;
    punteada?: boolean;
    viva?: boolean;
  }[];
};

export type MensajeAlMarco = { divooxMapa: 'pintar'; datos: DatosMapaEnMarco };
export type MensajeDelMarco =
  | { divooxMapa: 'listo' }
  | { divooxMapa: 'centro'; punto: PuntoMarco }
  /** Cuánto mide lo que hay dentro del marco: la página lo ajusta (sin huecos en blanco). */
  | { divooxMapa: 'alto'; alto: number };

/**
 * ¿Este mensaje viene de quien debe? Solo de nuestro mismo sitio y de la ventana esperada (el marco
 * escucha a su página; la página, a su marco). Lo demás se ignora.
 */
export function mensajeDeConfianza(
  e: { origin: string; source: unknown },
  origenPropio: string,
  ventanaEsperada: unknown,
): boolean {
  return e.origin === origenPropio && ventanaEsperada != null && e.source === ventanaEsperada;
}

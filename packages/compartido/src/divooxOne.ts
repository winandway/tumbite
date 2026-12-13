/**
 * C-DIVOOX-ONE (13 dic 2026, roadmap aprobado por Richard) — todos los países, piloto en Ciudad Guayana.
 *
 * Divoox One es el asistente que pide el viaje por la persona: ella lo dice (nota de voz) o lo escribe,
 * el asistente prepara la tarjeta con el precio de la cotización del servidor, y SOLO el toque en
 * «Confirmar viaje» pide el viaje. Esta entrega es solo transporte (Moto y Carro).
 *
 * Las piezas que comparten el servidor y las apps viven aquí, en una sola pieza.
 */

/** Lo más que dura una nota de voz, en segundos. */
export const ONE_NOTA_MAX_S = 15;
/** Lo más largo que puede ser un mensaje escrito (o el texto de una nota). */
export const ONE_TEXTO_MAX = 300;
/** Turnos anteriores de la conversación que la app manda con cada mensaje (los más recientes). */
export const ONE_HISTORIAL_MAX = 8;
/**
 * C-DIVOOX-ONE-TOPE: tope de gasto de IA de Divoox One por día, en centavos de dólar. Fijo en código
 * (decisión de Richard, 13 dic 2026: 5 dólares por día). Ningún ajuste del panel lo sube.
 */
export const ONE_TOPE_CENTAVOS_DIA = 500;
/** Los servicios que pide Divoox One en esta entrega. La motocarga entra cuando esté en vivo. */
export const ONE_SERVICIOS = ['moto', 'carro'] as const;
export type OneServicio = (typeof ONE_SERVICIOS)[number];

export type OneCampo = 'origen' | 'destino';
export type OneOpcion = { id: string; texto: string; detalle?: string };
export type OnePunto = { nombre: string; lat: number; lng: number; direccion: string };

/** Lo que la app necesita para pintar la tarjeta del viaje. El precio sale SIEMPRE del servidor. */
export type OneTarjeta = {
  propuestaId: string;
  servicio: OneServicio;
  origen: OnePunto;
  destino: OnePunto;
  /** La cotización del servidor (la misma de la pantalla manual), sin su identificador. */
  cotizacion: Record<string, unknown>;
};

/** Lo que guarda la app de una pregunta con botones, para seguir al tocar uno. */
export type OnePendiente = { servicio: OneServicio; origen: string; destino: string };

export type OneRespuesta = {
  /** Lo que dice Divoox One: corto y al grano (también se lee en voz alta). */
  texto: string;
  tarjeta?: OneTarjeta;
  /** Hay dudas con un lugar: botones para tocar uno, sin volver a hablar. */
  botones?: { campo: OneCampo; opciones: OneOpcion[]; pendiente: OnePendiente };
  /** A la persona le falta guardar este lugar (se le pide una sola vez). */
  falta?: 'casa' | 'trabajo';
  /** Hay un viaje en curso: la app muestra su seguimiento. */
  viajeEnCurso?: { id: string };
  /** Divoox One no puede atender ahora: la app ofrece pedir a mano. */
  apagado?: 'tope' | 'ciudad' | 'sin_ia';
};

const llano = (x: string) =>
  x
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9ñ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const ARTICULOS = /^(mi|la|el|al|a|del|de|en|desde|hasta|my|the|to|from)\s+/;

/** El texto de un lugar sin artículos de adelante: «a mi casa» → «casa». */
export function lugarLlano(texto: string): string {
  let t = llano(texto);
  for (let i = 0; i < 3 && ARTICULOS.test(t); i++) t = t.replace(ARTICULOS, '');
  return t;
}

const AQUI = new Set([
  'aqui',
  'aca',
  'donde estoy',
  'ubicacion',
  'ubicacion actual',
  'here',
  'current location',
  'where i am',
]);

const ARTICULOS_ORIGINAL = /^(mi|la|el|al|a|del|de|en|desde|hasta|my|the|to|from)\s+/i;

/**
 * El lugar tal como lo dijo, sin los artículos de adelante, para buscarlo: «el centro» → «centro»
 * (la búsqueda de la ciudad no encuentra «el centro»). Conserva acentos y mayúsculas.
 */
export function lugarParaBuscar(texto: string): string {
  let t = texto.trim();
  for (let i = 0; i < 3 && ARTICULOS_ORIGINAL.test(t); i++) t = t.replace(ARTICULOS_ORIGINAL, '');
  return t.trim() || texto.trim();
}

/** ¿El lugar es «aquí» (donde está la persona ahora)? Vacío también cuenta como aquí. */
export const esAqui = (texto: string) => {
  const t = lugarLlano(texto);
  return t === '' || AQUI.has(t);
};

import type { Idioma } from './idiomas';

/**
 * C-TUTORIALES-VIDEO (13 dic 2026, Richard por Gerencia) — todos los países, cliente, Driver y web.
 *
 * Sus palabras: «hace falta que esos banners tengan un hipervínculo… lo que quiero poner allí es un
 * video… cómo pedir una moto, cómo pedir un producto… que sea un tutorial vertical, que abra
 * claramente y le explique todos los pasos de forma fácil, en segundos… que el video se pueda ver con
 * el internet de Venezuela… los tutoriales deberían tener una sección en Docs llamada Manual de
 * arranque».
 *
 * Una sola lista de tutoriales para todo: el servidor valida con ella, el panel la ofrece, las apps
 * abren el reproductor con ella y Docs arma la sección «Manual de arranque» (cada tutorial es su
 * propia guía, con los pasos escritos y las capturas). El VIDEO de cada idioma lo sube el equipo
 * desde el panel y vive en el almacén del sitio: un tutorial sin video sigue teniendo su guía
 * completa, pero ningún banner lleva a él hasta que el video de ese idioma existe.
 */

export type AppTutorial = 'cliente' | 'conductor';

/** Las pantallas a las que puede llevar un banner (además de los servicios), por app. */
export const PANTALLAS_BANNER: Record<AppTutorial, readonly string[]> = {
  cliente: ['billetera'],
  conductor: ['ganancias', 'billetera'],
};

/** Los servicios a los que puede llevar un banner o el botón final de un tutorial del cliente. */
export const SERVICIOS_TUTORIAL = ['moto', 'carro', 'comida', 'mercado', 'envios'] as const;

export type AccionTutorial =
  | { tipo: 'servicio'; valor: (typeof SERVICIOS_TUTORIAL)[number] }
  | { tipo: 'pantalla'; valor: string };

export type Tutorial = {
  /** Fijo y en inglés: es la dirección de su guía (/docs/starter/<id>) y la clave de su video. */
  id: string;
  app: AppTutorial;
  /** El botón del final del video lleva aquí (la acción que el tutorial enseña). */
  accion: AccionTutorial;
  titulo: Record<Idioma, string>;
  /** El texto del botón del final: corto, en primera persona («Pedir mi moto ahora»). */
  boton: Record<Idioma, string>;
};

/** La sección de Docs del «Manual de arranque». */
export const SECCION_TUTORIALES = 'starter';

export const TUTORIALES: readonly Tutorial[] = [
  {
    id: 'request-a-moto',
    app: 'cliente',
    accion: { tipo: 'servicio', valor: 'moto' },
    titulo: { es: 'Cómo pedir una moto', en: 'How to request a motorcycle ride' },
    boton: { es: 'Pedir mi moto ahora', en: 'Request my ride now' },
  },
  {
    id: 'order-a-product',
    app: 'cliente',
    accion: { tipo: 'servicio', valor: 'mercado' },
    titulo: { es: 'Cómo pedir un producto', en: 'How to order a product' },
    boton: { es: 'Ir a comprar', en: 'Start shopping' },
  },
  {
    id: 'driver-first-trip',
    app: 'conductor',
    accion: { tipo: 'pantalla', valor: 'inicio' },
    titulo: { es: 'Cómo recibir tu primer viaje', en: 'How to get your first trip' },
    boton: { es: 'Conectarme ahora', en: 'Go online now' },
  },
];

export const tutorialPorId = (id: string): Tutorial | null =>
  TUTORIALES.find((t) => t.id === id) ?? null;

/** La dirección de la guía del tutorial en Docs, en el idioma de la persona. */
export const guiaDelTutorial = (id: string, idioma: Idioma) =>
  `${idioma === 'es' ? '/es' : ''}/docs/${SECCION_TUTORIALES}/${id}`;

/**
 * El video de un tutorial: vertical, liviano y con subtítulos pegados (por si se ve sin sonido).
 * Meta: menos de 5 MB, 480 de ancho, de 30 a 45 segundos, con arranque rápido (el índice al comienzo:
 * empieza a verse sin bajarlo entero). Por encima de la meta el panel avisa; por encima del tope no
 * se acepta.
 */
export const VIDEO_TUTORIAL = {
  metaBytes: 5 * 1024 * 1024,
  maxBytes: 8 * 1024 * 1024,
  metaSegundos: 45,
  maxSegundos: 90,
  ancho: 480,
  /** La carátula (JPG, PNG o WebP) que se ve mientras el video carga. */
  maxPortadaBytes: 600 * 1024,
} as const;

/** Los destinos que un banner puede tener. Nunca un enlace libre a otro sitio. */
export const DESTINOS_BANNER = [
  'servicio',
  'restaurante',
  'tienda',
  'cupon',
  'video',
  'pantalla',
  'guia',
] as const;
export type TipoDestinoBanner = (typeof DESTINOS_BANNER)[number];

/** Lo que una app nueva sabe abrir además de lo de siempre (las viejas no lo piden: no les llega). */
export const DESTINOS_NUEVOS = ['video', 'pantalla', 'guia'] as const;

/** Una guía de Docs como destino: «seccion/guia», en minúsculas y con guiones. */
export const GUIA_DOCS = /^[a-z0-9-]{1,80}\/[a-z0-9-]{1,100}$/;

/** La dirección de una guía de Docs («seccion/guia») en el idioma de la persona. */
export const rutaGuiaDocs = (guia: string, idioma: Idioma) =>
  GUIA_DOCS.test(guia) ? `${idioma === 'es' ? '/es' : ''}/docs/${guia}` : null;

/** Solo páginas de Docs nuestras se abren dentro de la app (nunca otro sitio). */
export function rutaDocsSegura(ruta: string | undefined): string | null {
  if (!ruta) return null;
  const resto = ruta.startsWith('/es/docs/')
    ? ruta.slice(9)
    : ruta.startsWith('/docs/')
      ? ruta.slice(6)
      : null;
  if (resto === null) return null;
  const partes = resto.split('/');
  return partes.length <= 2 && partes.every((p) => /^[a-z0-9-]{1,100}$/.test(p)) ? ruta : null;
}

/** Cuenta de un tutorial: lo abrió o lo terminó (una escritura al abrir y una al terminar). */
export type EventoTutorial = 'abrio' | 'termino';

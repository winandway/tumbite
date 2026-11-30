import { optimizarRuta } from './flexOptimizar';

/**
 * C-FLEX-CLASIFICAR (30 nov 2026, roadmap punto 3, encargo de Gerencia por orden de Richard) — todos
 * los países. La clasificación entre el camión grande y las rutas, como el «stow» por ruta de las
 * estaciones de Amazon y la etiqueta PAL de UPS (ficha docs/investigaciones-rea/
 * 2026-11-30-clasificacion-lotes-grupos-subgrupos.md):
 *
 * - LOTE: lo que llega en un camión a una ciudad.
 * - GRUPO: un corredor de la ciudad. Se arma SOLO por la dirección, con el barrido por ángulo desde el
 *   centro de carga (algoritmo de barrido de Gillett y Miller, el mismo principio que Routific y
 *   Onfleet usan para zonas): se ordenan los paquetes por su rumbo y se corta donde hay un hueco
 *   grande de ángulo o donde el grupo se llena. Lo que queda fuera del radio va a «Fuera de zona».
 * - SUBGRUPO: un tramo SEGUIDO de la ruta ordenada del grupo (paradas 1–20 = A, 21–40 = B). Nunca se
 *   mezcla: es continuo y de un solo grupo.
 *
 * Pura y sin dependencias de base: corre igual en el servidor, el panel y las pruebas.
 */

export type PaqueteClasificable = {
  id: string;
  lat: number | null;
  lng: number | null;
};

export type OpcionesClasificar = {
  /** Radio desde el centro, en kilómetros (por defecto 32 km, unas 20 millas). */
  radioKm?: number;
  /** Paradas por subgrupo (por defecto 20). */
  porSubgrupo?: number;
  /** Paquetes como máximo en un grupo (por defecto 100: cinco subgrupos). */
  maxPorGrupo?: number;
  /** Hueco de rumbo, en grados, que separa dos corredores (por defecto 25°). */
  huecoGrados?: number;
};

export type SubgrupoArmado = { letra: string; paqueteIds: string[] };
export type GrupoArmado = {
  numero: number;
  codigo: string;
  color: string;
  /** Rumbo medio desde el centro (0 = norte, 90 = este). */
  rumboGrados: number;
  subgrupos: SubgrupoArmado[];
};
export type Clasificacion = {
  grupos: GrupoArmado[];
  /** Más lejos que el radio: se revisan a mano (otra ciudad u otro camión). */
  fueraDeZona: string[];
  /** Sin punto en el mapa: no se pueden clasificar hasta confirmar la ubicación. */
  sinUbicacion: string[];
};

export const RADIO_KM_CLASIFICAR = 32;
export const POR_SUBGRUPO = 20;
export const MAX_POR_GRUPO = 100;
export const HUECO_GRADOS = 25;

/**
 * Colores de los grupos: fuertes, distintos entre sí y legibles impresos. Sin morado (regla de marca).
 * Del grupo 9 en adelante se repite el color; el número grande es lo que manda.
 */
export const COLORES_GRUPO = [
  '#F20D20', // rojo
  '#1565C0', // azul
  '#2E7D32', // verde
  '#EF6C00', // naranja
  '#F9A825', // amarillo
  '#101010', // negro
  '#00838F', // turquesa
  '#6D4C41', // marrón
] as const;

export const NOMBRES_COLOR: Record<string, { es: string; en: string }> = {
  '#F20D20': { es: 'rojo', en: 'red' },
  '#1565C0': { es: 'azul', en: 'blue' },
  '#2E7D32': { es: 'verde', en: 'green' },
  '#EF6C00': { es: 'naranja', en: 'orange' },
  '#F9A825': { es: 'amarillo', en: 'yellow' },
  '#101010': { es: 'negro', en: 'black' },
  '#00838F': { es: 'turquesa', en: 'teal' },
  '#6D4C41': { es: 'marrón', en: 'brown' },
};

/** El nombre del color de un grupo, para decirlo en voz alta y en la pantalla. */
export function nombreColor(color: string, idioma: 'es' | 'en'): string {
  const n = new Map(Object.entries(NOMBRES_COLOR)).get(color);
  return n ? (idioma === 'en' ? n.en : n.es) : '';
}

export const colorDeGrupo = (numero: number): string =>
  COLORES_GRUPO[(numero - 1) % COLORES_GRUPO.length] ?? COLORES_GRUPO[0];

/** Letras de las bolsas: sin I ni O, que en la etiqueta se confunden con 1 y 0 (ficha, ajuste 5). */
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

/** Letra del subgrupo: A…Z sin I ni O; después AA, AB… */
export function letraSubgrupo(indice: number): string {
  let n = indice;
  let s = '';
  do {
    s = LETRAS.charAt(n % LETRAS.length) + s;
    n = Math.floor(n / LETRAS.length) - 1;
  } while (n >= 0);
  return s;
}

/** Código grande de la etiqueta: «G2-B·07» (grupo, subgrupo y posición dentro del subgrupo). */
export const codigoClasificacion = (grupo: number, letra: string, posicion: number) =>
  `G${grupo}-${letra}·${String(posicion).padStart(2, '0')}`;

const rad = (g: number) => (g * Math.PI) / 180;

function kmEntre(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Rumbo desde el centro hasta el punto, en grados de 0 a 360 (0 = norte). */
export function rumbo(desde: { lat: number; lng: number }, hasta: { lat: number; lng: number }) {
  const y = Math.sin(rad(hasta.lng - desde.lng)) * Math.cos(rad(hasta.lat));
  const x =
    Math.cos(rad(desde.lat)) * Math.sin(rad(hasta.lat)) -
    Math.sin(rad(desde.lat)) * Math.cos(rad(hasta.lat)) * Math.cos(rad(hasta.lng - desde.lng));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

const conPunto = (
  p: PaqueteClasificable,
): p is PaqueteClasificable & { lat: number; lng: number } =>
  typeof p.lat === 'number' &&
  typeof p.lng === 'number' &&
  Number.isFinite(p.lat) &&
  Number.isFinite(p.lng);

/**
 * Arma los grupos y subgrupos de un lote desde su centro de carga. Determinista: el mismo lote da
 * siempre la misma clasificación (empates por id).
 */
export function clasificarLote(
  paquetes: PaqueteClasificable[],
  centro: { lat: number; lng: number },
  opciones: OpcionesClasificar = {},
): Clasificacion {
  const radioKm = opciones.radioKm ?? RADIO_KM_CLASIFICAR;
  const porSubgrupo = Math.max(1, Math.floor(opciones.porSubgrupo ?? POR_SUBGRUPO));
  const maxPorGrupo = Math.max(porSubgrupo, Math.floor(opciones.maxPorGrupo ?? MAX_POR_GRUPO));
  const hueco = opciones.huecoGrados ?? HUECO_GRADOS;

  const sinUbicacion = paquetes.filter((p) => !conPunto(p)).map((p) => p.id);
  const fueraDeZona: string[] = [];
  const dentro: { id: string; lat: number; lng: number; rumbo: number }[] = [];
  for (const p of paquetes.filter(conPunto)) {
    if (kmEntre(centro, p) > radioKm) fueraDeZona.push(p.id);
    else dentro.push({ id: p.id, lat: p.lat, lng: p.lng, rumbo: rumbo(centro, p) });
  }
  dentro.sort((a, b) => a.rumbo - b.rumbo || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  // El barrido arranca después del hueco de rumbo más grande, para no partir un corredor en el norte.
  let inicio = 0;
  if (dentro.length > 1) {
    let mayor = -1;
    for (let i = 0; i < dentro.length; i++) {
      const actual = dentro.at(i)!.rumbo;
      const anterior = dentro[(i - 1 + dentro.length) % dentro.length]!.rumbo;
      const salto = (actual - anterior + 360) % 360 || (i === 0 ? 360 : 0);
      if (salto > mayor) {
        mayor = salto;
        inicio = i;
      }
    }
  }
  const barrido = [...dentro.slice(inicio), ...dentro.slice(0, inicio)];

  const tandas: (typeof barrido)[] = [];
  let tanda: typeof barrido = [];
  for (let i = 0; i < barrido.length; i++) {
    const p = barrido.at(i)!;
    const previo = tanda[tanda.length - 1];
    const salto = previo ? (p.rumbo - previo.rumbo + 360) % 360 : 0;
    if (tanda.length && (tanda.length >= maxPorGrupo || salto > hueco)) {
      tandas.push(tanda);
      tanda = [];
    }
    tanda.push(p);
  }
  if (tanda.length) tandas.push(tanda);

  const grupos: GrupoArmado[] = tandas.map((t, i) => {
    const numero = i + 1;
    // Orden de reparto dentro del grupo: el mismo optimizador de las rutas (vecino más cercano + 2-opt).
    const orden = optimizarRuta(
      t.map((p) => ({ id: p.id, lat: p.lat, lng: p.lng })),
      centro,
    ).orden;
    const subgrupos: SubgrupoArmado[] = [];
    for (let k = 0; k < orden.length; k += porSubgrupo)
      subgrupos.push({
        letra: letraSubgrupo(subgrupos.length),
        paqueteIds: orden.slice(k, k + porSubgrupo),
      });
    const x = t.reduce((s, p) => s + Math.sin(rad(p.rumbo)), 0);
    const y = t.reduce((s, p) => s + Math.cos(rad(p.rumbo)), 0);
    return {
      numero,
      codigo: `G${numero}`,
      color: colorDeGrupo(numero),
      rumboGrados: Math.round(((Math.atan2(x, y) * 180) / Math.PI + 360) % 360),
      subgrupos,
    };
  });
  return { grupos, fueraDeZona, sinUbicacion };
}

/** Lo que se dice en voz alta al escanear (corto, para el almacén). */
export function frasePaquete(
  d: { grupo: number; letra: string; posicion: number; color: string },
  idioma: 'es' | 'en',
): string {
  const color = nombreColor(d.color, idioma);
  return idioma === 'en'
    ? `Group ${d.grupo}${color ? `, ${color}` : ''}. Bag ${d.letra}. Number ${d.posicion}.`
    : `Grupo ${d.grupo}${color ? `, ${color}` : ''}. Bolsa ${d.letra}. Número ${d.posicion}.`;
}

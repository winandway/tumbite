/**
 * C-ESPERA-LUGAR-REAL (2 dic 2026, Richard por Gerencia: «Guiomara puso "Zulia Venezuela" y no se
 * sabe de qué ciudad es») — Venezuela y Estados Unidos.
 *
 * De unas coordenadas a la ciudad REAL del catálogo (ciudad, municipio y estado): el pueblo o la
 * ciudad del catálogo más cercano al punto, dentro de los estados cuya caja lo contiene. Lo usan la
 * lista de espera (al anotarse con su ubicación) y la reparación de los que ya estaban anotados.
 * Además, la regla de la ciudad ESCRITA a mano: un nombre de verdad, nunca un estado o un país solos.
 */
import { CAJAS_ESTADOS } from './cajasEstados';
import { type CatalogoLugares, type LugarCatalogo, aLugarCuenta } from './catalogoLugares';
import {
  ESTADOS_US,
  ESTADOS_VE,
  type LugarCuenta,
  PAISES_CON_CATALOGO,
  type PaisConCatalogo,
  sinAcentos,
} from './lugarCuenta';

/** Más lejos que esto del pueblo más cercano, el punto no se asigna a ninguna ciudad. */
export const DISTANCIA_MAXIMA_LUGAR_KM = 30;
const MARGEN_CAJA = 0.1;

/** Los estados (con catálogo) cuya caja contiene el punto, con un margen pequeño. */
export function estadosConPunto(
  lat: number,
  lng: number,
  pais?: string | null,
): { pais: PaisConCatalogo; estado: string }[] {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return [];
  const p = (pais ?? '').toUpperCase();
  return Object.entries(CAJAS_ESTADOS)
    .filter(([clave, [a, b, c, d]]) => {
      if (p && !clave.startsWith(`${p}-`)) return false;
      return (
        lat >= a - MARGEN_CAJA &&
        lat <= b + MARGEN_CAJA &&
        lng >= c - MARGEN_CAJA &&
        lng <= d + MARGEN_CAJA
      );
    })
    .map(([clave]) => {
      const [pa, es] = clave.split('-') as [PaisConCatalogo, string];
      return { pais: pa, estado: es };
    })
    .filter((x) => PAISES_CON_CATALOGO.includes(x.pais));
}

/** Distancia aproximada en kilómetros (suficiente para elegir el pueblo más cercano). */
export function kmEntre(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.sqrt(x * x + y * y) * 6371;
}

/** Dentro de este radio se elige el pueblo MÁS GRANDE, no el caserío más cercano. */
export const RADIO_PUEBLO_KM = 3;

/**
 * El lugar del catálogo que le corresponde a un punto. Los caseríos están muy juntos (en Caja Seca
 * hay tres a menos de dos kilómetros): entre los que quedan a `RADIO_PUEBLO_KM` o menos gana el más
 * poblado (el primero de su archivo); si no hay ninguno tan cerca, el más cercano.
 */
export function masCercano(lugares: readonly LugarCatalogo[], lat: number, lng: number) {
  const medidos = lugares.map((l) => ({ lugar: l, km: kmEntre({ lat, lng }, l) }));
  const cerca = medidos.filter((x) => x.km <= RADIO_PUEBLO_KM);
  const grupo = cerca.length ? cerca : medidos;
  let mejor: { lugar: LugarCatalogo; km: number } | null = null;
  for (const x of grupo) {
    const gana =
      !mejor ||
      (cerca.length
        ? (x.lugar.orden ?? Infinity) < (mejor.lugar.orden ?? Infinity)
        : x.km < mejor.km);
    if (gana) mejor = x;
  }
  return mejor;
}

/**
 * La ciudad real de unas coordenadas: el pueblo del catálogo más cercano, o null si el punto no cae
 * en un país con catálogo o queda lejos de todo pueblo. Un archivo del catálogo que no se pudo leer
 * se salta (se prueba con los demás estados que contienen el punto).
 */
export async function lugarDeCoordenadas(
  catalogo: CatalogoLugares,
  lat: number,
  lng: number,
  pais?: string | null,
): Promise<(LugarCuenta & { km: number }) | null> {
  const estados = estadosConPunto(lat, lng, pais);
  const listas = await Promise.all(
    estados.map((e) => catalogo.estado(e.pais, e.estado).catch(() => [] as LugarCatalogo[])),
  );
  const r = masCercano(listas.flat(), lat, lng);
  if (!r || r.km > DISTANCIA_MAXIMA_LUGAR_KM) return null;
  return { ...aLugarCuenta(r.lugar), km: Math.round(r.km * 10) / 10 };
}

const CIUDADES_CON_NOMBRE_DE_ESTADO = new Set(['merida', 'barinas', 'trujillo', 'new york']);

/** El lugar sin su distancia (lo que se guarda y se manda, el contrato de lugarCuenta.ts). */
export function soloLugar(l: LugarCuenta & { km?: number }): LugarCuenta {
  return {
    pais: l.pais,
    estado: l.estado,
    municipio: l.municipio ?? null,
    ciudad: l.ciudad,
    lugarId: l.lugarId,
    lat: l.lat,
    lng: l.lng,
  };
}

/** Palabras que solas no dicen la ciudad: países, estados y sus apodos. */
const NO_ES_CIUDAD = new Set(
  [
    'venezuela',
    'estados unidos',
    'united states',
    'usa',
    'eeuu',
    'ee uu',
    'us',
    'colombia',
    'peru',
    'mexico',
    'estado',
    'edo',
    'state',
    'municipio',
    'mun',
    'pais',
    'country',
    'de',
    'del',
    'el',
    'la',
    'en',
    ...ESTADOS_VE.map((e) => e.nombre),
    ...ESTADOS_US.map((e) => e.nombre),
  ]
    .map((x) => sinAcentos(x))
    // Estados cuya capital se llama igual: «Mérida» o «Barinas» solas SÍ dicen una ciudad.
    .filter((x) => !CIUDADES_CON_NOMBRE_DE_ESTADO.has(x)),
);

/**
 * ¿Lo que escribió dice una ciudad? No vale un correo, solo números, ni un estado o un país solos
 * («Zulia Venezuela», «Estado Mérida», «MI»). Sí vale «Caja Seca» o «Venezuela Caja Seca estado Zulia».
 */
export function ciudadEscritaValida(texto: string): boolean {
  const t = texto.trim();
  if (t.length < 2 || t.includes('@') || !/\p{L}/u.test(t)) return false;
  let resto = ` ${sinAcentos(t)} `;
  // Primero las frases de varias palabras (los estados compuestos), después las sueltas.
  const frases = [...NO_ES_CIUDAD].sort((a, b) => b.length - a.length);
  for (const f of frases) resto = resto.split(` ${f} `).join(' ');
  // Los códigos de dos letras de los estados de EE. UU. («MI», «FL») tampoco son una ciudad.
  const codigos = new Set(ESTADOS_US.map((e) => e.codigo.toLowerCase()));
  const palabras = resto
    .trim()
    .split(/\s+/)
    .filter((w) => w && !codigos.has(w));
  return palabras.some((w) => /\p{L}{2,}/u.test(w));
}

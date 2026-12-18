import { CORREOS_SOPORTE } from './correosSoporte';
import { CODIGOS_RESTRINGIDOS } from './jurisdiccionesRestringidas';

/**
 * C-GEOBLOQUEO-SANCIONES (16 dic 2026, Stripe por Gerencia) — todos los países.
 *
 * Stripe frenó los pagos de la cuenta de Windoce LLC hasta ver controles reales de geobloqueo: Divoox
 * no se usa ni se paga desde Cuba ni desde ninguna jurisdicción de la lista restringida de Stripe
 * (Restricted Businesses, «high-risk jurisdictions») y de OFAC. Esta es la lista ÚNICA del bloqueo:
 *   - países enteros: Cuba, Irán, Corea del Norte y Siria (los mismos de C-SIN-JURISDICCIONES-RESTRINGIDAS);
 *   - regiones de Ucrania ocupadas: Crimea (con Sevastopol), Donetsk y Luhansk, por la región que da
 *     Cloudflare (`request.cf.regionCode`, código ISO 3166-2 sin el país, o su nombre).
 *
 * Qué se bloquea (lo hace el servidor; las apps y la web solo muestran la pantalla):
 *   - la conexión: desde esos lugares la web y la API responden 451 («no disponible por razones legales»);
 *   - el pago: la dirección de entrega o de facturación en Cuba, o una tarjeta emitida allí, no se aceptan.
 */
export const PAISES_BLOQUEADOS: readonly string[] = CODIGOS_RESTRINGIDOS;

/** Regiones bloqueadas dentro de un país (código ISO 3166-2 sin el país). */
export const REGIONES_BLOQUEADAS: readonly { pais: string; region: string; nombre: string }[] = [
  { pais: 'UA', region: '43', nombre: 'Crimea' },
  { pais: 'UA', region: '40', nombre: 'Sevastopol' },
  { pais: 'UA', region: '14', nombre: 'Donetsk' },
  { pais: 'UA', region: '09', nombre: 'Luhansk' },
];

/**
 * Nombres de esas regiones como los puede dar la base de ubicación (en inglés, ruso o ucraniano
 * transliterado). Se miran también si la conexión viene marcada como Rusia: algunas bases ubican
 * allí a Crimea.
 */
const NOMBRES_REGIONES = ['crimea', 'krym', 'sevastopol', 'donetsk', 'luhansk', 'lugansk'];

/** Código HTTP del bloqueo: 451, «no disponible por razones legales» (RFC 7725). */
export const ESTADO_REGION_NO_DISPONIBLE = 451;
/** La marca que el servidor pone en el cuerpo del 451: las apps la reconocen por esto. */
export const CODIGO_REGION_NO_DISPONIBLE = 'region_no_disponible';

/** C-GEOBLOQUEO-SANCIONES: la cabecera y la cookie del simulador (solo pruebas; nunca producción). */
export const CABECERA_PAIS_SIMULADO = 'x-divoox-pais-simulado';
export const COOKIE_PAIS_SIMULADO = 'divoox_pais_simulado';

export type LugarConexion = {
  /** País ISO 3166-1 alfa-2 («US», «CU»). */
  pais?: string | null;
  /** Región ISO 3166-2 sin el país («43» para Crimea). */
  regionCode?: string | null;
  /** Nombre de la región («Crimea»). */
  region?: string | null;
};

const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/**
 * ¿Ese lugar está bloqueado? Devuelve la jurisdicción («CU», «UA-43») o null si se puede usar Divoox.
 */
export function jurisdiccionBloqueada(lugar: LugarConexion): string | null {
  const pais = String(lugar.pais ?? '')
    .trim()
    .toUpperCase();
  if (PAISES_BLOQUEADOS.includes(pais)) return pais;
  const codigo = String(lugar.regionCode ?? '')
    .trim()
    .toUpperCase()
    .replace(/^UA-/, '');
  const porCodigo = REGIONES_BLOQUEADAS.find((r) => r.pais === pais && r.region === codigo);
  if (porCodigo) return `${porCodigo.pais}-${porCodigo.region}`;
  if (pais === 'UA' || pais === 'RU') {
    const nombre = sinTildes(String(lugar.region ?? ''));
    const r = nombre
      ? REGIONES_BLOQUEADAS.find((x) => nombre.includes(x.nombre.toLowerCase()))
      : null;
    if (r) return `${r.pais}-${r.region}`;
    if (nombre && NOMBRES_REGIONES.some((n) => nombre.includes(n))) return `${pais}-${nombre}`;
  }
  return null;
}

/**
 * Lee un lugar simulado escrito a mano («CU», «UA-43», «us»). Solo lo usa el simulador del sitio de
 * pruebas. Devuelve null si no es un código válido.
 */
export function lugarSimulado(valor: string | null | undefined): LugarConexion | null {
  const v = String(valor ?? '')
    .trim()
    .toUpperCase();
  const [pais = '', region, ...resto] = v.split('-');
  if (resto.length || !/^[A-Z]{2}$/.test(pais)) return null;
  if (region !== undefined && !/^[A-Z0-9]{1,3}$/.test(region)) return null;
  return { pais, regionCode: region ?? null, region: null };
}

/** Nombres de los países bloqueados como pueden aparecer escritos en una dirección. */
const NOMBRES_PAISES: Record<string, string[]> = {
  CU: ['cuba', 'republica de cuba', 'republic of cuba'],
  IR: ['iran', 'islamic republic of iran', 'republica islamica de iran'],
  KP: [
    'north korea',
    'corea del norte',
    "democratic people's republic of korea",
    'dprk',
    'republica popular democratica de corea',
  ],
  SY: ['syria', 'siria', 'syrian arab republic', 'republica arabe siria'],
};

/**
 * ¿El país de una dirección (de entrega o de facturación) está bloqueado? Acepta el código ISO
 * («CU»), el nombre del país («Cuba», «Republic of Cuba») o una dirección completa cuya última parte
 * es el país («Calle 23, La Habana, Cuba»). Devuelve el código bloqueado o null.
 */
export function paisDeDireccionBloqueado(texto: string | null | undefined): string | null {
  const t = String(texto ?? '').trim();
  if (!t) return null;
  const ultimo = sinTildes(t.split(',').pop() ?? '')
    .replace(/\s+/g, ' ')
    .replace(/[.]+$/, '');
  if (/^[a-z]{2}$/.test(ultimo) && PAISES_BLOQUEADOS.includes(ultimo.toUpperCase()))
    return ultimo.toUpperCase();
  for (const [codigo, nombres] of Object.entries(NOMBRES_PAISES))
    if (nombres.includes(ultimo)) return codigo;
  // Las regiones ocupadas escritas en la dirección («Simferopol, Crimea»).
  const todo = sinTildes(t);
  if (/\b(crimea|krym|sevastopol|simferopol)\b/.test(todo)) return 'UA-43';
  return null;
}

/**
 * Contorno aproximado de Cuba (con la Isla de la Juventud), en [lat, lng]. Basta para decir si un
 * punto de entrega o de recogida cae en Cuba: no toca a Florida, las Bahamas, Jamaica ni Haití.
 */
const CONTORNO_CUBA: readonly [number, number][] = [
  [21.95, -85.0],
  [22.95, -83.2],
  [23.3, -82.0],
  [23.3, -80.6],
  [22.95, -79.2],
  [22.45, -77.9],
  [21.45, -76.0],
  [21.15, -75.6],
  [20.75, -74.1],
  [20.05, -74.1],
  [19.82, -75.3],
  [19.82, -77.7],
  [20.6, -78.1],
  [21.35, -79.6],
  [21.6, -81.0],
  [21.35, -83.2],
  [21.75, -84.6],
];

function dentro(lat: number, lng: number, contorno: readonly [number, number][]): boolean {
  let adentro = false;
  let previo = contorno[contorno.length - 1];
  for (const actual of contorno) {
    if (!previo) break;
    const [ai, oi] = actual;
    const [aj, oj] = previo;
    if (oi > lng !== oj > lng && lat < ((aj - ai) * (lng - oi)) / (oj - oi) + ai)
      adentro = !adentro;
    previo = actual;
  }
  return adentro;
}

/** ¿Ese punto (entrega, recogida, destino) cae en Cuba? */
export function puntoEnCuba(lat: unknown, lng: unknown): boolean {
  const la = Number(lat);
  const lo = Number(lng);
  if (!Number.isFinite(la) || !Number.isFinite(lo)) return false;
  return dentro(la, lo, CONTORNO_CUBA);
}

/** El texto de la pantalla y del error «no disponible en tu región», en los dos idiomas. */
export const TEXTOS_REGION_NO_DISPONIBLE = {
  es: {
    titulo: 'Divoox no está disponible en tu región',
    cuerpo:
      'Por las leyes de sanciones de Estados Unidos, Divoox no ofrece sus servicios ni acepta pagos en Cuba, Irán, Corea del Norte, Siria ni en las regiones de Crimea, Donetsk y Luhansk.',
    error: 'Divoox no está disponible en tu región.',
    ayuda: `¿Crees que es un error? Escríbenos a ${CORREOS_SOPORTE.divoox}.`,
  },
  en: {
    titulo: 'Divoox is not available in your region',
    cuerpo:
      'Under U.S. sanctions laws, Divoox does not offer its services or accept payments in Cuba, Iran, North Korea, Syria, or the Crimea, Donetsk and Luhansk regions.',
    error: 'Divoox is not available in your region.',
    ayuda: `Think this is a mistake? Write to us at ${CORREOS_SOPORTE.divoox}.`,
  },
} as const;

/** Los textos del bloqueo en el idioma pedido (el inglés es el principal). */
export function textosRegionNoDisponible(idioma: string | null | undefined) {
  return idioma === 'es' ? TEXTOS_REGION_NO_DISPONIBLE.es : TEXTOS_REGION_NO_DISPONIBLE.en;
}

/** ¿Esta respuesta del servidor es el bloqueo por región? */
export function esRegionNoDisponible(estado: number, datos: unknown): boolean {
  return (
    estado === ESTADO_REGION_NO_DISPONIBLE &&
    (datos as { codigo?: unknown } | null)?.codigo === CODIGO_REGION_NO_DISPONIBLE
  );
}

/* La API avisa a la pantalla (apps y web) cuando el servidor dijo «no disponible en tu región». */
const oyentes = new Set<() => void>();
let bloqueada = false;
export function avisarRegionNoDisponible(): void {
  bloqueada = true;
  for (const f of oyentes) f();
}
export function regionNoDisponible(): boolean {
  return bloqueada;
}
export function escucharRegionNoDisponible(f: () => void): () => void {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
}
/** Solo las pruebas (y el simulador al volver a EE. UU.): olvida el bloqueo. */
export function olvidarRegionNoDisponible(): void {
  bloqueada = false;
  for (const f of oyentes) f();
}

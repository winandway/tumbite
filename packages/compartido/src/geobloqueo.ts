import { CORREOS_SOPORTE } from './correosSoporte';
import { PAISES_EN_OTROS_IDIOMAS } from './paisesEnOtrosIdiomas';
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

const sinTildes = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
    .toLowerCase()
    .trim();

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
  CU: ['cuba', 'kuba', 'republica de cuba', 'republic of cuba', 'isla de cuba', '古巴', 'куба'],
  IR: ['iran', 'islamic republic of iran', 'republica islamica de iran', '伊朗', 'иран'],
  KP: [
    'north korea',
    'corea del norte',
    "democratic people's republic of korea",
    'dprk',
    'republica popular democratica de corea',
    '朝鲜',
    'северная корея',
    'кндр',
  ],
  SY: ['syria', 'siria', 'syrian arab republic', 'republica arabe siria', '叙利亚', 'сирия'],
};

/** C-LUGARES-SANCIONADOS: las regiones ocupadas como las escriben Google y las personas. */
const NOMBRES_REGIONES_ESCRITAS: [codigo: string, nombre: RegExp][] = [
  [
    'UA-43',
    /\b(crimea|krym|sevastopol|simferopol)\b|克里米亚|крым|крим|севастополь|симферополь|κριμαια|クリミア|크림반도|克里米亞|شبه جزيرة القرم|^القرم$|^kırım$/,
  ],
  [
    'UA-14',
    /\b(donetsk|donezk|donieck)\b|顿涅茨克|頓涅茨克|ドネツク|دونيتسك|도네츠크|ντονετσκ|донецк|донецьк/,
  ],
  [
    'UA-09',
    /\b(luhansk|lugansk)\b|卢甘斯克|盧甘斯克|ルハンシク|ルガンスク|لوهانسك|لوغانسك|루한스크|루간스크|λουχανσκ|луганск|луганськ/,
  ],
];
/** Con la región escrita, estas palabras no la convierten en otro lugar. */
const RELLENO_REGION =
  /\b(oblast|region|province|provincia|republic|republica|peoples?|people's|popular|autonomous|autonoma|of|de|del|la|the|ukraine|ucrania|russia|rusia)\b/g;

/**
 * C-LUGARES-SANCIONADOS: ciudades cuyo nombre a secas no deja duda. Solo se usan cuando la persona no dio
 * nada más (`?direccion=la habana`, una dirección sin punto): «Varadero, Miami» sigue siendo de Miami.
 */
const CIUDADES_A_SECAS = [
  ['CU', 'la habana', 'havana', 'habana', 'varadero', 'santiago de cuba', 'camaguey', 'holguin'],
  ['CU', 'guantanamo', 'guantanamo bay', 'pinar del rio', 'trinidad de cuba', 'trinidad cuba'],
  ['CU', 'la habana vieja', 'habana vieja', 'old havana', 'centro habana', 'habana del este'],
  ['CU', 'bayamo', 'ciego de avila', 'sancti spiritus', 'guanabacoa', 'isla de la juventud'],
  ['CU', 'matanzas de cuba', 'matanzas cuba', 'cienfuegos cuba', 'santa clara cuba'],
  [
    'CU',
    'havanna',
    'la havane',
    'hawana',
    'гавана',
    'αβανα',
    'هافانا',
    'هاوانا',
    'ハバナ',
    '아바나',
  ],
  ['CU', '哈瓦那', 'הוואנה', 'हवाना', 'ฮาวานา'],
  [
    'IR',
    'tehran',
    'teheran',
    'тегеран',
    'τεχερανη',
    'طهران',
    'تهران',
    'テヘラン',
    '테헤란',
    '德黑兰',
  ],
  ['KP', 'pyongyang', 'pionyang', 'pjongjang', 'пхеньян', 'بيونغ يانغ', '平壌', '평양', '平壤'],
  ['SY', 'aleppo', 'alepo', 'алеппо', '阿勒颇', 'アレッポ', '알레포'],
  ['UA-43', 'sevastopol', 'sebastopol', 'simferopol'],
] as const;
/** Estas existen también en otros países (Damascus, Maryland): solo con su país escrito. */
const CIUDADES_CON_PAIS = [
  ['CU', 'matanzas', 'cienfuegos', 'santa clara', 'villa clara', 'trinidad', 'santiago', 'granma'],
  ['CU', 'artemisa', 'mayabeque', 'las tunas', 'manzanillo', 'baracoa', 'moa', 'vedado', 'miramar'],
  ['IR', 'shiraz', 'mashhad', 'isfahan', 'tabriz', 'ahvaz', 'karaj', 'qom'],
  ['KP', 'hamhung', 'chongjin', 'wonsan', 'nampo', 'kaesong'],
  ['SY', 'damascus', 'damasco', 'homs', 'hama', 'latakia', 'idlib', 'tartus', 'raqqa'],
] as const;

/** Sin tildes, en minúsculas y sin signos: «República  de Cuba.» → «republica de cuba». */
const llano = (s: string) =>
  sinTildes(s)
    .replace(/[.,;:¡!¿?"()/\\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const sinApostrofo = (s: string) => llano(s.replace(/'/g, ''));

/** El código postal, con o sin su etiqueta: «10400», «C.P. 10400», «ZIP 65453-0001». */
const ETIQUETA_POSTAL = /\b(cp|c\. ?p\.|zip code|zip|codigo postal|postal code)(?= ?\d)/g;
// Cuatro cifras son casi siempre el número de la casa («Cuba 1250»): cuentan de cinco en adelante.
const CODIGO_POSTAL = /\b\d{5,6}\b/g;

/**
 * Las partes de una dirección, en llano y sin el código postal: da igual si van con comas, punto y coma,
 * barras, guiones sueltos, paréntesis o en renglones, y si el código va delante, en medio o al final.
 */
const partesDeDireccion = (texto: string): string[] =>
  sinTildes(texto)
    .replace(/(\p{L})['’ʼ`´](?=\p{L})/gu, '$1')
    .replace(/\bc\//g, 'calle ')
    .split(/[,;|/()[\]·•・、،؛_\r\n]|\s[-–—]\s/)
    // El carácter invisible que dejan algunos emojis cuenta como marca: fuera antes («Cuba ❤️»).
    .map((x) => x.replace(/[\p{Variation_Selector}\u20e3]/gu, ''))
    .map((x) => x.replace(/[^\p{L}\p{M}\p{N}\s.'#-]/gu, ' '))
    .map((x) => llano(x.replace(ETIQUETA_POSTAL, ' ').replace(CODIGO_POSTAL, ' ')))
    .filter((x) => /\p{L}/u.test(x));

const OTROS_IDIOMAS = new Map(Object.entries(PAISES_EN_OTROS_IDIOMAS));
const NOMBRES_EN_LLANO = new Map(
  Object.entries(NOMBRES_PAISES).map(([codigo, nombres]) => [
    codigo,
    [...nombres, ...(OTROS_IDIOMAS.get(codigo) ?? [])].map(sinApostrofo),
  ]),
);

/**
 * ¿El país de una dirección (de entrega o de facturación) está bloqueado? Acepta el código ISO
 * («CU»), el nombre del país («Cuba», «Republic of Cuba») o una dirección completa cuya última parte
 * es el país («Calle 23, La Habana, Cuba»). Devuelve el código bloqueado o null.
 */
export function paisDeDireccionBloqueado(texto: string | null | undefined): string | null {
  const t = String(texto ?? '').trim();
  if (!t) return null;
  const partes = partesDeDireccion(t);
  const ultimo = partes.at(-1) ?? '';
  if (/^[a-z]{2}$/.test(ultimo) && PAISES_BLOQUEADOS.includes(ultimo.toUpperCase()))
    return ultimo.toUpperCase();
  for (const [codigo, nombres] of NOMBRES_EN_LLANO) if (nombres.includes(ultimo)) return codigo;
  // El código de tres letras, solo detrás de otra parte («La Habana, CUB»): suelto es media palabra.
  const deTres = /^(cu)b$|^(ir)n$|^pr(k)$|^(sy)r$/.exec(ultimo);
  if (deTres && partes.length > 1)
    return deTres[3] ? 'KP' : (deTres[1] ?? deTres[2] ?? deTres[4] ?? '').toUpperCase();
  // Al revés, o con algo detrás del país: «Cuba, Havana, Vedado», «La Habana, Cuba, Caribbean».
  for (const [codigo, ...ciudades] of CIUDADES_A_SECAS)
    if (
      NOMBRES_EN_LLANO.get(codigo)?.some((n) => partes.includes(n)) &&
      ciudades.some((x) => partes.includes(x))
    )
      return codigo;
  // Sin separadores: «Calle 23 Vedado La Habana 10400 Cuba».
  for (const [codigo, ...ciudades] of [...CIUDADES_A_SECAS, ...CIUDADES_CON_PAIS])
    for (const nombre of [...(NOMBRES_EN_LLANO.get(codigo) ?? []), codigo.toLowerCase()])
      if (ciudades.some((x) => ultimo === `${x} ${nombre}` || ultimo.endsWith(` ${x} ${nombre}`)))
        return codigo;
  // Las regiones ocupadas escritas en la dirección («Simferopol, Crimea»).
  const todo = partes.join(' ');
  for (const [codigo, nombre] of NOMBRES_REGIONES_ESCRITAS) {
    if (!nombre.test(todo)) continue;
    // Crimea, en cualquier parte del texto, como siempre. Donetsk y Luhansk también existen fuera
    // (una calle, la Donetsk de Rostov): cuentan si la dirección termina en ellas o en su país.
    if (codigo === 'UA-43') return codigo;
    if (
      nombre.test(ultimo) ||
      (/\b(ukraine|ucrania|russia|rusia)\b/.test(ultimo) && !/rostov/.test(todo))
    )
      return codigo;
  }
  return null;
}

/**
 * C-LUGARES-SANCIONADOS: ¿lo escrito en un buscador es solo el nombre de un lugar bloqueado («cuba»,
 * «República de Cuba», «Crimea»), o termina en su país («La Habana, Cuba»)? Entonces la lista sale vacía.
 * Las dos primeras letras de otra cosa («ir», «cu») no cuentan.
 */
export function busquedaBloqueada(texto: string | null | undefined): string | null {
  const q = llano(String(texto ?? ''));
  if (q.length < 3 && /^[a-z0-9 ]*$/.test(q)) return null;
  for (const [codigo, nombres] of NOMBRES_EN_LLANO)
    if (nombres.includes(sinApostrofo(q))) return codigo;
  const region = q.replace(RELLENO_REGION, ' ').replace(/\s+/g, ' ').trim();
  for (const [codigo, nombre] of NOMBRES_REGIONES_ESCRITAS)
    if (region.replace(nombre, '').trim() === '' && nombre.test(region)) return codigo;
  return /[,;|/(，；、،؛\r\n\d]/.test(String(texto ?? '')) ? paisDeDireccionBloqueado(texto) : null;
}

/**
 * Una ciudad bloqueada escrita sin su país, cuando no hay punto que diga otra cosa: el texto entero («La
 * Habana») o su última parte («Calle 23, La Habana»). «Calle La Habana, Valencia» y «Little Havana» no.
 */
export function ciudadBloqueadaASecas(texto: string | null | undefined): string | null {
  const q = partesDeDireccion(String(texto ?? '')).at(-1) ?? '';
  for (const [codigo, ...ciudades] of CIUDADES_A_SECAS)
    if ((ciudades as readonly string[]).includes(q)) return codigo;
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

/**
 * C-LUGARES-SANCIONADOS: los demás lugares bloqueados, por DENTRO de su frontera (nunca tocan una ciudad
 * vecina: Basora, Erbil, Bakú, Paju, Dandong, Trípoli, Kilis, Irbid, Taganrog). Lo que quede pegado a la
 * frontera lo decide el país que da Google o el texto.
 */
const CONTORNOS_BLOQUEADOS: readonly (readonly [string, readonly [number, number][]])[] = [
  ['CU', CONTORNO_CUBA],
  [
    'IR',
    [
      [37.9, 45.0],
      [38.7, 45.2],
      [38.75, 46.5],
      [39.2, 47.8],
      [38.4, 48.4],
      [37.5, 49.2],
      [36.8, 51.0],
      [36.9, 54.0],
      [37.3, 55.5],
      [37.9, 57.0],
      [37.2, 58.5],
      [36.5, 60.9],
      [34.5, 60.6],
      [33.0, 60.3],
      [31.4, 61.4],
      [29.5, 60.7],
      [27.0, 62.6],
      [25.4, 61.4],
      [25.6, 59.0],
      [25.8, 57.4],
      [26.9, 56.7],
      [26.7, 54.6],
      [27.6, 52.6],
      [28.9, 50.8],
      [30.1, 49.6],
      [30.4, 48.4],
      [31.0, 48.0],
      [32.3, 47.8],
      [33.0, 46.6],
      [33.8, 46.0],
      [34.8, 46.0],
      [35.3, 46.4],
      [36.0, 46.4],
      [36.8, 45.3],
    ],
  ],
  [
    'KP',
    [
      [39.9, 124.6],
      [38.1, 124.9],
      [37.95, 125.6],
      [37.95, 126.5],
      [38.35, 126.95],
      [38.65, 128.1],
      [39.2, 127.6],
      [39.8, 127.6],
      [40.0, 128.2],
      [40.8, 129.7],
      [41.8, 129.9],
      [42.25, 130.4],
      [42.2, 129.6],
      [41.9, 129.0],
      [41.3, 128.0],
      [41.3, 127.0],
      [40.8, 126.1],
      [40.4, 125.1],
    ],
  ],
  [
    'SY',
    [
      [32.8, 36.15],
      [33.45, 36.1],
      [33.75, 36.4],
      [34.2, 36.75],
      [34.6, 36.55],
      [34.72, 36.1],
      [35.0, 35.9],
      [35.5, 35.76],
      [35.8, 35.95],
      [35.85, 36.3],
      [36.2, 36.8],
      [36.55, 36.95],
      [36.6, 38.0],
      [36.6, 40.0],
      [36.9, 41.2],
      [36.6, 41.5],
      [34.5, 40.8],
      [33.4, 38.7],
      [32.5, 37.1],
      [32.6, 36.45],
    ],
  ],
  [
    'UA-43',
    [
      [46.0, 33.6],
      [45.9, 34.5],
      [45.4, 35.4],
      [45.5, 36.5],
      [45.0, 36.45],
      [44.9, 35.2],
      [44.3, 34.0],
      [44.35, 33.3],
      [45.3, 32.3],
      [45.6, 32.5],
    ],
  ],
  [
    'UA-14',
    [
      [46.95, 37.2],
      [47.1, 38.1],
      [47.6, 38.25],
      [47.95, 38.35],
      [48.4, 38.4],
      [48.95, 38.2],
      [48.95, 37.6],
      [48.6, 37.0],
      [48.1, 36.85],
      [47.6, 37.0],
    ],
  ],
  [
    'UA-09',
    [
      [48.0, 38.5],
      [47.95, 39.5],
      [48.2, 39.65],
      [48.6, 39.65],
      [49.1, 39.8],
      [49.5, 39.4],
      [49.7, 38.3],
      [49.1, 38.1],
      [48.95, 38.25],
      [48.4, 38.45],
    ],
  ],
];

/** ¿Ese punto (entrega, recogida, destino) cae en Cuba? */
export function puntoEnCuba(lat: unknown, lng: unknown): boolean {
  return puntoBloqueado(lat, lng) === 'CU';
}

const numero = (x: unknown) =>
  typeof x === 'number' || (typeof x === 'string' && x.trim()) ? Number(x) : NaN;

/** C-LUGARES-SANCIONADOS: el lugar bloqueado donde cae ese punto, o null. */
export function puntoBloqueado(lat: unknown, lng: unknown): string | null {
  const la = numero(lat);
  const lo = numero(lng);
  if (!Number.isFinite(la) || !Number.isFinite(lo)) return null;
  return CONTORNOS_BLOQUEADOS.find(([, contorno]) => dentro(la, lo, contorno))?.[0] ?? null;
}

/** Los otros lugares que se llaman Cuba a secas: un barrio de Pereira y pueblos de Estados Unidos. */
const OTRAS_CUBAS: readonly (readonly [lat: number, lng: number])[] = [
  [4.793, -75.739], // Pereira, Colombia
  [38.063, -91.404], // Misuri
  [42.218, -78.275], // Nueva York
  [40.496, -90.194], // Illinois
  [36.022, -106.958], // Nuevo México
  [32.433, -88.373], // Alabama
  [39.803, -97.456], // Kansas
];
const KM_OTRA_CUBA = 15;
type Punto = { lat?: unknown; lng?: unknown };

/**
 * «Mz 3 - Cuba» (Pereira) o «15 Water St, Cuba» (Nueva York): la dirección termina en «Cuba» a secas, no
 * nombra una ciudad conocida de la isla y su punto está al lado de uno de esos lugares. Un punto en Miami o
 * el país solo NO bastan: con eso entraba «Cárdenas, Cuba».
 */
function esOtraCuba(texto: string | null | undefined, punto: Punto): boolean {
  const partes = partesDeDireccion(String(texto ?? ''));
  if (partes.length < 2 || partes.at(-1) !== 'cuba') return false;
  const todo = ` ${partes.join(' ')} `;
  if (
    [...CIUDADES_A_SECAS, ...CIUDADES_CON_PAIS].some(
      ([codigo, ...ciudades]) => codigo === 'CU' && ciudades.some((x) => todo.includes(` ${x} `)),
    )
  )
    return false;
  const lat = numero(punto.lat);
  const lng = numero(punto.lng);
  return OTRAS_CUBAS.some(
    ([a, o]) =>
      Math.hypot((lat - a) * 111, (lng - o) * 111 * Math.cos((a * Math.PI) / 180)) <= KM_OTRA_CUBA,
  );
}

/**
 * C-LUGARES-SANCIONADOS: la regla ÚNICA para un lugar (una sugerencia, una dirección guardada, un punto
 * elegido). Mira el texto y el punto; con un punto fuera de los lugares bloqueados, el nombre de una
 * ciudad a secas no basta.
 */
export function lugarBloqueado(l: {
  direccion?: string | null;
  lat?: unknown;
  lng?: unknown;
}): string | null {
  const conPunto = Number.isFinite(numero(l.lat)) && Number.isFinite(numero(l.lng));
  return (
    puntoBloqueado(l.lat, l.lng) ??
    (esOtraCuba(l.direccion, l) ? null : paisDeDireccionBloqueado(l.direccion)) ??
    (conPunto ? null : ciudadBloqueadaASecas(l.direccion))
  );
}

/** Pares de coordenadas de un objeto: `lat`/`lng`, `lugarLat`/`lugarLng`, `negocio_lat`/`negocio_lng`… */
const LATITUD = /^(.*?)(lat|latitude|latitud)$/i;
const TEXTO_DE_LUGAR = /direccion|address/i;
const CIUDAD = /^(ciudad|city)$/i;
const PAIS = /^(pais|country|lugar_?pais)$/i;
const HONDO = 12;

/**
 * C-LUGARES-SANCIONADOS: recorre lo que mandó una pantalla (en cualquier nivel) y dice si trae un lugar
 * bloqueado: la clave del dato, o null. Así vale para toda ruta, también las que todavía no existen.
 * «Cuba» en la casilla de la ciudad, sola, es también un pueblo de Misuri: ahí decide el país o el punto.
 */
export function lugarBloqueadoEnDatos(datos: unknown, hondo = 0): string | null {
  if (!datos || typeof datos !== 'object' || hondo > HONDO) return null;
  if (Array.isArray(datos)) {
    for (const x of datos) {
      const r = lugarBloqueadoEnDatos(x, hondo + 1);
      if (r) return r;
    }
    return null;
  }
  const entradas = Object.entries(datos as Record<string, unknown>);
  const porClave = new Map(entradas);
  // Con un punto al lado, decide el punto («La Habana» es también un pueblo de Venezuela).
  const lngDe = (antes: string) =>
    ['lng', 'Lng', 'lon', 'Lon', 'longitude', 'Longitude', 'longitud', 'Longitud']
      .map((x) => porClave.get(antes + x))
      .find((x) => x != null);
  const puntos = entradas
    .filter(([k, v]) => LATITUD.test(k) && Number.isFinite(numero(v)))
    .map(([k, v]) => ({ lat: v, lng: lngDe(LATITUD.exec(k)?.[1] ?? '') }));
  const conPunto = puntos.length > 0;
  // Un punto sirve para UNA dirección: con dos direcciones o dos puntos no hay excepción.
  const direcciones = entradas.filter(
    ([k, v]) => TEXTO_DE_LUGAR.test(k) && typeof v === 'string' && v.trim(),
  );
  const suPunto = puntos.length === 1 && direcciones.length === 1 ? puntos[0] : undefined;
  for (const [clave, valor] of entradas) {
    // Las áreas dibujadas en el panel llegan como pares [lat, lng].
    if (
      clave === 'poligono' &&
      Array.isArray(valor) &&
      valor.some((p) => Array.isArray(p) && puntoBloqueado(p[0], p[1]))
    )
      return clave;
    if (valor && typeof valor === 'object') {
      const r = lugarBloqueadoEnDatos(valor, hondo + 1);
      if (r) return `${clave}.${r}`;
      continue;
    }
    const m = LATITUD.exec(clave);
    if (m) {
      if (puntoBloqueado(valor, lngDe(m[1] ?? ''))) return clave;
    }
    if (typeof valor !== 'string' || !valor.trim()) continue;
    if (
      TEXTO_DE_LUGAR.test(clave) &&
      !(suPunto && esOtraCuba(valor, suPunto)) &&
      (paisDeDireccionBloqueado(valor) || (!conPunto && ciudadBloqueadaASecas(valor)))
    )
      return clave;
    if (CIUDAD.test(clave) && valor.includes(',') && paisDeDireccionBloqueado(valor)) return clave;
    if (PAIS.test(clave) && paisDeDireccionBloqueado(valor)) return clave;
  }
  return null;
}

/** Lo que ve la persona: corto, normal y sin nombrar el lugar (C-LUGARES-SANCIONADOS). */
export const TEXTO_SIN_SERVICIO_EN_LUGAR = {
  es: 'No hay servicio en ese lugar. Escribe otra dirección.',
  en: 'There is no service at that location. Enter another address.',
  zh: '该地点暂无服务，请输入其他地址。',
} as const;

/** El aviso en el idioma de la pantalla (el panel y la app de Flex también van en chino). */
export function avisoSinServicio(idioma?: string): string {
  const pagina = (globalThis as { document?: { documentElement?: { lang?: string } } }).document;
  const de = pagina?.documentElement?.lang ?? '';
  if (de.startsWith('zh')) return TEXTO_SIN_SERVICIO_EN_LUGAR.zh;
  return (idioma ?? de).startsWith('es')
    ? TEXTO_SIN_SERVICIO_EN_LUGAR.es
    : TEXTO_SIN_SERVICIO_EN_LUGAR.en;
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

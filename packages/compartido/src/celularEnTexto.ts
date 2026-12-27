/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, Richard) — Venezuela. El detector de celulares del chat de
 * Camiones: «si alguien escribe un celular en el chat, sale debajo un aviso amarillo y amigable, sin
 * bloquear».
 *
 * Reconoce la FORMA completa de un celular venezolano, sin lista cerrada de prefijos (el 0422 salió
 * después que los demás y habría quedado fuera): cero, cuatro, dos dígitos y siete dígitos; o el
 * código del país (58, con o sin «+» o «00») y lo mismo, con o sin el cero. Con espacios, puntos,
 * guiones o paréntesis, escrito en letras («cero cuatro catorce…») y con la letra «o» por el cero.
 *
 * No avisa por un precio ni por una cédula: el grupo de dígitos tiene que ser EXACTAMENTE un celular.
 * Puro: lo usan el servidor (decide el aviso) y las pruebas.
 */
/* eslint-disable security/detect-non-literal-regexp, security/detect-unsafe-regex, security/detect-object-injection -- los patrones salen de las tablas fijas de este archivo (palabras de números), nunca de un usuario; el texto analizado es un mensaje de 300 caracteres como mucho, y los índices son de listas propias */

const UNIDADES: Record<string, string> = {
  cero: '0',
  uno: '1',
  un: '1',
  una: '1',
  dos: '2',
  tres: '3',
  cuatro: '4',
  cinco: '5',
  seis: '6',
  siete: '7',
  ocho: '8',
  nueve: '9',
};
const ESPECIALES: Record<string, string> = {
  diez: '10',
  once: '11',
  doce: '12',
  trece: '13',
  catorce: '14',
  quince: '15',
  dieciseis: '16',
  diecisiete: '17',
  dieciocho: '18',
  diecinueve: '19',
  veinte: '20',
  veintiuno: '21',
  veintiun: '21',
  veintidos: '22',
  veintitres: '23',
  veinticuatro: '24',
  veinticinco: '25',
  veintiseis: '26',
  veintisiete: '27',
  veintiocho: '28',
  veintinueve: '29',
};
const DECENAS: Record<string, string> = {
  treinta: '3',
  cuarenta: '4',
  cincuenta: '5',
  sesenta: '6',
  setenta: '7',
  ochenta: '8',
  noventa: '9',
};

const alternativas = (mapa: Record<string, string>) =>
  Object.keys(mapa)
    .sort((a, b) => b.length - a.length)
    .join('|');

const RE_DECENA_Y_UNIDAD = new RegExp(
  `(${alternativas(DECENAS)})\\s*y\\s*(${alternativas(UNIDADES)})`,
  'g',
);
const RE_DECENA = new RegExp(`(${alternativas(DECENAS)})`, 'g');
const RE_ESPECIAL = new RegExp(`(${alternativas(ESPECIALES)})`, 'g');
const RE_UNIDAD = new RegExp(`(?<![a-z])(${alternativas(UNIDADES)})(?![a-z])`, 'g');

/** El celular, ya sin separadores: 58 opcional (con 00 opcional), cero opcional, 4 y nueve dígitos más. */
const RE_CELULAR = /^(?:(?:00)?58)?0?4\d{9}$/;
/** Lo que puede ir entre los grupos de un mismo número. */
const RE_SEPARADOR = /^[\s.\-()_/·,+]*$/;

function sinAcentos(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** Pasa a dígitos lo que viene escrito en letras, sin tocar lo demás. */
function letrasADigitos(texto: string): string {
  let t = sinAcentos(texto.toLowerCase());
  // «cero4catorce»: se separan las letras pegadas a un dígito para que las palabras se reconozcan.
  t = t.replace(/(\d)([a-z])/g, '$1 $2').replace(/([a-z])(\d)/g, '$1 $2');
  t = t.replace(
    RE_DECENA_Y_UNIDAD,
    (_m, d: string, u: string) => `${DECENAS[d] ?? ''}${UNIDADES[u] ?? ''}`,
  );
  t = t.replace(RE_ESPECIAL, (m) => ESPECIALES[m] ?? m);
  t = t.replace(RE_DECENA, (m) => `${DECENAS[m] ?? ''}0`);
  t = t.replace(RE_UNIDAD, (m) => UNIDADES[m] ?? m);
  // La letra «o» suelta junto a un dígito es un cero disfrazado («o414», «0414 ooo oo oo»).
  t = t.replace(/(?<![a-z])o+(?![a-z])/g, (m) => '0'.repeat(m.length));
  return t;
}

interface Grupo {
  digitos: string;
  desde: number;
  hasta: number;
}

function grupos(texto: string): Grupo[] {
  const salida: Grupo[] = [];
  const re = /\d+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(texto))) {
    salida.push({ digitos: m[0], desde: m.index, hasta: m.index + m[0].length });
  }
  return salida;
}

/** Los tramos [desde, hasta) del texto que forman un celular. */
function tramosDeCelular(texto: string): Array<[number, number]> {
  const lista = grupos(texto);
  const tramos: Array<[number, number]> = [];
  let i = 0;
  while (i < lista.length) {
    const primero = lista[i];
    if (!primero) break;
    let junto = '';
    let hallado = -1;
    for (let j = i; j < lista.length; j += 1) {
      const actual = lista[j];
      const anterior = lista[j - 1];
      if (!actual) break;
      if (j > i && anterior && !RE_SEPARADOR.test(texto.slice(anterior.hasta, actual.desde))) break;
      junto += actual.digitos;
      if (junto.length > 15) break;
      if (RE_CELULAR.test(junto)) hallado = j;
    }
    const ultimo = hallado >= 0 ? lista[hallado] : undefined;
    if (ultimo) {
      tramos.push([primero.desde, ultimo.hasta]);
      i = hallado + 1;
    } else {
      i += 1;
    }
  }
  return tramos;
}

/** ¿El texto trae un celular venezolano, en cualquiera de sus formas? */
export function traeCelular(texto: string | null | undefined): boolean {
  if (!texto) return false;
  return tramosDeCelular(letrasADigitos(texto)).length > 0;
}

/**
 * ¿Este mensaje completa un celular que la misma persona empezó en su mensaje anterior?
 * («0414 000» y después «00 00»). Solo cuenta si ninguno de los dos lo traía entero.
 */
export function completaCelular(anterior: string | null | undefined, actual: string): boolean {
  if (!anterior || traeCelular(anterior) || traeCelular(actual)) return false;
  return traeCelular(`${anterior} ${actual}`);
}

/**
 * El texto con los celulares escritos en dígitos tapados («•••• ••• •• ••»). Para el interruptor
 * «tapar el número antes del acuerdo»; lo escrito en letras no se tapa (solo se avisa).
 */
export function taparCelulares(texto: string): string {
  const tramos = tramosDeCelular(texto);
  if (tramos.length === 0) return texto;
  let salida = '';
  let cursor = 0;
  for (const [desde, hasta] of tramos) {
    salida += texto.slice(cursor, desde) + texto.slice(desde, hasta).replace(/\d/g, '•');
    cursor = hasta;
  }
  return salida + texto.slice(cursor);
}

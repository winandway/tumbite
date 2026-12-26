/**
 * C-LIMITES-D1 (16 dic 2026). Todos los países. Los topes de Cloudflare D1 que SQLite no trae: la
 * base de pruebas (`pruebas/d1.ts`) los copia para que una consulta que D1 rechaza falle también en
 * las pruebas, y las consultas que arman patrones con lo que escribe una persona los respetan aquí.
 *
 * Medidos en producción el 16 dic 2026 con lecturas de constantes (sin tocar ninguna tabla): justo en
 * el tope pasa, uno más falla con el mensaje anotado. La documentación de D1 dice 32 argumentos por
 * función; lo medido es 127, y manda lo medido.
 *
 * Por qué existe: la pregunta corta (C-PREGUNTA-CORTA) pasó todas las pruebas y en producción fallaba
 * en cada llamada de Driver y del restaurante (C-LIMITE-PROFUNDIDAD). Al buscar dónde más vivía el
 * mismo fallo salieron búsquedas que respondían 500 con un texto de más de 48 letras y la alerta del
 * saldo promocional, que fallaba siempre, ya con el saldo entregado.
 */
export const LIMITES_D1 = {
  /** «Expression tree is too large (maximum depth 100)». SQLite trae 1000. */
  exprDepth: 100,
  /** «too many terms in compound SELECT». SQLite trae 500. */
  compoundSelect: 5,
  /** «too many columns in result set». SQLite trae 2000. */
  column: 100,
  /** «too many arguments on function …». SQLite trae 1000. */
  functionArg: 127,
  /** «LIKE or GLOB pattern too complex» (en bytes). SQLite trae 50 000. */
  likePatternLength: 50,
  /** «statement too long» (en bytes). SQLite trae mil millones. */
  sqlLength: 100_000,
} as const;

/**
 * C-MESAS-CTE: las mesas que puede llevar abiertas una consulta al resolver un nombre de su WITH. SQLite 3.54.1
 * (el de Node 24.24, el de la nube) rechaza desde 100. La más cargada del servidor lleva 60. Lo aplica `pruebas/d1.ts`.
 */
export const MESAS_CTE_MAX = 75;

/** El largo máximo de un patrón LIKE o GLOB en D1, en bytes (no en letras: «ñ» pesa dos). */
export const LIKE_MAX_BYTES_D1 = LIMITES_D1.likePatternLength;

const codificador = new TextEncoder();
export const bytesUtf8 = (s: string) => codificador.encode(s).length;

/** Dónde puede estar lo buscado: en cualquier parte, al comienzo o al final. */
export type FormaLike = 'contiene' | 'empieza' | 'termina';

/**
 * Lo que va entre los comodines de un patrón LIKE armado con lo que escribió alguien, recortado para
 * que el patrón entero (con sus «%») nunca pase de los 50 bytes de D1. Con `escapar` (lo normal)
 * cada «\», «%» y «_» va con su «\» delante: la consulta lleva `ESCAPE '\'`. Se recorta por letras
 * enteras y sin separar un escape de lo que escapa: para «termina» se queda el final (es lo que tiene
 * que coincidir); para lo demás, el comienzo. Un texto recortado encuentra lo mismo o un poco más,
 * nunca un error. Sirve tal cual para las consultas que pegan los comodines en SQL
 * (`LIKE '%' || ? || '%'`).
 */
export function textoParaLike(
  texto: string,
  forma: FormaLike,
  { escapar = true }: { escapar?: boolean } = {},
): string {
  const comodines = forma === 'contiene' ? 2 : 1;
  const cabe = LIKE_MAX_BYTES_D1 - comodines;
  const piezas = Array.from(texto, (letra) =>
    escapar && (letra === '\\' || letra === '%' || letra === '_') ? `\\${letra}` : letra,
  );
  if (forma === 'termina') piezas.reverse();
  const elegidas: string[] = [];
  let usados = 0;
  for (const pieza of piezas) {
    const peso = bytesUtf8(pieza);
    if (usados + peso > cabe) break;
    elegidas.push(pieza);
    usados += peso;
  }
  if (forma === 'termina') elegidas.reverse();
  return elegidas.join('');
}

/** El patrón LIKE entero («%texto%», «texto%» o «%texto»), que nunca pasa de los 50 bytes de D1. */
export function patronLike(
  texto: string,
  forma: FormaLike,
  opciones: { escapar?: boolean } = {},
): string {
  const medio = textoParaLike(texto, forma, opciones);
  if (forma === 'empieza') return `${medio}%`;
  if (forma === 'termina') return `%${medio}`;
  return `%${medio}%`;
}

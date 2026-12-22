import { GRUPO_DE, SINONIMOS } from './sinonimos';

/**
 * Las «ideas» de una búsqueda (C-DOCS-BUSCADOR-BILINGUE): lo que se escribió, partido en palabras y
 * frases del diccionario, con sus equivalentes en los dos idiomas. Vive aparte del motor para que lo
 * use también la ayuda interna del panel sin cargar el índice de Docs.
 */

/** Sin acentos ni mayúsculas, para que «pago movil» encuentre «pago móvil». */
export const normalizar = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Palabras de relleno que no ayudan a encontrar una guía («cómo», «de», «the»…). */
export const RELLENO = new Set([
  'a',
  'al',
  'como',
  'con',
  'de',
  'del',
  'el',
  'en',
  'la',
  'las',
  'lo',
  'los',
  'mi',
  'mis',
  'por',
  'que',
  'se',
  'su',
  'tu',
  'un',
  'una',
  'y',
  'the',
  'an',
  'and',
  'how',
  'do',
  'i',
  'is',
  'my',
  'to',
  'of',
  'in',
  'on',
  'for',
  'your',
]);

/**
 * C-FLEX-DOCS-CHINO: el chino no separa las palabras con espacios. Cada carácter chino es su propia
 * pieza (el motor exige todas, así «运单号» encuentra lo que dice 运单号); lo demás, como siempre.
 */
export const PALABRA = /\p{Script=Han}|(?:(?!\p{Script=Han})[\p{L}\p{N}])+/gu;

const separar = (texto: string) =>
  [...normalizar(texto).matchAll(/\p{Script=Han}|[a-z0-9ñ]+/gu)].map((m) => m[0]);

/** Las palabras de lo que se escribió en el buscador, sin las de relleno. */
export function palabrasDeBusqueda(texto: string): string[] {
  const todas = separar(texto);
  const utiles = todas.filter((p) => !RELLENO.has(p));
  return utiles.length ? utiles : todas;
}

/** Cada «idea» de la búsqueda: lo que se escribió y, si está en el diccionario, sus equivalentes. */
export type Idea = { escrito: string; equivalentes: readonly string[] };

const FRASE_MAS_LARGA = Math.max(...SINONIMOS.flat().map((p) => p.split(' ').length));

/** Cuántas letras hay que cambiar para pasar de una palabra a la otra (Levenshtein). */
export function distancia(a: string, b: string): number {
  let previa = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const fila = [i];
    for (let j = 1; j <= b.length; j++) {
      fila.push(
        Math.min(
          (previa.at(j) ?? 0) + 1,
          (fila.at(j - 1) ?? 0) + 1,
          (previa.at(j - 1) ?? 0) + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1),
        ),
      );
    }
    previa = fila;
  }
  return previa.at(-1) ?? 0;
}

/** El grupo de la palabra del diccionario más parecida (un error; dos en las de 8 letras o más). */
function parecidaDelDiccionario(p: string): readonly string[] | undefined {
  if (p.length < 5) return undefined;
  const tope = p.length >= 8 ? 2 : 1;
  let mejor: { d: number; grupo: readonly string[] } | undefined;
  for (const [palabra, grupo] of GRUPO_DE) {
    // El error nunca va en la primera letra: «descargar» no es «recargar».
    if (palabra.charAt(0) !== p.charAt(0)) continue;
    if (palabra.includes(' ') || Math.abs(palabra.length - p.length) > tope) continue;
    const d = distancia(p, palabra);
    if (d <= tope && (!mejor || d < mejor.d)) mejor = { d, grupo };
  }
  return mejor?.grupo;
}

/** Parte lo escrito en ideas, juntando las frases del diccionario («top up», «pago movil»). */
export function ideasDeBusqueda(texto: string): Idea[] {
  const todas = separar(texto);
  const ideas: Idea[] = [];
  for (let i = 0; i < todas.length;) {
    let tomada = false;
    for (let n = Math.min(FRASE_MAS_LARGA, todas.length - i); n >= 1; n--) {
      const frase = todas.slice(i, i + n).join(' ');
      const grupo = GRUPO_DE.get(frase);
      if (grupo && (n > 1 || !RELLENO.has(frase))) {
        ideas.push({ escrito: frase, equivalentes: grupo });
        i += n;
        tomada = true;
        break;
      }
    }
    if (!tomada) {
      const p = todas.at(i) ?? '';
      // Mal escrita («biletera»): sus equivalentes salen de la palabra más parecida del diccionario.
      ideas.push({ escrito: p, equivalentes: parecidaDelDiccionario(p) ?? [] });
      i++;
    }
  }
  const utiles = ideas.filter((x) => x.equivalentes.length || !RELLENO.has(x.escrito));
  const final = utiles.length ? utiles : ideas;
  // La última palabra a medio escribir («walle», «trac») también trae a sus equivalentes.
  const ultima = final.at(-1);
  if (ultima && !ultima.equivalentes.length && ultima.escrito.length >= 4) {
    const grupos = new Set(
      [...GRUPO_DE.entries()]
        .filter(([p]) => !p.includes(' ') && p.startsWith(ultima.escrito))
        .map(([, g]) => g),
    );
    if (grupos.size) ultima.equivalentes = [...grupos].flat();
  }
  return final;
}

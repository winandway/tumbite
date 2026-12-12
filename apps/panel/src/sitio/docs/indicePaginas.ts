import { type Idioma, enIdioma } from '@tumbite/compartido';
import { entradaDe, entradasDeRuta, esPaginaDeLugar } from './paginasBuscador';

/**
 * C-BUSCADOR-TODO-EL-SITIO (12 dic 2026): el índice de las páginas públicas sale de la página REAL.
 *
 * Al compilar, el prearmado dibuja cada página pública y le pasa su HTML a `extraerPagina`: de ahí
 * salen el título, el resumen, los encabezados y el texto de cada bloque. Se guarda en
 * `/buscador/paginas-<idioma>.json` y el buscador de Docs lo baja la primera vez que alguien busca.
 * Nadie escribe ese índice a mano: si la página cambia, el índice cambia con ella.
 */

/** Un trozo de la página: su encabezado y el texto que le sigue. */
export type BloquePagina = { encabezado: string; texto: string };

export type PaginaIndice = {
  ruta: string;
  ancla?: string;
  titulo: string;
  resumen: string;
  bloques: BloquePagina[];
};

/** Una página lista para buscar: lo extraído más su sección y sus palabras clave. */
export type PaginaParaBuscar = PaginaIndice & { seccion: string; claves: readonly string[] };

/** Dónde queda el índice de cada idioma en el sitio publicado. */
export const rutaDelIndice = (idioma: Idioma) => `/buscador/paginas-${idioma}.json`;

/** Tope de texto por bloque y por página: el índice viaja al navegador. */
// C-PAQUETE-TOPE: el paquete publicado va justo de peso; con esto cada índice ronda los 100 KB.
const TOPE_BLOQUE = 600;
const TOPE_PAGINA = 3500;
// Las páginas de país y de ciudad son cincuenta y dicen casi lo mismo: basta su presentación.
const TOPE_LUGAR = 400;

const ENTIDADES = new Map([
  ['amp', '&'],
  ['lt', '<'],
  ['gt', '>'],
  ['quot', '"'],
  ['apos', "'"],
  ['nbsp', ' '],
]);

const texto = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/g, (todo, n: string) => ENTIDADES.get(n) ?? todo)
    .replace(/\s+/g, ' ')
    .trim();

/** Lo que no es contenido para leer: dibujos, guiones, menús, formularios y botones. */
const quitarRuido = (html: string) =>
  html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(
      /<(script|style|svg|nav|form|button|select|footer|aside|header|kbd)\b[\s\S]*?<\/\1>/g,
      ' ',
    );

/** El contenido de la página: lo que va dentro de <main>, o todo si no hay. */
function contenido(html: string, ancla?: string): string {
  const main = /<main\b[^>]*>([\s\S]*)<\/main>/.exec(html)?.[1] ?? html;
  if (!ancla) return main;
  // El trozo de la página con esa ancla: desde su etiqueta hasta la siguiente sección.
  const inicio = [...main.matchAll(/<section\b[^>]*\bid="([^"]+)"/g)].find(
    (m) => m[1] === ancla,
  )?.index;
  if (inicio === undefined) return '';
  const resto = main.slice(inicio);
  const fin = resto.slice(1).search(/<section\b[^>]*\bid="/);
  return fin < 0 ? resto : resto.slice(0, fin + 1);
}

/**
 * Lee el HTML de una página ya dibujada y devuelve lo que el buscador necesita. Devuelve null si la
 * página no trae título (o si el ancla pedida no existe): eso es un fallo y quien llama lo dice.
 */
export function extraerPagina(html: string, ruta: string, ancla?: string): PaginaIndice | null {
  const tope = esPaginaDeLugar(ruta) ? TOPE_LUGAR : TOPE_PAGINA;
  const cuerpo = quitarRuido(contenido(html, ancla));
  const partes = cuerpo.split(/<h([1-4])\b[^>]*>([\s\S]*?)<\/h\1>/);
  // split con dos grupos: [antes, nivel, encabezado, despues, nivel, encabezado, despues…]
  const encabezados: { titulo: string; html: string }[] = [];
  for (let i = 1; i < partes.length; i += 3)
    encabezados.push({ titulo: texto(partes[i + 1] ?? ''), html: partes[i + 2] ?? '' });
  const primero = encabezados.shift();
  if (!primero?.titulo) return null;
  const resumen = texto(/<p\b[^>]*>([\s\S]*?)<\/p>/.exec(primero.html)?.[1] ?? '');
  const bloques: BloquePagina[] = [];
  let total = 0;
  for (const b of [{ titulo: '', html: primero.html }, ...encabezados]) {
    const t = texto(b.html).slice(0, TOPE_BLOQUE);
    if (!t && !b.titulo) continue;
    if (total + t.length > tope) break;
    total += t.length;
    bloques.push({ encabezado: b.titulo, texto: t });
  }
  return { ruta, ...(ancla ? { ancla } : {}), titulo: primero.titulo, resumen, bloques };
}

/** Todas las entradas de una dirección (la página y sus anclas), sacadas de su HTML. */
export function extraerEntradas(
  html: string,
  ruta: string,
): { paginas: PaginaIndice[]; faltan: string[] } {
  const paginas: PaginaIndice[] = [];
  const faltan: string[] = [];
  for (const e of entradasDeRuta(ruta)) {
    const p = extraerPagina(html, ruta, e.ancla);
    if (p) paginas.push(p);
    else if (!e.opcional) faltan.push(e.ancla ? `${ruta}#${e.ancla}` : ruta);
  }
  return { paginas, faltan };
}

/** Suma a lo extraído la sección y las palabras clave de cada página, en el idioma pedido. */
export function paginasParaBuscar(
  extraidas: readonly PaginaIndice[],
  idioma: Idioma,
): PaginaParaBuscar[] {
  return extraidas.flatMap((p) => {
    const e = entradaDe(p.ruta, p.ancla);
    return e ? [{ ...p, seccion: enIdioma(e.seccion, idioma), claves: e.claves }] : [];
  });
}

const cache = new Map<Idioma, Promise<PaginaParaBuscar[]>>();

/**
 * Baja el índice de páginas del idioma (una sola vez). Si no se puede, el buscador sigue con las
 * guías y lo dice en la consola: nunca rompe la página.
 */
export function cargarPaginas(idioma: Idioma): Promise<PaginaParaBuscar[]> {
  const hecha = cache.get(idioma);
  if (hecha) return hecha;
  const nueva = fetch(rutaDelIndice(idioma))
    .then(async (r) => {
      if (!r.ok) throw new Error(`estado ${r.status}`);
      const d = (await r.json()) as { paginas?: PaginaIndice[] };
      return paginasParaBuscar(d.paginas ?? [], idioma);
    })
    .catch((e: unknown) => {
      console.warn('[docs] no se pudo bajar el índice de páginas del buscador:', e);
      // Se deja volver a intentar en la próxima búsqueda.
      cache.delete(idioma);
      return [] as PaginaParaBuscar[];
    });
  cache.set(idioma, nueva);
  return nueva;
}

import MiniSearch, { type Query, type SearchOptions } from 'minisearch';
import type { Guia, SeccionDocs } from './guias';
import type { PaginaParaBuscar } from './indicePaginas';
import { esPaginaDeLugar } from './paginasBuscador';
import { type Idea, PALABRA, RELLENO, distancia, ideasDeBusqueda, normalizar } from './ideas';

export { ideasDeBusqueda, normalizar, palabrasDeBusqueda } from './ideas';

/**
 * El buscador de Docs (C-DOCS-BUSCADOR, 14 nov; motor nuevo C-DOCS-BUSCADOR-MOTOR, 15 nov 2026).
 *
 * Corre entero en el navegador con MiniSearch (código libre, licencia MIT): un índice invertido
 * con puntaje BM25+, búsqueda por el comienzo de la palabra y tolerancia a errores de escritura.
 * Nada va a un servicio externo ni a la base. Ficha: docs/investigaciones-rea/2026-11-15-docs-buscador-y-lupa.md
 *
 * C-BUSCADOR-TODO-EL-SITIO (12 dic 2026, orden de Richard: «el buscador es muy malo»). Tres cambios,
 * con la ficha docs/investigaciones-rea/2026-12-12-docs-buscador-todo-el-sitio.md:
 *  1. El índice trae también las páginas públicas (marca, calculadora, cómo funciona…) y las
 *     secciones de Docs, no solo las guías.
 *  2. Lo exacto siempre gana: primero se busca la palabra tal cual, por su comienzo o por un
 *     equivalente. Solo si así no sale NADA se prueba con un error de escritura, y el error nunca va
 *     en la primera letra. Antes «bran» traía «gran» y «descargar» traía «recargar».
 *  3. Cada resultado trae el fragmento donde aparece la palabra.
 */

/** Guías que nombran palabras de búsqueda como ejemplo (C-DOCS-LUPA): pesan menos. */
const GUIAS_QUE_CITAN_EJEMPLOS = new Set(['search-docs-and-zoom']);

type Doc = {
  id: string;
  titulo: string;
  claves: string;
  resumen: string;
  preguntas: string;
  encabezados: string;
  pasos: string;
  texto: string;
};

/** Un texto partido en trozos, con los que coincidieron marcados para resaltarlos. */
export type Trozo = { texto: string; marca: boolean };

/** El pedazo del contenido donde aparece lo buscado, y bajo qué encabezado está. */
export type Fragmento = { encabezado: string; trozos: Trozo[] };

/** Un resultado del buscador: una guía, una sección de Docs o una página pública. */
export type Hallazgo = {
  tipo: 'guia' | 'seccion' | 'pagina';
  /** A dónde lleva (sin el prefijo del idioma). */
  enlace: string;
  titulo: string;
  resumen: string;
  /** La sección bajo la que se muestra («Marca», «Para conductores»…). */
  etiqueta: string;
  /** Para dibujar el ícono de la guía. */
  icono: string;
  seccion?: SeccionDocs;
  guia?: Guia;
  /** Las palabras del contenido que coincidieron (normalizadas), para resaltarlas. */
  terminos: string[];
  fragmento: Fragmento | null;
  /** No hubo nada exacto: se encontró corrigiendo un error de escritura. */
  aproximado: boolean;
};

export type Resultado = {
  seccion: SeccionDocs;
  guia: Guia;
  /** Las palabras de la guía que coincidieron (normalizadas), para resaltarlas. */
  terminos: string[];
};

const CAMPOS = [
  'titulo',
  'claves',
  'resumen',
  'preguntas',
  'encabezados',
  'pasos',
  'texto',
] as const;
/** El título y las palabras clave pesan más; después encabezados, resumen y preguntas. */
const PESOS = {
  titulo: 5,
  claves: 5,
  encabezados: 3,
  resumen: 2,
  preguntas: 2,
  pasos: 1,
  texto: 1,
};

type Base = Omit<Hallazgo, 'terminos' | 'fragmento' | 'aproximado'> & {
  /** Los textos donde se busca el fragmento, en orden de preferencia. */
  textos: { encabezado: string; texto: string }[];
};
type Indice = { motor: MiniSearch<Doc>; porId: Map<string, Base>; vocabulario: Set<string> };

const SIN_PAGINAS: readonly PaginaParaBuscar[] = [];
const indices = new WeakMap<readonly SeccionDocs[], WeakMap<readonly PaginaParaBuscar[], Indice>>();

const HAN = /\p{Script=Han}/u;
const partirComoSiempre = MiniSearch.getDefault('tokenize') as (texto: string) => string[];

/** El índice de un idioma se arma una sola vez, la primera vez que alguien busca. */
function indice(secciones: readonly SeccionDocs[], paginas: readonly PaginaParaBuscar[]): Indice {
  let deSecciones = indices.get(secciones);
  if (!deSecciones) indices.set(secciones, (deSecciones = new WeakMap()));
  const hecho = deSecciones.get(paginas);
  if (hecho) return hecho;
  const vocabulario = new Set<string>();
  const motor = new MiniSearch<Doc>({
    fields: [...CAMPOS],
    // C-FLEX-DOCS-CHINO: en un texto con chino, cada carácter chino es su propia pieza; los demás
    // textos se parten como siempre (el orden de los resultados en español e inglés no cambia).
    tokenize: (texto) =>
      HAN.test(texto) ? (texto.match(PALABRA) ?? []) : partirComoSiempre(texto),
    processTerm: (t) => {
      const n = normalizar(t);
      if (RELLENO.has(n)) return null;
      vocabulario.add(n);
      return n;
    },
    // Lo escrito ya llega partido en palabras normalizadas.
    searchOptions: { processTerm: (t) => normalizar(t) },
  });
  const porId = new Map<string, Base>();
  const sumar = (doc: Doc, base: Base) => {
    if (porId.has(doc.id)) return;
    porId.set(doc.id, base);
    motor.add(doc);
  };
  for (const s of secciones) {
    sumar(
      {
        id: `seccion:${s.id}`,
        titulo: s.titulo,
        claves: '',
        resumen: '',
        preguntas: '',
        encabezados: '',
        pasos: '',
        texto: '',
      },
      {
        tipo: 'seccion',
        enlace: `/docs/${s.id}`,
        titulo: s.titulo,
        resumen: s.guias
          .slice(0, 3)
          .map((g) => g.titulo)
          .join(' · '),
        etiqueta: 'Docs',
        icono: s.id,
        seccion: s,
        textos: [],
      },
    );
    for (const g of s.guias) {
      const cuerpo = [
        ...(g.explicacion ?? []),
        g.nota ?? '',
        ...(g.capturas ?? []).map((c) => c.pie),
      ];
      sumar(
        {
          id: `${s.id}/${g.id}`,
          titulo: g.titulo,
          claves: '',
          resumen: g.resumen,
          preguntas: (g.preguntas ?? []).join(' '),
          encabezados: '',
          pasos: g.pasos.join(' '),
          texto: cuerpo.join(' '),
        },
        {
          tipo: 'guia',
          enlace: `/docs/${s.id}/${g.id}`,
          titulo: g.titulo,
          resumen: g.resumen,
          etiqueta: s.titulo,
          icono: g.id,
          seccion: s,
          guia: g,
          textos: [g.resumen, ...g.pasos, ...cuerpo, ...(g.preguntas ?? [])].map((texto) => ({
            encabezado: '',
            texto,
          })),
        },
      );
    }
  }
  for (const p of paginas) {
    const enlace = p.ancla ? `${p.ruta}#${p.ancla}` : p.ruta;
    sumar(
      {
        id: `pagina:${enlace}`,
        titulo: p.titulo,
        claves: p.claves.join(' '),
        resumen: p.resumen,
        preguntas: '',
        encabezados: p.bloques.map((b) => b.encabezado).join(' '),
        pasos: '',
        texto: p.bloques.map((b) => b.texto).join(' '),
      },
      {
        tipo: 'pagina',
        enlace,
        titulo: p.titulo,
        resumen: p.resumen,
        etiqueta: p.seccion,
        icono: `pagina:${p.ruta}`,
        textos: [
          { encabezado: '', texto: p.resumen },
          ...p.bloques.map((b) => ({ encabezado: b.encabezado, texto: b.texto })),
          ...p.bloques.map((b) => ({ encabezado: '', texto: b.encabezado })),
        ],
      },
    );
  }
  const listo = { motor, porId, vocabulario };
  deSecciones.set(paginas, listo);
  return listo;
}

/** La palabra escrita busca tal cual y por su comienzo. Sin errores: lo exacto siempre gana. */
const comoEscrita: SearchOptions = { prefix: true, fuzzy: false, boost: PESOS };
/** Los equivalentes del diccionario van completos (sin comienzo: «tip» no debe traer «tipo»). */
const comoEquivalente: SearchOptions = {
  prefix: false,
  // C-SALDO-CONDUCTOR (17 nov 2026): un error solo en las palabras de 8 letras o más (el plural de
  // «billetera»). Antes «cartera», equivalente de «wallet», traía «carrera» y la guía del saldo
  // del conductor le ganaba a la de la billetera.
  fuzzy: (t) => (t.length >= 8 ? 1 : false),
  // Lo escrito tal cual pesa más que su equivalente del otro idioma.
  boost: Object.fromEntries(Object.entries(PESOS).map(([k, v]) => [k, v * 0.6])),
};
/** Una palabra corregida (error de escritura) pesa menos que una exacta. */
const comoCorregida: SearchOptions = {
  prefix: false,
  fuzzy: false,
  boost: Object.fromEntries(Object.entries(PESOS).map(([k, v]) => [k, v * 0.4])),
};

function consultaDeIdea(idea: Idea, corregidas: readonly string[] = []): Query {
  const variantes: Query[] = [{ ...comoEscrita, queries: [idea.escrito], combineWith: 'AND' }];
  for (const e of idea.equivalentes) {
    if (e === idea.escrito) continue;
    variantes.push({ ...comoEquivalente, queries: [e], combineWith: 'AND' });
  }
  for (const c of corregidas)
    variantes.push({ ...comoCorregida, queries: [c], combineWith: 'AND' });
  return { combineWith: 'OR', queries: variantes };
}

/** Cuántas palabras parecidas se prueban por cada palabra mal escrita. */
const CORRECCIONES = 4;

/**
 * Las palabras del contenido que se parecen a una mal escrita. Como en los buscadores grandes:
 * ningún error en palabras de menos de 4 letras, uno de 4 a 7, dos desde 8, y nunca en la primera
 * letra. Solo se devuelven las más cercanas.
 */
function corregir(palabra: string, vocabulario: ReadonlySet<string>): string[] {
  if (palabra.length < 4 || palabra.includes(' ')) return [];
  const tope = palabra.length >= 8 ? 2 : 1;
  let mejor = tope + 1;
  let cercanas: string[] = [];
  for (const v of vocabulario) {
    if (v.charAt(0) !== palabra.charAt(0) || Math.abs(v.length - palabra.length) > tope) continue;
    const d = distancia(palabra, v);
    if (d === 0 || d > tope || d > mejor) continue;
    if (d < mejor) {
      mejor = d;
      cercanas = [];
    }
    cercanas.push(v);
  }
  return cercanas.slice(0, CORRECCIONES);
}

/** Cuántas letras lleva el fragmento antes y después de la palabra encontrada. */
const ANTES = 50;
const DESPUES = 110;

/** El primer texto donde aparece una palabra encontrada, recortado alrededor de ella. */
function fragmentoDe(textos: Base['textos'], terminos: readonly string[]): Fragmento | null {
  if (!terminos.length) return null;
  const buscados = new Set(terminos);
  for (const { encabezado, texto } of textos) {
    let en = -1;
    for (const m of texto.matchAll(PALABRA))
      if (buscados.has(normalizar(m[0]))) {
        en = m.index;
        break;
      }
    if (en < 0) continue;
    let desde = Math.max(0, en - ANTES);
    let hasta = Math.min(texto.length, en + DESPUES);
    // Se corta en un espacio, no a media palabra.
    if (desde > 0) desde = texto.indexOf(' ', desde) + 1 || desde;
    if (hasta < texto.length)
      hasta = texto.lastIndexOf(' ', hasta) > en ? texto.lastIndexOf(' ', hasta) : hasta;
    const recorte = `${desde > 0 ? '… ' : ''}${texto.slice(desde, hasta).trim()}${hasta < texto.length ? ' …' : ''}`;
    return { encabezado, trozos: resaltar(recorte, terminos) };
  }
  return null;
}

/**
 * Busca en las guías, las secciones de Docs y las páginas públicas, ordenado por relevancia. Cada idea
 * tiene que aparecer (por sí misma o por un equivalente); si así no sale nada, basta con que aparezca
 * alguna. Solo cuando no hay nada exacto se prueba corrigiendo errores de escritura.
 */
export function buscarEnDocs(
  secciones: readonly SeccionDocs[],
  paginas: readonly PaginaParaBuscar[],
  texto: string,
): Hallazgo[] {
  const ideas = ideasDeBusqueda(texto);
  if (!ideas.length) return [];
  const { motor, porId, vocabulario } = indice(secciones, paginas);
  // La guía de cómo buscar cita palabras de ejemplo («wallet», «biletera»): no debe salir primero
  // cuando alguien busca la billetera. Las páginas de ciudades son muchas y parecidas: pesan menos.
  const opciones = {
    boostDocument: (id: unknown) => {
      const base = porId.get(String(id));
      if (base?.guia && GUIAS_QUE_CITAN_EJEMPLOS.has(base.guia.id)) return 0.2;
      if (base?.tipo === 'pagina' && esPaginaDeLugar(base.enlace)) return 0.35;
      // La página principal de un tema (Flex, la marca, la calculadora) va antes que sus guías.
      if (base?.tipo === 'pagina') return 1.6;
      return 1;
    },
  };
  const buscar = (correcciones?: ReadonlyMap<string, string[]>) => {
    const consulta = (combineWith: 'AND' | 'OR'): Query => ({
      combineWith,
      queries: ideas.map((i) => consultaDeIdea(i, correcciones?.get(i.escrito))),
    });
    const todas = motor.search(consulta('AND'), opciones);
    return todas.length || ideas.length < 2 ? todas : motor.search(consulta('OR'), opciones);
  };
  let encontrados = buscar();
  let aproximado = false;
  if (!encontrados.length) {
    const correcciones = new Map(ideas.map((i) => [i.escrito, corregir(i.escrito, vocabulario)]));
    if ([...correcciones.values()].some((c) => c.length)) {
      encontrados = buscar(correcciones);
      aproximado = encontrados.length > 0;
    }
  }
  return encontrados.flatMap((r) => {
    const base = porId.get(String(r.id));
    if (!base) return [];
    const { textos, ...resto } = base;
    return [{ ...resto, terminos: r.terms, fragmento: fragmentoDe(textos, r.terms), aproximado }];
  });
}

/** Solo las guías (así buscan las «guías relacionadas» y las pruebas de siempre). */
export function buscarGuias(secciones: readonly SeccionDocs[], texto: string): Resultado[] {
  return buscarEnDocs(secciones, SIN_PAGINAS, texto).flatMap((h) =>
    h.tipo === 'guia' && h.guia && h.seccion
      ? [{ seccion: h.seccion, guia: h.guia, terminos: h.terminos }]
      : [],
  );
}

/** Las piezas de un texto en orden: cada palabra (o carácter chino) y lo que va entre ellas. */
const TROZO = /\p{Script=Han}|(?:(?!\p{Script=Han})[\p{L}\p{N}])+|[^\p{L}\p{N}]+/gu;

/** Un texto partido en trozos, con los que coincidieron marcados para resaltarlos. */
export function resaltar(texto: string, terminos: readonly string[]): Trozo[] {
  if (!terminos.length) return [{ texto, marca: false }];
  const buscados = new Set(terminos);
  // C-FLEX-DOCS-CHINO: en chino se marca carácter por carácter (cada uno es una pieza del motor).
  return (texto.match(TROZO) ?? []).map((trozo) => ({
    texto: trozo,
    marca: buscados.has(normalizar(trozo)),
  }));
}

/**
 * Lo que se guarda de una búsqueda sin resultado: sin acentos, en minúsculas, corto. Devuelve null
 * si es muy corta o si puede traer un dato personal (un correo, un teléfono, un número largo).
 */
export function terminoParaRegistrar(texto: string): string | null {
  const limpio = normalizar(texto).replace(/\s+/g, ' ').trim();
  if (limpio.length < 3 || limpio.length > 60) return null;
  if (/@|\d{4,}|https?:|www\./.test(limpio)) return null;
  if (!/[a-zñ]{3,}/.test(limpio)) return null;
  return limpio;
}

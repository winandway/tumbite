// C-PAQUETE-SIN-PIEZAS-AJENAS (30 dic 2026): lo que NO puede aparecer en el paquete de iPhone de la app
// de clientes. No es una lista escrita a mano: sale del código. Se juntan todos los textos de las tres
// apps y de las piezas comunes, y se quitan los que la variante «viajes» lleva de verdad después de la
// poda. Lo que queda es de otro servicio o de otra app; si uno está en el paquete, algo ajeno viajó.
// Así una pantalla nueva queda vigilada sola, sin acordarse de anotarla.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const requerir = createRequire(import.meta.url);
const poda = requerir('../../plugins/poda-variante.cjs');
const { INDICES } = requerir('../../plugins/importes-directos.cjs');
const { default: traverse } = requerir('@babel/traverse');
const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CARPETAS = [
  'apps/cliente/src',
  'apps/repartidor/src',
  'apps/restaurante/src',
  'packages/movil/src',
  'packages/compartido/src',
];

function archivos(carpeta) {
  return readdirSync(carpeta).flatMap((n) => {
    const f = join(carpeta, n);
    if (statSync(f).isDirectory()) return archivos(f);
    return /\.tsx?$/.test(n) && !/\.(test|web|d)\.tsx?$/.test(n) ? [f] : [];
  });
}

/** Los textos de un código ya leído (sin comentarios, tipos ni rutas de importación). */
function textosDe(ast, a) {
  const sumar = (s) => {
    const limpio = s?.replace(/\s+/g, ' ').trim();
    if (limpio) a.add(limpio);
  };
  traverse(ast, {
    TSType: (c) => c.skip(),
    TSTypeAliasDeclaration: (c) => c.skip(),
    TSInterfaceDeclaration: (c) => c.skip(),
    ImportDeclaration: (c) => c.skip(),
    ExportAllDeclaration: (c) => c.skip(),
    StringLiteral: (c) => sumar(c.node.value),
    TemplateElement: (c) => sumar(c.node.value.cooked),
    JSXText: (c) => sumar(c.node.value),
    // El nombre de un campo (`foto_vehiculo: …`) y una expresión regular también viajan como texto.
    ObjectProperty: (c) => {
      if (!c.node.computed && c.node.key.type === 'Identifier') sumar(c.node.key.name);
    },
    RegExpLiteral: (c) => sumar(c.node.pattern),
  });
  return a;
}

/** Un texto que identifica: una frase, una dirección o un nombre con guiones; no una palabra suelta. */
const identifica = (s) => s.length >= 12 && /[ /_-]/.test(s) && /[a-záéíóúñ]{3}/i.test(s);

/** Los nombres de la letra de íconos (viaja entera) y dos frases que traen las bibliotecas. */
const DE_BIBLIOTECAS = new Set([
  ...Object.keys(
    requerir('@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json'),
  ),
  'Invalid Date',
  'for the first',
]);

let guardado = null;
/** { propios, ajenos }: los textos que la variante lleva y los que no puede llevar. */
export function literales() {
  if (guardado) return guardado;
  const { vivos } = poda.analizar('ios');
  const propios = new Set();
  for (const [archivo, nombres] of vivos) {
    const ast = poda.leer(readFileSync(archivo, 'utf8'));
    traverse(ast, {
      Program(p) {
        poda.plegar(p);
        poda.podar(p, nombres);
        p.stop();
      },
    });
    textosDe(ast, propios);
  }
  // Lo que `importes-directos` carga delante de cada importación viaja entero.
  for (const { carpeta, antes } of Object.values(INDICES))
    for (const x of antes)
      textosDe(
        poda.leer(readFileSync(join(RAIZ, 'packages', carpeta, 'src', `${x}.ts`), 'utf8')),
        propios,
      );
  const todos = new Set();
  for (const c of CARPETAS)
    for (const f of archivos(join(RAIZ, c))) textosDe(poda.leer(readFileSync(f, 'utf8')), todos);
  const juntos = [...propios].join('\n');
  // Un trozo de un texto propio no delata nada.
  const ajenos = [...todos].filter(
    (s) => identifica(s) && !DE_BIBLIOTECAS.has(s) && !juntos.includes(s),
  );
  guardado = { propios, ajenos };
  return guardado;
}

/** ¿Está ese texto en el paquete? Hermes guarda con acentos en UTF-16 y lo demás en UTF-8. */
export const estaEn = (b, texto) =>
  b.includes(Buffer.from(texto, 'utf8')) || b.includes(Buffer.from(texto, 'utf16le'));

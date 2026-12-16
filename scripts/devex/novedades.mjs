// C-NOVEDADES-UN-ARCHIVO (16 dic 2026, sesión DevEx por orden de Gerencia: «quitar los choques fijos de los
// trenes»). Cada novedad para los conductores (C-AVISOS-GENERALES) vive en su propio archivo,
// apps/servidor/src/novedades/<clave>.ts, y apps/servidor/src/novedadesConductores.ts es un ÍNDICE
// GENERADO con una línea de importación por novedad. Antes todas las ramas agregaban su novedad arriba
// de la misma lista y cada tren chocaba y se unía a mano.
//
// Uso:
//   node scripts/devex/novedades.mjs nueva novedad-2026-12-16-algo   crea el archivo con la plantilla
//   node scripts/devex/novedades.mjs indice [--stage]                 regenera el índice desde la carpeta
//   node scripts/devex/novedades.mjs comprobar                        falla si el índice no es el generado
//   node scripts/devex/novedades.mjs fusionar %O %A %B                controlador de unión de git del índice
//
// Solo usa módulos de Node: el gancho central lo copia tal cual desde origin/main.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CARPETA = 'apps/servidor/src/novedades';
export const INDICE = 'apps/servidor/src/novedadesConductores.ts';
const NO_SON_NOVEDADES = new Set(['tipo.ts']);
const CLAVE = /^novedad-\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/;
const IMPORTACION = /^import (\w+) from '\.\/novedades\/([a-z0-9-]+)';$/;

/** Nombre de variable estable por clave (el mismo en todas las ramas: así las líneas se unen solas). */
export const variable = (clave) => clave.replace(/-/g, '_');

/** El índice entero a partir de las claves. Más nuevas primero (la clave empieza con la fecha). */
export function generarIndice(claves) {
  const orden = [...new Set(claves)].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
  return [
    '// GENERADO por `node scripts/devex/novedades.mjs indice` desde apps/servidor/src/novedades/.',
    '// NO SE EDITA A MANO: una novedad nueva es un archivo nuevo en esa carpeta',
    '// (`node scripts/devex/novedades.mjs nueva novedad-AAAA-MM-DD-algo`). Las reglas del texto están en',
    '// apps/servidor/src/novedades/tipo.ts (C-AVISOS-GENERALES, C-NOVEDADES-UN-ARCHIVO).',
    "import type { NovedadConductores } from './novedades/tipo';",
    ...orden.map((c) => `import ${variable(c)} from './novedades/${c}';`),
    '',
    "export type { NovedadConductores } from './novedades/tipo';",
    '',
    '// prettier-ignore',
    'export const NOVEDADES_CONDUCTORES: readonly NovedadConductores[] = [',
    ...orden.map((c) => `  ${variable(c)},`),
    '];',
    '',
  ].join('\n');
}

export const clavesDe = (texto) =>
  String(texto ?? '')
    .split('\n')
    .map((l) => l.match(IMPORTACION)?.[2])
    .filter(Boolean);

/** Unión de git: el índice depende solo del CONJUNTO de novedades, así que se une como conjunto. */
export function fusionar(base, nuestro, deEllos) {
  const [o, a, b] = [base, nuestro, deEllos].map((t) => new Set(clavesDe(t)));
  const quitadas = new Set([...o].filter((c) => !a.has(c) || !b.has(c)));
  return generarIndice([...a, ...b].filter((c) => !quitadas.has(c)));
}

export function clavesEnCarpeta(raiz) {
  const dir = join(raiz, CARPETA);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((n) => n.endsWith('.ts') && !n.endsWith('.test.ts') && !NO_SON_NOVEDADES.has(n))
    .map((n) => n.replace(/\.ts$/, ''));
}

export function comprobar(raiz) {
  const problemas = [];
  const claves = clavesEnCarpeta(raiz);
  for (const c of claves)
    if (!CLAVE.test(c))
      problemas.push(
        `«${c}.ts» no tiene nombre de novedad (novedad-AAAA-MM-DD-algo-en-minusculas).`,
      );
  const actual = existsSync(join(raiz, INDICE)) ? readFileSync(join(raiz, INDICE), 'utf8') : '';
  if (actual !== generarIndice(claves))
    problemas.push(
      `${INDICE} no es el índice generado. Corre: node scripts/devex/novedades.mjs indice`,
    );
  return problemas;
}

export function regenerar(raiz) {
  const texto = generarIndice(clavesEnCarpeta(raiz));
  const ruta = join(raiz, INDICE);
  const cambio = !existsSync(ruta) || readFileSync(ruta, 'utf8') !== texto;
  if (cambio) writeFileSync(ruta, texto);
  return cambio;
}

const plantilla = (clave) => `import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
export default {
  clave: '${clave}',
  desde: 'Qué publicación la trajo (${clave.slice(8, 18)})',
  tituloEs: '',
  cuerpoEs: '',
  tituloEn: '',
  cuerpoEn: '',
} satisfies NovedadConductores;
`;

function principal(argv) {
  const [orden, ...resto] = argv;
  if (orden === 'fusionar') {
    const [o, a, b] = resto;
    const leer = (r) => (existsSync(r) ? readFileSync(r, 'utf8') : '');
    writeFileSync(a, fusionar(leer(o), leer(a), leer(b)));
    return 0;
  }
  const raiz = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
  if (orden === 'indice') {
    // Una rama vieja sin la carpeta todavía no usa este índice: no se toca nada.
    if (!existsSync(join(raiz, CARPETA))) return 0;
    if (regenerar(raiz)) {
      console.log('novedades: índice regenerado');
      if (resto.includes('--stage'))
        execFileSync('git', ['add', '--', INDICE], { cwd: raiz, stdio: 'ignore' });
    }
    return 0;
  }
  if (orden === 'comprobar') {
    const p = comprobar(raiz);
    for (const x of p) console.error(`novedades: ${x}`);
    if (!p.length) console.log('novedades: índice al día.');
    return p.length ? 1 : 0;
  }
  if (orden === 'nueva') {
    const clave = resto[0];
    if (!clave || !CLAVE.test(clave)) {
      console.error('Uso: node scripts/devex/novedades.mjs nueva novedad-AAAA-MM-DD-algo');
      return 2;
    }
    const ruta = join(raiz, CARPETA, `${clave}.ts`);
    if (existsSync(ruta)) {
      console.error(`Ya existe ${CARPETA}/${clave}.ts`);
      return 1;
    }
    writeFileSync(ruta, plantilla(clave));
    regenerar(raiz);
    console.log(`Creada ${CARPETA}/${clave}.ts (y el índice). Llénala en español y en inglés.`);
    return 0;
  }
  console.error('Uso: node scripts/devex/novedades.mjs <nueva|indice|comprobar|fusionar>');
  return 2;
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  process.exit(principal(process.argv.slice(2)));

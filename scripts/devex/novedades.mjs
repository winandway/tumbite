// C-NOVEDADES-UN-ARCHIVO (16 dic 2026, sesión DevEx por orden de Gerencia: «quitar los choques fijos de los
// trenes»). Cada novedad para los conductores (C-AVISOS-GENERALES) vive en su propio archivo,
// apps/servidor/src/novedades/<clave>.ts, y apps/servidor/src/novedadesConductores.ts es un ÍNDICE
// GENERADO con una línea de importación por novedad. Antes todas las ramas agregaban su novedad arriba
// de la misma lista y cada tren chocaba y se unía a mano.
//
// Uso:
//   node scripts/devex/novedades.mjs nueva novedad-2026-12-16-algo   crea el archivo con la plantilla
//   node scripts/devex/novedades.mjs indice [--stage]                 regenera el índice desde la carpeta
//   node scripts/devex/novedades.mjs ordenar [--stage]                pasa a su archivo las novedades sueltas
//   node scripts/devex/novedades.mjs comprobar                        falla si el índice no es el generado
//   node scripts/devex/novedades.mjs fusionar %O %A %B                controlador de unión de git del índice
//
// Solo usa módulos de Node: el gancho central lo copia tal cual desde origin/main.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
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

// Las novedades de una rama vieja que todavía las escribía dentro de la lista: van al final del índice,
// dentro de un comentario (compila igual y no se pierden), hasta que `ordenar` las pasa a su archivo.
const INICIO_SUELTAS =
  '/* NOVEDADES SUELTAS de una rama vieja: `node scripts/devex/novedades.mjs ordenar`';
const SUELTA = /<<<novedad\n([\s\S]*?)\nnovedad>>>/g;
// Las novedades que una rama quitó (por ejemplo, una que se revirtió): `ordenar` borra su archivo.
const INICIO_QUITADAS =
  '/* NOVEDADES QUITADAS por una rama: `node scripts/devex/novedades.mjs ordenar` borra su archivo';

/** Las claves que el índice marca para quitar. */
export function quitadasDe(texto) {
  const t = String(texto ?? '');
  const i = t.indexOf(INICIO_QUITADAS);
  if (i < 0) return [];
  return t
    .slice(i + INICIO_QUITADAS.length, t.indexOf('*/', i))
    .split('\n')
    .map((l) => l.match(/^- (novedad-[a-z0-9-]+)$/)?.[1])
    .filter(Boolean);
}

/** Los objetos de la lista de siempre (`  {` … `  },`, con dos espacios), con su clave. */
export function bloquesViejos(texto) {
  const lista = String(texto ?? '').split('export const NOVEDADES_CONDUCTORES')[1];
  if (!lista || IMPORTACION.test(lista)) return [];
  const bloques = [];
  let actual = null;
  for (const l of lista.split('\n')) {
    if (l === '  {') actual = [l];
    else if (actual) {
      actual.push(l);
      if (l === '  },') {
        const t = actual.join('\n');
        const clave = t.match(/^\s{4}clave: '([^']+)',$/m)?.[1];
        if (clave) bloques.push({ clave, texto: t });
        actual = null;
      }
    }
  }
  return bloques;
}

export const sueltas = (texto) =>
  [...String(texto ?? '').matchAll(SUELTA)].map((m) => ({
    clave: m[1].match(/clave: '([^']+)'/)?.[1],
    texto: m[1],
  }));

/**
 * Unión de git: el índice depende solo del CONJUNTO de novedades, así que se une como conjunto. Una
 * rama vieja que agregó su novedad dentro de la lista de siempre no la pierde: queda suelta al final.
 */
export function fusionar(base, nuestro, deEllos) {
  // Todas las novedades que nombra un lado, esté en el formato que esté (índice, lista vieja o sueltas).
  const todas = (t) =>
    new Set([
      ...clavesDe(t),
      ...bloquesViejos(t).map((x) => x.clave),
      ...sueltas(t).map((x) => x.clave),
    ]);
  const [o, a, b] = [base, nuestro, deEllos].map(todas);
  // Lo que estaba en la base y un lado quitó se quita (también si ese lado es una rama vieja).
  const quitadas = new Set([...o].filter((c) => !a.has(c) || !b.has(c)));
  const claves = [...new Set([...clavesDe(nuestro), ...clavesDe(deEllos)])].filter(
    (c) => !quitadas.has(c),
  );
  const vistas = new Set(claves);
  const extra = [];
  for (const lado of [nuestro, deEllos])
    for (const x of [...sueltas(lado), ...bloquesViejos(lado)])
      if (x.clave && !o.has(x.clave) && !vistas.has(x.clave)) {
        vistas.add(x.clave);
        extra.push(x.texto);
      }
  // Las quitadas por una rama VIEJA que todavía tienen archivo en el otro lado: `ordenar` lo borra. (Si
  // la que quitó ya usa archivos, git borra el archivo solo.)
  const esIndice = (t) => clavesDe(t).length > 0;
  const conArchivo = new Set([...clavesDe(nuestro), ...clavesDe(deEllos)]);
  const aQuitar = [...quitadas].filter(
    (c) =>
      conArchivo.has(c) && ((!a.has(c) && !esIndice(nuestro)) || (!b.has(c) && !esIndice(deEllos))),
  );
  let texto = generarIndice(claves);
  if (extra.length)
    texto += `\n${INICIO_SUELTAS}\n${extra.map((t) => `<<<novedad\n${t}\nnovedad>>>`).join('\n')}\n*/\n`;
  if (aQuitar.length)
    texto += `\n${INICIO_QUITADAS}\n${aQuitar
      .sort()
      .map((c) => `- ${c}`)
      .join('\n')}\n*/\n`;
  return texto;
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
  if (quitadasDe(actual).length)
    problemas.push(
      `${INDICE} trae novedades que una rama quitó. Corre: node scripts/devex/novedades.mjs ordenar`,
    );
  else if (sueltas(actual).length)
    problemas.push(
      `${INDICE} trae novedades sueltas de una rama vieja. Corre: node scripts/devex/novedades.mjs ordenar`,
    );
  else if (actual !== generarIndice(claves))
    problemas.push(
      `${INDICE} no es el índice generado. Corre: node scripts/devex/novedades.mjs indice`,
    );
  return problemas;
}

/** Pasa a su archivo cada novedad suelta del índice y lo regenera. Devuelve las claves movidas. */
export function ordenar(raiz) {
  const ruta = join(raiz, INDICE);
  const actual = existsSync(ruta) ? readFileSync(ruta, 'utf8') : '';
  const movidas = [];
  for (const x of sueltas(actual)) {
    if (!x.clave || !CLAVE.test(x.clave)) continue;
    const destino = join(raiz, CARPETA, `${x.clave}.ts`);
    if (!existsSync(destino)) {
      const cuerpo = x.texto.replace(/^ {2}/gm, '').replace(/,\s*$/, '');
      writeFileSync(
        destino,
        `import type { NovedadConductores } from './tipo';\n\nexport default ${cuerpo} satisfies NovedadConductores;\n`,
      );
    }
    movidas.push(x.clave);
  }
  const quitadas = [];
  for (const c of quitadasDe(actual)) {
    if (!CLAVE.test(c)) continue;
    const archivo = join(raiz, CARPETA, `${c}.ts`);
    if (existsSync(archivo)) unlinkSync(archivo);
    quitadas.push(c);
  }
  const cambio = regenerar(raiz);
  return { movidas, quitadas, cambio };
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
  if (orden === 'resolver') {
    // Para una unión que ya quedó en conflicto (el controlador todavía no estaba instalado): toma las
    // tres versiones que guardó git, las une igual que el controlador, pasa lo suelto a su archivo y
    // deja todo preparado. Uso: node scripts/devex/novedades.mjs resolver
    const raizR = execFileSync('git', ['rev-parse', '--show-toplevel'], {
      encoding: 'utf8',
    }).trim();
    const version = (n) => {
      try {
        return execFileSync('git', ['show', `:${n}:apps/servidor/src/novedadesConductores.ts`], {
          cwd: raizR,
          encoding: 'utf8',
          maxBuffer: 64e6,
          stdio: ['ignore', 'pipe', 'ignore'],
        });
      } catch {
        return '';
      }
    };
    const [o, a, b] = [1, 2, 3].map(version);
    if (!a && !b) {
      console.log('novedades: no hay conflicto en apps/servidor/src/novedadesConductores.ts.');
      return 0;
    }
    writeFileSync(join(raizR, 'apps/servidor/src/novedadesConductores.ts'), fusionar(o, a, b));
    const raiz = raizR;
    ordenar(raiz);
    execFileSync('git', ['add', '--', 'apps/servidor/src/novedadesConductores.ts', CARPETA], {
      cwd: raizR,
      stdio: 'ignore',
    });
    console.log(
      'novedades: conflicto resuelto y preparado (apps/servidor/src/novedadesConductores.ts).',
    );
    return 0;
  }
  const raiz = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
  if (orden === 'indice' || orden === 'ordenar') {
    // Una rama vieja sin la carpeta todavía no usa este índice: no se toca nada.
    if (!existsSync(join(raiz, CARPETA))) return 0;
    const { movidas, quitadas, cambio } = ordenar(raiz);
    if (quitadas.length)
      console.log(`novedades: ${quitadas.length} quitada(s) por una rama: ${quitadas.join(', ')}`);
    if (movidas.length)
      console.log(`novedades: ${movidas.length} pasada(s) a su archivo: ${movidas.join(', ')}`);
    if (cambio) console.log('novedades: índice regenerado');
    if (resto.includes('--stage') && (cambio || movidas.length || quitadas.length))
      execFileSync('git', ['add', '--', INDICE, CARPETA], { cwd: raiz, stdio: 'ignore' });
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
  console.error('Uso: node scripts/devex/novedades.mjs <nueva|indice|ordenar|comprobar|fusionar>');
  return 2;
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  process.exit(principal(process.argv.slice(2)));

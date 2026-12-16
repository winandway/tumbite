// C-CANDADOS-UN-ARCHIVO (16 dic 2026, sesión DevEx por orden de Gerencia: «quitar los choques fijos de los
// trenes»). CANDADOS.md pesaba 2,9 MB y lo tocaba el 75 % de los commits de main: todas las ramas
// agregaban su candado ARRIBA, en la misma línea, y cada tren chocaba y se unía a mano.
// Ahora cada candado vive en su propio archivo, docs/candados/<ID>.md, y CANDADOS.md es un ÍNDICE
// GENERADO (una línea por candado, en orden alfabético: dos ramas que agregan candados distintos tocan
// líneas distintas y git las une solo). Nunca se edita CANDADOS.md a mano.
//
// Uso:
//   node scripts/devex/candados.mjs nuevo C-MI-CANDADO     crea docs/candados/C-MI-CANDADO.md con la plantilla
//   node scripts/devex/candados.mjs indice [--stage]       regenera CANDADOS.md desde docs/candados/
//   node scripts/devex/candados.mjs ordenar [--stage]      saca a su archivo todo candado COMPLETO que haya
//                                                          quedado dentro de CANDADOS.md (rama vieja) y regenera
//   node scripts/devex/candados.mjs comprobar              falla si el índice no es el generado o hay candados sueltos
//   node scripts/devex/candados.mjs leer [texto]           imprime los candados (todos, o los que contienen el texto)
//   node scripts/devex/candados.mjs fusionar %O %A %B      controlador de unión de git para CANDADOS.md (lo instala
//                                                          scripts/devex/ganchos.mjs): nunca deja conflicto
//   node scripts/devex/candados.mjs partir <archivo>       la migración de una sola vez (ya hecha el 16 dic 2026)
//   node scripts/devex/candados.mjs comprobar-migracion <archivo-original>
//                                                          reconstruye el original con los archivos y dice si es idéntico
//
// Solo usa módulos de Node: el gancho central lo copia tal cual desde origin/main.
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CARPETA = 'docs/candados';
export const INDICE = 'CANDADOS.md';
export const MIGRADOS = 'docs/candados/migrados.txt';
const NO_SON_CANDADOS = new Set(['README.md']);

export const CABECERA_INDICE = [
  '# Candados de Divoox (índice generado)',
  '',
  '<!-- GENERADO por `node scripts/devex/candados.mjs indice`. NO SE EDITA A MANO. -->',
  '',
  'Cada cosa que funciona y no debe romperse, un archivo por candado en `docs/candados/`. Escrito para que',
  'otra IA, sin memoria, lo repare sola. Antes de un rollback, un revert o una actualización grande se leen',
  'los candados de lo que se toca: `node scripts/devex/candados.mjs leer <palabra>`.',
  '',
  'Candado nuevo: `node scripts/devex/candados.mjs nuevo C-NOMBRE` y se llena el archivo. El gancho del',
  'commit regenera este índice solo (C-CANDADOS-UN-ARCHIVO).',
  '',
].join('\n');

// Sin repeticiones anidadas (la regla de expresiones inseguras): el guion final se quita aparte.
const ID = /C-[A-Z0-9][A-Z0-9-]*/;

/** Lo que va del título a un nombre de archivo: el primer C-XXX; sin él, el título en minúsculas y guiones. */
export function nombreBase(titulo) {
  const t = titulo.replace(/^##\s+/, '');
  const id = t.match(ID);
  if (id) return id[0].replace(/-+$/, '');
  const limpio = t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return `sin-id-${limpio || 'candado'}`;
}

/**
 * Parte el CANDADOS.md de siempre en su cabecera y sus secciones («## …» hasta la siguiente). Cada
 * sección guarda su texto exacto. `unir(partir(x)) === x` (la prueba lo exige).
 */
export function partir(texto) {
  const lineas = texto.split('\n');
  const inicio = lineas.findIndex((l) => l.startsWith('## '));
  if (inicio === -1) return { cabecera: texto, secciones: [] };
  const cabecera = lineas.slice(0, inicio).join('\n') + '\n';
  const secciones = [];
  let actual = null;
  for (const l of lineas.slice(inicio)) {
    if (l.startsWith('## ')) {
      if (actual) secciones.push(actual);
      actual = [l];
    } else actual.push(l);
  }
  if (actual) secciones.push(actual);
  return {
    cabecera,
    secciones: secciones.map((s, i) => ({
      titulo: s[0],
      // Toda sección menos la última termina con el salto de línea que la separa de la siguiente.
      texto: s.join('\n') + (i < secciones.length - 1 ? '\n' : ''),
    })),
  };
}

export const unir = ({ cabecera, secciones }) => cabecera + secciones.map((s) => s.texto).join('');

/**
 * El texto de una sección tal como queda en su archivo: sin las líneas en blanco del final y con un
 * solo salto de línea (lo que deja prettier). `deArchivo` lo devuelve a su forma dentro del original.
 */
export const aArchivo = (texto) => texto.replace(/\s+$/, '') + '\n';

/** Le pone nombre de archivo a cada sección; un ID repetido lleva «--2», «--3»… en el orden en que aparece. */
export function nombrar(secciones) {
  const vistos = new Map();
  return secciones.map((s) => {
    const base = nombreBase(s.titulo);
    const n = (vistos.get(base) ?? 0) + 1;
    vistos.set(base, n);
    return { ...s, archivo: `${n === 1 ? base : `${base}--${n}`}.md` };
  });
}

/** El índice: una línea por archivo, ordenado por nombre (dos ramas con candados distintos no chocan). */
export function generarIndice(archivos) {
  const lineas = [...archivos]
    .filter((a) => a.nombre.endsWith('.md') && !NO_SON_CANDADOS.has(a.nombre))
    .sort((a, b) => (a.nombre < b.nombre ? -1 : a.nombre > b.nombre ? 1 : 0))
    .map((a) => {
      const titulo = (a.texto.split('\n').find((l) => l.startsWith('## ')) ?? `## ${a.nombre}`)
        .replace(/^##\s+/, '')
        .replace(/\s+/g, ' ')
        .trim();
      return `- [${a.nombre.replace(/\.md$/, '')}](docs/candados/${a.nombre}) · ${titulo}`;
    });
  return `${CABECERA_INDICE}\n${lineas.join('\n')}\n`;
}

/** ¿Este CANDADOS.md trae candados completos (secciones «## ») que todavía no están en su archivo? */
export function sueltos(textoIndice) {
  const sinCabecera = textoIndice.startsWith(CABECERA_INDICE)
    ? textoIndice.slice(CABECERA_INDICE.length)
    : textoIndice;
  return partir(sinCabecera).secciones;
}

/** Cada sección con su clave: el título y en qué vez aparece (hay títulos repetidos). */
const conClave = (secciones) => {
  const veces = new Map();
  return secciones.map((s) => {
    const n = (veces.get(s.titulo) ?? 0) + 1;
    veces.set(s.titulo, n);
    return { ...s, clave: `${s.titulo}\u0000${n}` };
  });
};

/** La marca que dice a qué archivo va un candado corregido por una rama vieja (la quita `ordenar`). */
const MARCA = /^<!-- archivo: ([^ ]+\.md) -->$/m;
/** Un candado que una rama vieja quitó: `ordenar` borra su archivo. */
const QUITAR = /^<!-- quitar: ([A-Za-z0-9-]+\.md) -->$/gm;
const conMarca = (texto, archivo) => {
  const [titulo, ...resto] = aArchivo(texto).split('\n');
  return [titulo, `<!-- archivo: ${archivo} -->`, ...resto].join('\n');
};

/**
 * El controlador de unión de git para CANDADOS.md. Recibe la base, lo nuestro y lo de ellos y devuelve un
 * texto SIN conflicto: el índice unido (sus líneas como conjunto) más, al final, cada candado completo
 * que una rama vieja agregó o corrigió frente a la base (el corregido lleva la marca de su archivo).
 * Después de la unión, el gancho «post-merge» los pasa a su archivo (`ordenar`) en un commit
 * automático; si no hay gancho, la prueba candado lo marca en la nube. Nunca se pierde un candado.
 */
/**
 * Un candado al que la rama le cambió el TÍTULO no coincide por clave con la base. Se busca, entre los de
 * la base que ese lado ya no tiene, el de su mismo nombre (primer C-XXX): primero el de cuerpo idéntico;
 * si no, el único con ese nombre. Así se corrige en su archivo en vez de duplicarse (C-X--2).
 */
const cuerpo = (t) => aArchivo(t).split('\n').slice(1).join('\n').trim();
function renombrado(s, deBase, clavesLado, usados) {
  const nombre = nombreBase(s.titulo);
  const candidatos = deBase.filter(
    (b) => !clavesLado.has(b.clave) && !usados.has(b.clave) && nombreBase(b.titulo) === nombre,
  );
  const elegido =
    candidatos.find((b) => cuerpo(b.texto) === cuerpo(s.texto)) ??
    (candidatos.length === 1 ? candidatos[0] : undefined);
  if (elegido) usados.add(elegido.clave);
  return elegido;
}

export function fusionar(base, nuestro, deEllos) {
  const esIndice = (t) => t.startsWith(CABECERA_INDICE.split('\n')[0]);
  const deBase = nombrar(conClave(partir(base).secciones));
  const enBase = new Map(deBase.map((s) => [s.clave, s]));

  if (!esIndice(nuestro) && !esIndice(deEllos)) {
    // Dos ramas viejas entre sí: unión sección por sección. Lo nuevo de ellos va arriba; lo que solo
    // ellos corrigieron reemplaza lo nuestro; si los dos corrigieron lo mismo, quedan las dos versiones.
    const { cabecera, secciones } = partir(nuestro);
    const nuestras = new Map(conClave(secciones).map((s) => [s.clave, s.texto]));
    const arriba = [];
    const cambios = new Map();
    const extra = new Map();
    const deEllosConClave = conClave(partir(deEllos).secciones);
    const clavesEllos = new Set(deEllosConClave.map((s) => s.clave));
    const usados = new Set();
    for (const s of deEllosConClave) {
      const enB = enBase.get(s.clave)?.texto;
      if (!nuestras.has(s.clave)) {
        if (enB !== undefined) continue;
        // Ellos le cambiaron el título a uno de la base: si nosotros no lo tocamos, va el suyo en su lugar.
        const b = renombrado(s, deBase, clavesEllos, usados);
        if (b && nuestras.get(b.clave) === b.texto) cambios.set(b.clave, s.texto);
        else if (b && nuestras.has(b.clave)) extra.set(b.clave, s.texto);
        else arriba.push(s);
      } else if (s.texto !== enB && s.texto !== nuestras.get(s.clave)) {
        if (nuestras.get(s.clave) === enB) cambios.set(s.clave, s.texto);
        else extra.set(s.clave, s.texto);
      }
    }
    // Lo que ellos quitaron (ni está ni le cambiaron el título) y nosotros no tocamos, se va.
    const quitadas = new Set(
      deBase
        .filter((b) => !clavesEllos.has(b.clave) && !usados.has(b.clave))
        .filter((b) => nuestras.get(b.clave) === b.texto)
        .map((b) => b.clave),
    );
    const conSalto = (t) => aArchivo(t) + '\n';
    const lista = [
      ...arriba.map((s) => ({ ...s, texto: conSalto(s.texto) })),
      ...conClave(secciones)
        .filter((s) => !quitadas.has(s.clave))
        .flatMap((s) => {
          const texto = cambios.get(s.clave) ?? s.texto;
          return extra.has(s.clave)
            ? [
                { ...s, texto: conSalto(texto) },
                { ...s, texto: extra.get(s.clave) },
              ]
            : [{ ...s, texto }];
        }),
    ];
    const ultimo = lista.at(-1);
    if (ultimo) ultimo.texto = aArchivo(ultimo.texto);
    return unir({ cabecera, secciones: lista });
  }

  // Al menos un lado ya es el índice: las líneas del índice se unen como conjunto (cada una es un
  // archivo) y, al final, cada candado completo que una rama vieja agregó o corrigió frente a la base.
  const ENTRADA = /^- \[[^\]]+\]\(docs\/candados\/([^)]+)\)/;
  const entradas = (t) =>
    esIndice(t)
      ? t
          .slice(CABECERA_INDICE.length)
          .split('\n')
          .filter((l) => ENTRADA.test(l))
      : [];
  const [o, a, b] = [base, nuestro, deEllos].map((t) => new Set(entradas(t)));
  const quitadas = new Set([...o].filter((l) => !a.has(l) || !b.has(l)));
  const porArchivo = new Map();
  for (const l of [...a, ...b])
    if (!quitadas.has(l))
      porArchivo.set(l.match(ENTRADA)[1], porArchivo.get(l.match(ENTRADA)[1]) ?? l);
  const lineas = [...porArchivo.entries()]
    .sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0))
    .map(([, l]) => l);

  const nuevas = [];
  const vistos = new Set();
  const aQuitar = new Set();
  for (const lado of [nuestro, deEllos]) {
    // Un lado índice solo aporta lo que ya traía suelto (con su marca, si la tiene).
    const lista = esIndice(lado) ? sueltos(lado) : conClave(partir(lado).secciones);
    const clavesLado = new Set(lista.map((s) => s.clave));
    const usados = new Set();
    for (const s of lista) {
      const enB =
        (s.clave ? enBase.get(s.clave) : undefined) ??
        (esIndice(lado) ? undefined : renombrado(s, deBase, clavesLado, usados));
      if (enB && enB.texto === s.texto) continue;
      const texto = enB ? conMarca(s.texto, enB.archivo) : aArchivo(s.texto);
      if (vistos.has(texto)) continue;
      vistos.add(texto);
      nuevas.push(texto);
    }
    // Lo que una rama VIEJA quitó de la base (ni está ni le cambió el título): se quita su archivo.
    if (!esIndice(lado))
      for (const b of deBase)
        if (!clavesLado.has(b.clave) && !usados.has(b.clave) && porArchivo.has(b.archivo))
          aQuitar.add(b.archivo);
  }
  const quedan = lineas.filter((l) => !aQuitar.has(l.match(ENTRADA)[1]));
  const indice = `${CABECERA_INDICE}\n${quedan.join('\n')}\n`;
  const quitar = [...aQuitar].sort().map((a) => `<!-- quitar: ${a} -->`);
  return [indice, ...(quitar.length ? [quitar.join('\n') + '\n'] : []), ...nuevas].join('\n');
}

// ---------------------------------------------------------------------------------------------------
// Con archivos

const raizRepo = () =>
  execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();

export function leerCarpeta(raiz) {
  const dir = join(raiz, CARPETA);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((n) => n.endsWith('.md') && !n.startsWith('.') && !NO_SON_CANDADOS.has(n))
    .map((nombre) => ({ nombre, texto: readFileSync(join(dir, nombre), 'utf8') }));
}

/** Saca a su archivo los candados completos que quedaron dentro de CANDADOS.md y regenera el índice. */
export function ordenar(raiz) {
  const ruta = join(raiz, INDICE);
  const texto = existsSync(ruta) ? readFileSync(ruta, 'utf8') : '';
  const movidos = [];
  const actuales = new Map(leerCarpeta(raiz).map((a) => [a.nombre, a.texto]));
  for (const s of sueltos(texto)) {
    // Un candado corregido por una rama vieja trae la marca de su archivo: se reemplaza. Uno nuevo va
    // a un archivo nuevo (con «--n» si el nombre ya está ocupado).
    const marca = s.texto.match(MARCA);
    const cuerpo = marca ? s.texto.replace(MARCA, '').replace(/\n\n+/, '\n\n') : s.texto;
    const base = nombreBase(s.titulo);
    let nombre = marca?.[1];
    // Si ya hay un archivo con este mismo texto (la resolución corrió dos veces), no se duplica.
    const igual = [...actuales].find(([, t]) => t === aArchivo(cuerpo))?.[0];
    if (!nombre && igual) nombre = igual;
    if (!nombre) {
      nombre = `${base}.md`;
      for (let i = 2; actuales.has(nombre); i++) nombre = `${base}--${i}.md`;
    }
    mkdirSync(join(raiz, CARPETA), { recursive: true });
    writeFileSync(join(raiz, CARPETA, nombre), aArchivo(cuerpo));
    actuales.set(nombre, aArchivo(cuerpo));
    movidos.push(nombre);
  }
  const quitados = [];
  for (const m of texto.matchAll(QUITAR)) {
    const archivo = join(raiz, CARPETA, m[1]);
    if (existsSync(archivo)) unlinkSync(archivo);
    quitados.push(m[1]);
  }
  const indice = generarIndice(leerCarpeta(raiz));
  const cambio = indice !== texto;
  if (cambio) writeFileSync(ruta, indice);
  return { movidos, quitados, cambio };
}

export function comprobar(raiz) {
  const problemas = [];
  const texto = existsSync(join(raiz, INDICE)) ? readFileSync(join(raiz, INDICE), 'utf8') : '';
  const s = sueltos(texto);
  if ([...texto.matchAll(QUITAR)].length)
    problemas.push(
      'CANDADOS.md trae candados que una rama quitó. Corre: node scripts/devex/candados.mjs ordenar',
    );
  else if (s.length)
    problemas.push(
      `CANDADOS.md trae ${s.length} candado(s) completo(s) que no están en docs/candados/ (${s
        .map((x) => nombreBase(x.titulo))
        .join(', ')}). Corre: node scripts/devex/candados.mjs ordenar`,
    );
  else if (texto !== generarIndice(leerCarpeta(raiz)))
    problemas.push(
      'CANDADOS.md no es el índice generado. Corre: node scripts/devex/candados.mjs indice',
    );
  if (existsSync(join(raiz, MIGRADOS))) {
    const hay = new Set(leerCarpeta(raiz).map((a) => a.nombre));
    const faltan = readFileSync(join(raiz, MIGRADOS), 'utf8')
      .split('\n')
      .filter(Boolean)
      .filter((n) => !hay.has(n));
    if (faltan.length)
      problemas.push(
        `Se perdieron ${faltan.length} candado(s) migrado(s): ${faltan.slice(0, 10).join(', ')}. Un candado no se borra.`,
      );
  }
  return problemas;
}

function plantilla(id) {
  const hoy = new Date().toLocaleDateString('es', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return `## ${id} · qué protege, en una línea (${hoy}, quién lo pidió) — país · qué partes

- **Qué se rompió:** …
- **Causa real:** …
- **Qué se hizo:** …
- **Cómo comprobar (vista en ROJO antes del arreglo):** …
- **Qué NO tocar:** …
`;
}

const stage = (raiz, ...rutas) =>
  execFileSync('git', ['add', '--', ...rutas], { cwd: raiz, stdio: 'ignore' });

function principal(argv) {
  const [orden, ...resto] = argv;
  const conStage = resto.includes('--stage');
  if (orden === 'fusionar') {
    // git llama: candados.mjs fusionar %O %A %B ; el resultado se escribe en %A.
    const [o, a, b] = resto;
    const leer = (r) => (existsSync(r) ? readFileSync(r, 'utf8') : '');
    writeFileSync(a, fusionar(leer(o), leer(a), leer(b)));
    return 0;
  }
  if (orden === 'partir') {
    const [origen] = resto;
    const raiz = raizRepo();
    const { secciones } = partir(readFileSync(origen, 'utf8'));
    const nombradas = nombrar(secciones);
    mkdirSync(join(raiz, CARPETA), { recursive: true });
    for (const s of nombradas) writeFileSync(join(raiz, CARPETA, s.archivo), aArchivo(s.texto));
    writeFileSync(join(raiz, MIGRADOS), nombradas.map((s) => s.archivo).join('\n') + '\n');
    writeFileSync(join(raiz, INDICE), generarIndice(leerCarpeta(raiz)));
    console.log(`candados: ${nombradas.length} archivos en ${CARPETA}; índice regenerado.`);
    return 0;
  }
  if (orden === 'comprobar-migracion') {
    const [origen] = resto;
    const raiz = raizRepo();
    const original = readFileSync(origen, 'utf8');
    const orden = readFileSync(join(raiz, MIGRADOS), 'utf8').split('\n').filter(Boolean);
    const { cabecera, secciones } = partir(original);
    const reconstruido = unir({
      cabecera,
      secciones: orden.map((n, i) => {
        const t = readFileSync(join(raiz, CARPETA, n), 'utf8');
        // En el original cada sección (menos la última) termina con una línea en blanco de separación.
        const propia = secciones.at(i);
        const separacion = propia ? propia.texto.slice(aArchivo(propia.texto).length) : '';
        return { titulo: '', texto: t + separacion };
      }),
    });
    const lineasOriginal = original.split('\n');
    const lineasNuevas = new Set(reconstruido.split('\n'));
    const perdidas = lineasOriginal.filter((l) => !lineasNuevas.has(l));
    console.log(
      `original: ${lineasOriginal.length} líneas, ${Buffer.byteLength(original)} bytes · reconstruido: ${reconstruido.split('\n').length} líneas · idéntico: ${reconstruido === original ? 'sí' : 'NO'} · líneas perdidas: ${perdidas.length}`,
    );
    return reconstruido === original ? 0 : 1;
  }
  if (orden === 'resolver') {
    // Para una unión que ya quedó en conflicto (el controlador todavía no estaba instalado): toma las
    // tres versiones que guardó git, las une igual que el controlador, pasa lo suelto a su archivo y
    // deja todo preparado. Uso: node scripts/devex/candados.mjs resolver
    const raizR = execFileSync('git', ['rev-parse', '--show-toplevel'], {
      encoding: 'utf8',
    }).trim();
    const version = (n) => {
      try {
        return execFileSync('git', ['show', `:${n}:CANDADOS.md`], {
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
      console.log('candados: no hay conflicto en CANDADOS.md.');
      return 0;
    }
    writeFileSync(join(raizR, 'CANDADOS.md'), fusionar(o, a, b));
    const raiz = raizR;
    ordenar(raiz);
    execFileSync('git', ['add', '--', 'CANDADOS.md', CARPETA], { cwd: raizR, stdio: 'ignore' });
    console.log('candados: conflicto resuelto y preparado (CANDADOS.md).');
    return 0;
  }
  const raiz = raizRepo();
  if (orden === 'indice' || orden === 'ordenar') {
    const { movidos, quitados, cambio } = ordenar(raiz);
    if (quitados.length)
      console.log(`candados: ${quitados.length} quitado(s) por una rama: ${quitados.join(', ')}`);
    if (movidos.length)
      console.log(`candados: ${movidos.length} movido(s) a su archivo: ${movidos.join(', ')}`);
    if (cambio) console.log('candados: índice CANDADOS.md regenerado');
    if (conStage && (cambio || movidos.length || quitados.length)) stage(raiz, INDICE, CARPETA);
    return 0;
  }
  if (orden === 'comprobar') {
    const p = comprobar(raiz);
    for (const x of p) console.error(`candados: ${x}`);
    if (!p.length) console.log('candados: índice al día, nada suelto, ningún candado perdido.');
    return p.length ? 1 : 0;
  }
  if (orden === 'nuevo') {
    const id = resto.find((x) => !x.startsWith('--'));
    if (!id || !/^C-[A-Z0-9][A-Z0-9-]*$/.test(id) || id.endsWith('-')) {
      console.error('Uso: node scripts/devex/candados.mjs nuevo C-NOMBRE-EN-MAYUSCULAS');
      return 2;
    }
    const ruta = join(raiz, CARPETA, `${id}.md`);
    if (existsSync(ruta)) {
      console.error(`Ya existe ${CARPETA}/${id}.md: se edita ese archivo.`);
      return 1;
    }
    writeFileSync(ruta, plantilla(id));
    ordenar(raiz);
    console.log(`Creado ${CARPETA}/${id}.md (y el índice). Llénalo y haz commit.`);
    return 0;
  }
  if (orden === 'leer') {
    const filtro = resto.join(' ').toLowerCase();
    for (const a of leerCarpeta(raiz).sort((x, y) => (x.nombre < y.nombre ? -1 : 1)))
      if (!filtro || a.texto.toLowerCase().includes(filtro)) console.log(`${a.texto}\n`);
    return 0;
  }
  console.error(
    'Uso: node scripts/devex/candados.mjs <nuevo|indice|ordenar|comprobar|leer|fusionar|partir|comprobar-migracion>',
  );
  return 2;
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  process.exit(principal(process.argv.slice(2)));

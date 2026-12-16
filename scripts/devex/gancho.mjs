// C-GANCHOS-CENTRALES: lo que corre cada gancho de git en TODAS las copias. Este archivo se ejecuta
// desde la carpeta central (<.git>/divoox-ganchos/politica/…), copiado de origin/main: la política es
// la de main, no la de la rama de la copia. El directorio de trabajo es la copia que hace el commit.
//
//   pre-commit        índices generados (si se tocaron) + lint-staged + gitleaks de lo preparado
//   pre-merge-commit  solo pone la central al día (git ya armó el commit de la unión)
//   post-merge        si la unión dejó candados o novedades sueltas de una rama vieja, los pasa a su
//                     archivo y lo guarda en un commit automático (los trenes no se unen a mano)
//   post-commit       anota el evento «commit» (C-EVENTOS-DEVEX)
//   pre-push          pre-push ligero de origin/main en su carril (formato, reglas, tipos, secretos)
//   post-checkout     una copia nueva queda apuntando a la central
//
// Si a una copia vieja le falta una herramienta, el gancho no se cuelga: lo dice en una línea y sigue con
// lo demás (la defensa real es el verify en la nube). Nunca se salta con --no-verify ni HUSKY=0.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { registrar } from './eventos.mjs';
import { carpetaComun, ponerAlDia } from './ganchos.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const POLITICA = join(AQUI, '..', '..');
const cwd = process.cwd();
const [nombre, ...args] = process.argv.slice(2);

const correr = (cmd, a, opciones = {}) =>
  spawnSync(cmd, a, {
    cwd,
    stdio: 'inherit',
    ...opciones,
    env: { ...process.env, ...opciones.env },
  });
const salidaGit = (a) => spawnSync('git', a, { cwd, encoding: 'utf8' }).stdout ?? '';
const enPath = (cmd) =>
  spawnSync('sh', ['-c', `command -v ${cmd}`], { stdio: 'ignore' }).status === 0;

/** Busca una herramienta de node_modules/.bin: la de la copia y, si no tiene, la más cercana hacia arriba. */
function herramienta(bin) {
  for (let d = cwd; ; d = dirname(d)) {
    const r = join(d, 'node_modules', '.bin', bin);
    if (existsSync(r)) return r;
    if (dirname(d) === d) return null;
  }
}

/** PATH con los node_modules/.bin de la copia y de sus carpetas de arriba (lo que hacía husky). */
function conPath() {
  const dirs = [];
  for (let d = cwd; ; d = dirname(d)) {
    dirs.push(join(d, 'node_modules', '.bin'));
    if (dirname(d) === d) break;
  }
  // npx nunca baja nada por su cuenta dentro de un gancho (en vez de colgarse, falla y lo dice).
  return { PATH: `${dirs.join(':')}:${process.env.PATH ?? ''}`, npm_config_yes: 'false' };
}

const preparados = () =>
  salidaGit(['diff', '--cached', '--name-only', '--diff-filter=ACMRD']).split('\n').filter(Boolean);

/** Regenera los índices generados si lo preparado los toca, y los vuelve a preparar. */
function indices(archivos) {
  const tocaCandados = archivos.some((a) => a === 'CANDADOS.md' || a.startsWith('docs/candados/'));
  const tocaNovedades = archivos.some(
    (a) =>
      a === 'apps/servidor/src/novedadesConductores.ts' ||
      a.startsWith('apps/servidor/src/novedades/'),
  );
  let ok = true;
  // Solo en ramas que ya tienen la carpeta (una rama vieja sigue con su CANDADOS.md de siempre).
  if (tocaCandados && existsSync(join(cwd, 'docs', 'candados')))
    ok &&=
      correr('node', [join(POLITICA, 'scripts/devex/candados.mjs'), 'ordenar', '--stage'])
        .status === 0;
  if (tocaNovedades && existsSync(join(cwd, 'apps/servidor/src/novedades')))
    ok &&=
      correr('node', [join(POLITICA, 'scripts/devex/novedades.mjs'), 'indice', '--stage'])
        .status === 0;
  return ok;
}

function preCommit() {
  const inicio = Date.now();
  if (!indices(preparados())) return 1;
  const lint = herramienta('lint-staged');
  if (lint) {
    const r = correr(lint, [], { env: conPath() });
    if (r.status !== 0) return r.status ?? 1;
  } else
    console.log(
      'gancho: esta copia no tiene lint-staged (corre «node scripts/devex/instalar.mjs»); el formato se revisa en la nube.',
    );
  if (enPath('gitleaks')) {
    const r = correr('gitleaks', ['git', '--pre-commit', '--staged', '--no-banner', '--redact']);
    if (r.status !== 0) return r.status ?? 1;
  } else
    console.log(
      'gancho: falta gitleaks en esta Mac (brew install gitleaks); se revisa en la nube.',
    );
  registrar('commit_gancho', { ms: Date.now() - inicio, ok: true }, cwd);
  return 0;
}

/**
 * Después de una unión (un tren, o traer main a una rama): el controlador de unión dejó al final de los
 * índices lo que una rama vieja escribió a la vieja usanza. Se pasa a su archivo y se guarda en un commit
 * aparte, solo con esas rutas. Sin nada suelto no hace nada (unos milisegundos).
 */
function despuesDeUnir() {
  const rutas = [];
  if (existsSync(join(cwd, 'docs', 'candados'))) {
    correr('node', [join(POLITICA, 'scripts/devex/candados.mjs'), 'ordenar', '--stage']);
    rutas.push('CANDADOS.md', 'docs/candados');
  }
  if (existsSync(join(cwd, 'apps/servidor/src/novedades'))) {
    correr('node', [join(POLITICA, 'scripts/devex/novedades.mjs'), 'ordenar', '--stage']);
    rutas.push('apps/servidor/src/novedadesConductores.ts', 'apps/servidor/src/novedades');
  }
  if (!rutas.length) return 0;
  const hay =
    spawnSync('git', ['diff', '--cached', '--quiet', '--', ...rutas], { cwd }).status !== 0;
  if (!hay) return 0;
  console.log(
    'gancho: la unión trajo candados o novedades a la vieja usanza; van a su archivo en un commit aparte.',
  );
  // Lo nuevo sale con el formato de la casa (lo que haría lint-staged en un commit normal).
  const nuevos = salidaGit(['diff', '--cached', '--name-only', '--diff-filter=AM', '--', ...rutas])
    .split('\n')
    .filter(Boolean);
  const prettier = herramienta('prettier');
  if (prettier && nuevos.length) {
    correr(prettier, ['--write', '--log-level', 'warn', ...nuevos], { env: conPath() });
    correr('git', ['add', '--', ...nuevos]);
  }
  // Dentro de «post-merge» git todavía está cerrando la unión y no deja un commit parcial: el commit se
  // arma directo sobre la punta (árbol del índice, padre HEAD) y la rama avanza a él.
  const mensaje =
    'chore(devex): pasa a su archivo los candados y novedades de una rama vieja [automático]\n\n' +
    'C-CANDADOS-UN-ARCHIVO y C-NOVEDADES-UN-ARCHIVO: lo hace el gancho central después de la unión.\n';
  const arbol = salidaGit(['write-tree']).trim();
  const commit = (
    spawnSync('git', ['commit-tree', arbol, '-p', 'HEAD', '-F', '-'], {
      cwd,
      input: mensaje,
      encoding: 'utf8',
    }).stdout ?? ''
  ).trim();
  const ok =
    /^[0-9a-f]{40}$/.test(commit) &&
    spawnSync(
      'git',
      ['update-ref', '-m', 'gancho central: ordenar tras la unión', 'HEAD', commit],
      {
        cwd,
      },
    ).status === 0;
  // post-merge no puede deshacer la unión: si el commit falla, lo dice aquí y lo marca la nube.
  if (ok) {
    console.log(`gancho: guardado en ${commit.slice(0, 10)}.`);
    registrar('commit', { sha: commit, automatico: true }, cwd);
  } else
    console.error(
      'gancho: no se pudo guardar el orden; corre «node scripts/devex/candados.mjs ordenar» y haz commit.',
    );
  return 0;
}

function prePush() {
  const entrada = readFileSync(0, 'utf8');
  const shas = entrada
    .split('\n')
    .map((l) => l.trim().split(/\s+/)[1])
    .filter((s) => s && !/^0+$/.test(s));
  const inicio = Date.now();
  registrar('push_inicio', { shas }, cwd);
  // C-INSTALACION-PROPIA: una copia sin sus propios paquetes tomaría los de la carpeta principal (otra
  // rama) y los tipos fallarían por exportaciones que no existen. Se instala aquí, con la caché
  // compartida de npm (unos 15 s), antes de revisar.
  if (
    !existsSync(join(cwd, 'node_modules', '.package-lock.json')) &&
    existsSync(join(cwd, 'package-lock.json'))
  ) {
    console.log(
      'gancho: esta copia no tiene instalación propia; se instala con la caché compartida (npm ci)…',
    );
    const r = correr('npm', ['ci', '--prefer-offline', '--no-audit', '--no-fund']);
    if (r.status !== 0) {
      console.error(
        'gancho: npm ci falló; corre «node scripts/devex/instalar.mjs» y vuelve a subir.',
      );
      registrar('push_fin', { shas, ms: Date.now() - inicio, ok: false, paso: 'instalar' }, cwd);
      return r.status ?? 1;
    }
  }
  const r = correr(
    'node',
    [
      join(POLITICA, 'scripts/verify/en-fila.mjs'),
      'node',
      join(POLITICA, 'scripts/verify/prepush-ligero.mjs'),
    ],
    {
      input: entrada,
      stdio: ['pipe', 'inherit', 'inherit'],
      env: {
        ...conPath(),
        DIVOOX_COMPUERTA_CANDADO: join(homedir(), '.cache', 'divoox-prepush-ligero.lock'),
      },
    },
  );
  registrar('push_fin', { shas, ms: Date.now() - inicio, ok: r.status === 0 }, cwd);
  return r.status ?? 1;
}

function principal() {
  // Todo gancho empieza poniendo la central al día con origin/main y reparando la ruta si una
  // instalación de una rama vieja la pisó. Es barato y nunca frena.
  if (nombre !== 'post-commit') ponerAlDia(cwd);
  switch (nombre) {
    case 'pre-commit':
      return preCommit();
    case 'pre-merge-commit':
      return 0;
    case 'post-merge':
      return despuesDeUnir();
    case 'post-commit':
      registrar('commit', { sha: salidaGit(['rev-parse', 'HEAD']).trim() }, cwd);
      return 0;
    case 'pre-push':
      return prePush();
    case 'post-checkout':
      // `git worktree add` llama a este gancho dentro de la copia nueva: ponerAlDia ya la dejó apuntando.
      return 0;
    default:
      console.error(`gancho central: no sé qué hacer con «${nombre}» (${args.join(' ')}).`);
      return 0;
  }
}

try {
  carpetaComun(cwd);
} catch {
  // Fuera de un repositorio (no debería pasar en un gancho): nada que hacer.
  process.exit(0);
}
process.exit(principal());

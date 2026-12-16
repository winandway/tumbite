// C-EVENTOS-DEVEX (16 dic 2026, sesión DevEx por orden de Gerencia): medir el camino de cada cambio sin
// escribir en ninguna base. Los ganchos de la Mac anotan «commit» y «empuje» (inicio y fin) en un
// archivo de la carpeta común de git (lo comparten todas las copias y no entra al repositorio); lo de
// la nube (verify, entrada a main, publicación y versión confirmada) se lee de GitHub con `gh`, solo
// lectura. El informe junta los dos y da p50, p90 y p95 de cada tramo.
//
// Uso:
//   node scripts/devex/eventos.mjs informe [--dias 7] [--json]   tramos medidos (Mac + nube)
//   node scripts/devex/eventos.mjs ver [--ultimos 30]            los últimos eventos de la Mac
// Los ganchos llaman a `registrar` directamente.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const git = (args, cwd) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

/** El archivo de eventos: en la carpeta común de git (todas las copias escriben en el mismo). */
export function archivoEventos(cwd = process.cwd()) {
  const comun = git(['rev-parse', '--path-format=absolute', '--git-common-dir'], cwd);
  return join(comun, 'divoox-devex', 'eventos.jsonl');
}

/** Anota un evento. Nunca falla: medir no puede frenar un commit ni un empuje. */
export function registrar(tipo, datos = {}, cwd = process.cwd()) {
  try {
    const ruta = archivoEventos(cwd);
    mkdirSync(join(ruta, '..'), { recursive: true });
    let rama = '';
    let copia = '';
    try {
      rama = git(['branch', '--show-current'], cwd);
      copia = basename(git(['rev-parse', '--show-toplevel'], cwd));
    } catch {
      // Fuera de una copia (o en medio de una unión rara): el evento sale igual, sin rama.
    }
    const linea = {
      t: new Date().toISOString(),
      tipo,
      rama,
      copia,
      sesion: process.env.CLAUDE_CODE_SESSION_ID || undefined,
      ...datos,
    };
    appendFileSync(ruta, JSON.stringify(linea) + '\n');
  } catch (e) {
    console.error(`eventos: no se pudo anotar «${tipo}» (${e.message}); el gancho sigue.`);
  }
}

export function leerEventos(cwd = process.cwd()) {
  const ruta = archivoEventos(cwd);
  if (!existsSync(ruta)) return [];
  return readFileSync(ruta, 'utf8')
    .split('\n')
    .filter(Boolean)
    .flatMap((l) => {
      try {
        return [JSON.parse(l)];
      } catch {
        return [];
      }
    });
}

/** Percentil por el método del rango más cercano (el mismo que usó la radiografía). */
export function percentil(valores, p) {
  const v = valores.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  return v[Math.min(v.length - 1, Math.max(0, Math.ceil((p / 100) * v.length) - 1))];
}

export const resumen = (valores) => ({
  n: valores.filter((x) => Number.isFinite(x)).length,
  p50: percentil(valores, 50),
  p90: percentil(valores, 90),
  p95: percentil(valores, 95),
});

/**
 * Los tramos, a partir de los eventos de la Mac y las corridas de la nube.
 * - commit (gancho): lo que tardó el gancho del commit.
 * - empuje (gancho): lo que tardó el gancho del empuje (con su fila).
 * - empuje → verify verde: del fin del empuje al fin de la corrida verde de ESE commit en su rama.
 * - verify verde → en main: del fin del verify al primer empuje de main que contiene el commit.
 * - en main → publicado: de la entrada a main al fin de la corrida «publicar» de ese commit.
 * - publicado → versión confirmada: del paso «Publicar en producción» al fin de su «Semáforo de
 *   producción» (divoox.com/datos/version ya dice ese commit). Sin esos pasos, el fin de la corrida.
 * - último commit → versión confirmada: de punta a punta.
 */
export function tramos(eventos, corridas = [], entradas = []) {
  const ms = (a, b) => (a && b ? new Date(b).getTime() - new Date(a).getTime() : NaN);
  const commitGancho = eventos.filter((e) => e.tipo === 'commit_gancho').map((e) => e.ms);
  const empujeGancho = eventos.filter((e) => e.tipo === 'push_fin').map((e) => e.ms);
  const commits = new Map(
    eventos.filter((e) => e.tipo === 'commit' && e.sha).map((e) => [e.sha, e.t]),
  );
  const finEmpuje = new Map();
  for (const e of eventos.filter((x) => x.tipo === 'push_fin' && x.ok))
    for (const sha of e.shas ?? []) finEmpuje.set(sha, e.t);
  const verifyVerde = new Map();
  const publicado = new Map();
  for (const c of corridas) {
    if (c.conclusion !== 'success') continue;
    // El verify de la propia main corre DESPUÉS de entrar: solo cuenta el de la rama.
    if (c.flujo === 'verify' && c.rama !== 'main' && !(verifyVerde.get(c.sha) <= c.fin))
      verifyVerde.set(c.sha, c.fin);
    if (c.flujo === 'publicar') publicado.set(c.sha, { fin: c.fin, version: c.version ?? c.fin });
  }
  const enMain = new Map(entradas.map((e) => [e.sha, e.t]));
  const shas = [...new Set([...finEmpuje.keys(), ...verifyVerde.keys()])];
  const tramo = (f) => shas.map(f);
  return {
    commit_gancho: resumen(commitGancho),
    empuje_gancho: resumen(empujeGancho),
    empuje_a_verify_verde: resumen(tramo((s) => ms(finEmpuje.get(s), verifyVerde.get(s)))),
    verify_verde_a_main: resumen(tramo((s) => ms(verifyVerde.get(s), enMain.get(s)))),
    main_a_publicado: resumen(tramo((s) => ms(enMain.get(s), publicado.get(s)?.fin))),
    publicado_a_version: resumen(
      tramo((s) => ms(publicado.get(s)?.fin, publicado.get(s)?.version)),
    ),
    commit_a_version: resumen(tramo((s) => ms(commits.get(s), publicado.get(s)?.version))),
  };
}

/**
 * De los pasos de una corrida de «publicar»: cuándo terminó «Publicar en producción» (publicado) y cuándo
 * su «Semáforo de producción» (scripts/semaforo.sh: divoox.com/datos/version ya dice ese commit).
 */
export function pasosPublicar(trabajos) {
  const pasos = (trabajos?.jobs ?? []).flatMap((j) => j.steps ?? []);
  const fin = (re) =>
    pasos.find((p) => re.test(p.name ?? '') && p.conclusion === 'success')?.completedAt ??
    undefined;
  return { fin: fin(/^Publicar en producción/), version: fin(/^Semáforo de producción/) };
}

function pasosDe(id) {
  try {
    const salida = execFileSync('gh', ['run', 'view', String(id), '--json', 'jobs'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return pasosPublicar(JSON.parse(salida));
  } catch {
    return {};
  }
}

function corridasNube(dias) {
  const desde = new Date(Date.now() - dias * 864e5).toISOString().slice(0, 10);
  const lista = [];
  for (const flujo of ['verify', 'publicar']) {
    try {
      const salida = execFileSync(
        'gh',
        [
          'run',
          'list',
          '--workflow',
          `${flujo}.yml`,
          '--limit',
          '500',
          '--created',
          `>=${desde}`,
          '--json',
          'databaseId,headSha,conclusion,updatedAt,headBranch,event',
        ],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
      );
      for (const r of JSON.parse(salida))
        lista.push({
          flujo,
          sha: r.headSha,
          conclusion: r.conclusion,
          fin: r.updatedAt,
          rama: r.headBranch,
          ...(flujo === 'publicar' && r.conclusion === 'success'
            ? Object.fromEntries(
                Object.entries(pasosDe(r.databaseId)).filter(([, v]) => v !== undefined),
              )
            : {}),
        });
    } catch {
      console.error(`eventos: no se pudo leer «${flujo}» de GitHub (¿gh sin sesión?).`);
    }
  }
  return lista;
}

/** Cuándo entró cada commit a main: el primer empuje de main que lo contiene (de la actividad del repo). */
function entradasAMain() {
  try {
    const salida = execFileSync(
      'gh',
      [
        'api',
        'repos/{owner}/{repo}/activity?ref=refs/heads/main&per_page=100',
        '--jq',
        '.[] | [.after, .timestamp] | @tsv',
      ],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    );
    const entradas = [];
    for (const l of salida.split('\n').filter(Boolean)) {
      const [sha, t] = l.split('\t');
      entradas.push({ sha, t });
      // Todo commit que trae ese empuje entra a main a esa hora (el de la rama, no solo la punta).
      try {
        for (const s of git(['rev-list', '--max-count=200', `${sha}^1..${sha}`]).split('\n'))
          if (s && s !== sha) entradas.push({ sha: s, t });
      } catch {
        // Commit que esta copia no tiene: se mide solo la punta.
      }
    }
    // El empuje más antiguo gana (la primera vez que entró).
    return entradas.sort((a, b) => (a.t < b.t ? -1 : 1));
  } catch {
    console.error('eventos: no se pudo leer la actividad de main en GitHub.');
    return [];
  }
}

const minutos = (x) => (x === null ? '—' : `${(x / 60000).toFixed(1)} min`);

function principal(argv) {
  const [orden, ...resto] = argv;
  const valor = (n, d) => {
    const i = resto.indexOf(n);
    return i >= 0 ? resto.at(i + 1) : d;
  };
  if (orden === 'ver') {
    for (const e of leerEventos().slice(-Number(valor('--ultimos', 30))))
      console.log(JSON.stringify(e));
    return 0;
  }
  if (orden === 'informe') {
    const dias = Number(valor('--dias', 7));
    const desde = Date.now() - dias * 864e5;
    const eventos = leerEventos().filter((e) => new Date(e.t).getTime() >= desde);
    const t = tramos(eventos, corridasNube(dias), entradasAMain());
    if (resto.includes('--json')) console.log(JSON.stringify(t, null, 2));
    else
      for (const [k, r] of Object.entries(t))
        console.log(
          `${k.padEnd(24)} n=${String(r.n).padStart(4)}  p50 ${minutos(r.p50)}  p90 ${minutos(r.p90)}  p95 ${minutos(r.p95)}`,
        );
    return 0;
  }
  console.error('Uso: node scripts/devex/eventos.mjs <informe|ver> [--dias N] [--json]');
  return 2;
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  process.exit(principal(process.argv.slice(2)));

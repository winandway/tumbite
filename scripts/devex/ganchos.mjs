// C-GANCHOS-CENTRALES (16 dic 2026, sesión DevEx por orden de Gerencia: «ganchos al día en todas las
// copias»). Antes cada copia (worktree) corría los ganchos de SU rama: la ruta de ganchos era relativa
// (`.husky/_`) y husky la volvía a escribir en cada `npm install`. De 115 copias vivas, 44 corrían
// pruebas en cada commit y 60 la verificación completa en cada empuje, en una sola Mac.
//
// Ahora TODAS las copias usan UNA carpeta de ganchos, con ruta ABSOLUTA, dentro de la carpeta común de
// git (`<.git>/divoox-ganchos`). Su contenido se genera desde origin/main (la política vigente), no
// desde la rama de cada copia, y se pone al día solo cuando origin/main cambia esa política.
//   - commit: lint-staged (formato y reglas de lo preparado) y gitleaks (secretos). Segundos, sin fila.
//   - empuje: el pre-push ligero de origin/main (formato, reglas, tipos y secretos de lo que sube).
//   - unión: los índices generados (CANDADOS.md y las novedades) se unen solos (C-CANDADOS-UN-ARCHIVO).
// Nada de esto es la defensa real: la defensa es el verify completo en la nube (C-MAIN-SOLO-VERDE).
// Nunca --no-verify ni HUSKY=0.
//
// Uso:
//   node scripts/devex/ganchos.mjs instalar [--desde <ref>] [--sin-fetch]   genera la carpeta central y la
//                                                    fija en la config común y en CADA copia (no toca ramas)
//   node scripts/devex/ganchos.mjs preparar          lo que corre `npm install` (en vez de husky): nunca falla
//   node scripts/devex/ganchos.mjs reparar           vuelve a apuntar esta copia y la config común a la central
//   node scripts/devex/ganchos.mjs inventario [--json]   cada copia: ¿usa la central? ¿instalación propia?
import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CARPETA_CENTRAL = 'divoox-ganchos';
/** Lo que se copia de origin/main a la carpeta central (la política). Solo módulos de Node. */
export const POLITICA = [
  'scripts/devex/gancho.mjs',
  'scripts/devex/ganchos.mjs',
  'scripts/devex/candados.mjs',
  'scripts/devex/novedades.mjs',
  'scripts/devex/eventos.mjs',
  'scripts/verify/prepush-ligero.mjs',
  'scripts/verify/en-fila.mjs',
  'scripts/verify/fila.mjs',
];
/** Los ganchos de git que se generan (cada uno llama a gancho.mjs con su nombre). */
export const GANCHOS = [
  'pre-commit',
  'pre-merge-commit',
  'post-merge',
  'post-commit',
  'pre-push',
  'post-checkout',
];
/** Los controladores de unión de los índices generados (y su archivo en .gitattributes). */
export const CONTROLADORES = {
  candados: 'scripts/devex/candados.mjs',
  novedades: 'scripts/devex/novedades.mjs',
};

const git = (args, cwd) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const gitOk = (args, cwd) => spawnSync('git', args, { cwd, stdio: 'ignore' }).status === 0;

export const carpetaComun = (cwd) =>
  git(['rev-parse', '--path-format=absolute', '--git-common-dir'], cwd);
export const carpetaCentral = (cwd) => join(carpetaComun(cwd), CARPETA_CENTRAL);

/** El gancho de git: un envoltorio corto que llama a la política central con su nombre. */
export const envoltorio = (nombre, sha) => `#!/bin/sh
# C-GANCHOS-CENTRALES: generado por scripts/devex/ganchos.mjs desde origin/main ${sha}. NO SE EDITA:
# se regenera solo cuando origin/main cambia la política. Nunca --no-verify ni HUSKY=0.
exec node "$(dirname "$0")/politica/scripts/devex/gancho.mjs" ${nombre} "$@"
`;

/**
 * La huella de la política en una referencia: si cambia, la carpeta central se regenera. Es la lista de
 * los objetos de git de cada archivo de la política (un archivo que falta cuenta como «-»).
 */
export function huella(ref, cwd) {
  const r = spawnSync('git', ['rev-parse', ...POLITICA.map((p) => `${ref}:${p}`)], {
    cwd,
    encoding: 'utf8',
  });
  const lineas = r.stdout.trim().split('\n');
  return POLITICA.map((p, i) =>
    /^[0-9a-f]{40}$/.test(lineas.at(i) ?? '') ? lineas.at(i) : '-',
  ).join(',');
}

export const tienePolitica = (ref, cwd) =>
  gitOk(['cat-file', '-e', `${ref}:scripts/devex/gancho.mjs`], cwd);

export function leerVersion(central) {
  try {
    return JSON.parse(readFileSync(join(central, 'VERSION.json'), 'utf8'));
  } catch {
    return null;
  }
}

/** Genera la carpeta central desde `ref` (por defecto origin/main). Escribe aparte y cambia de golpe. */
export function generar(cwd, ref = 'origin/main') {
  const comun = carpetaComun(cwd);
  const central = join(comun, CARPETA_CENTRAL);
  if (!tienePolitica(ref, cwd))
    throw new Error(`${ref} todavía no trae la política central (scripts/devex/gancho.mjs).`);
  const sha = git(['rev-parse', `${ref}^{commit}`], cwd);
  const nueva = `${central}.nueva-${process.pid}`;
  rmSync(nueva, { recursive: true, force: true });
  for (const p of POLITICA) {
    if (!gitOk(['cat-file', '-e', `${ref}:${p}`], cwd)) continue;
    const destino = join(nueva, 'politica', p);
    mkdirSync(dirname(destino), { recursive: true });
    writeFileSync(destino, execFileSync('git', ['show', `${ref}:${p}`], { cwd, maxBuffer: 64e6 }));
  }
  escribirEnvoltorios(nueva, sha);
  writeFileSync(
    join(nueva, 'VERSION.json'),
    JSON.stringify(
      { desde: ref, sha, huella: huella(ref, cwd), generado: new Date().toISOString() },
      null,
      2,
    ) + '\n',
  );
  const vieja = `${central}.vieja-${process.pid}`;
  if (existsSync(central)) renameSync(central, vieja);
  renameSync(nueva, central);
  rmSync(vieja, { recursive: true, force: true });
  // Los envoltorios los decide la política NUEVA (puede traer un gancho más o uno menos): se le pide a
  // su propio ganchos.mjs que los escriba. Si falla, quedan los de esta versión, que también sirven.
  spawnSync('node', [join(central, 'politica/scripts/devex/ganchos.mjs'), 'envoltorios', sha], {
    cwd,
    stdio: 'ignore',
  });
  return { central, sha };
}

/** Escribe un envoltorio por gancho de esta política y quita los que ya no lo son. */
export function escribirEnvoltorios(central, sha) {
  for (const g of GANCHOS) {
    writeFileSync(join(central, g), envoltorio(g, sha.slice(0, 10)));
    chmodSync(join(central, g), 0o755);
  }
  for (const n of readdirSync(central))
    if (!GANCHOS.includes(n) && n !== 'politica' && n !== 'VERSION.json')
      rmSync(join(central, n), { force: true });
}

/** Las copias (worktrees) del repositorio, la principal incluida, con si existen todavía. */
export function copias(cwd) {
  const salida = git(['worktree', 'list', '--porcelain'], cwd);
  return salida
    .split('\n\n')
    .map((b) => {
      const ruta = b.match(/^worktree (.+)$/m)?.[1];
      const rama = b.match(/^branch refs\/heads\/(.+)$/m)?.[1] ?? null;
      const cabeza = b.match(/^HEAD ([0-9a-f]+)$/m)?.[1] ?? null;
      return ruta ? { ruta, rama, cabeza, existe: existsSync(ruta) } : null;
    })
    .filter(Boolean);
}

/**
 * Deja la config apuntando a la central: la común (la usan las copias nuevas) y la propia de la copia
 * (config.worktree: ninguna instalación de una rama vieja la pisa, porque husky escribe en la común).
 * Solo escribe si hace falta. Devuelve lo que cambió.
 */
export function apuntar(cwd, { todas = false } = {}) {
  const comun = carpetaComun(cwd);
  const central = join(comun, CARPETA_CENTRAL);
  const cambios = [];
  const fijar = (args, valor, donde) => {
    const r = spawnSync('git', [...args, '--get', donde.clave], {
      cwd: donde.cwd,
      encoding: 'utf8',
    });
    if (r.stdout.trim() === valor) return;
    execFileSync('git', [...args, donde.clave, valor], { cwd: donde.cwd, stdio: 'ignore' });
    cambios.push(`${donde.que}: ${donde.clave}`);
  };
  const enComun = ['config', '--file', join(comun, 'config')];
  if (
    spawnSync('git', [...enComun, '--get', 'extensions.worktreeConfig'], {
      encoding: 'utf8',
    }).stdout.trim() !== 'true'
  )
    execFileSync('git', [...enComun, 'extensions.worktreeConfig', 'true']);
  fijar(enComun, central, { clave: 'core.hooksPath', cwd, que: 'config común' });
  for (const [nombre, guion] of Object.entries(CONTROLADORES)) {
    fijar(enComun, `índice generado (${nombre})`, {
      clave: `merge.${nombre}.name`,
      cwd,
      que: 'config común',
    });
    fijar(enComun, `node "${join(central, 'politica', guion)}" fusionar %O %A %B`, {
      clave: `merge.${nombre}.driver`,
      cwd,
      que: 'config común',
    });
  }
  const lista = todas ? copias(cwd).filter((c) => c.existe) : [{ ruta: cwd }];
  for (const c of lista)
    try {
      fijar(['config', '--worktree'], central, {
        clave: 'core.hooksPath',
        cwd: c.ruta,
        que: c.ruta,
      });
    } catch {
      cambios.push(`${c.ruta}: NO se pudo fijar (copia rota)`);
    }
  return cambios;
}

/** ¿Hay que regenerar? Si la central falta o si la política de origin/main cambió. */
export function alDia(cwd, ref = 'origin/main') {
  const central = carpetaCentral(cwd);
  const v = leerVersion(central);
  if (!v || !existsSync(join(central, 'pre-commit'))) return false;
  return v.huella === huella(ref, cwd);
}

/** Lo que corre cada gancho al empezar: barato (dos o tres lecturas de git) y nunca falla. */
export function ponerAlDia(cwd, { ref = 'origin/main' } = {}) {
  try {
    if (tienePolitica(ref, cwd) && !alDia(cwd, ref)) {
      const { sha } = generar(cwd, ref);
      console.log(`ganchos centrales: puestos al día con ${ref} (${sha.slice(0, 10)}).`);
    }
    if (existsSync(join(carpetaCentral(cwd), 'pre-commit'))) {
      const c = apuntar(cwd);
      if (c.length) console.log(`ganchos centrales: reparado (${c.join('; ')}).`);
    }
  } catch (e) {
    console.error(`ganchos centrales: no se pudo revisar (${e.message}); el gancho sigue.`);
  }
}

export function inventario(cwd) {
  const central = carpetaCentral(cwd);
  return copias(cwd).map((c) => {
    if (!c.existe) return { ...c, ruta_ganchos: null, central: false, instalacion_propia: false };
    const r = spawnSync('git', ['config', 'core.hooksPath'], { cwd: c.ruta, encoding: 'utf8' });
    const ruta = (r.stdout ?? '').trim();
    return {
      ...c,
      ruta_ganchos: ruta || '(ninguna)',
      central: ruta === central,
      instalacion_propia: existsSync(join(c.ruta, 'node_modules', '.package-lock.json')),
    };
  });
}

function principal(argv) {
  const [orden, ...resto] = argv;
  const cwd = process.cwd();
  const valor = (n, d) => {
    const i = resto.indexOf(n);
    return i >= 0 ? resto.at(i + 1) : d;
  };
  if (orden === 'instalar') {
    const ref = valor('--desde', 'origin/main');
    if (!resto.includes('--sin-fetch') && ref === 'origin/main') {
      const r = spawnSync('git', ['fetch', '--quiet', 'origin', 'main'], { cwd, timeout: 60_000 });
      if (r.status !== 0)
        console.error('ganchos: no se pudo traer origin/main; se usa el que hay.');
    }
    const { central, sha } = generar(cwd, ref);
    const cambios = apuntar(cwd, { todas: true });
    const inv = inventario(cwd).filter((c) => c.existe);
    console.log(
      `ganchos centrales: ${central} desde ${ref} (${sha.slice(0, 10)}). ${cambios.length} ajuste(s); ` +
        `${inv.filter((c) => c.central).length} de ${inv.length} copias vivas usan la central.`,
    );
    return 0;
  }
  if (orden === 'preparar') {
    // Lo llama `npm install`/`npm ci` («prepare»). En la nube no hay ganchos que poner. Nunca falla:
    // una instalación no se cae por los ganchos.
    if (process.env.CI) return 0;
    try {
      if (tienePolitica('origin/main', cwd)) ponerAlDia(cwd);
      else {
        // origin/main todavía no trae la política central: se deja todo como estaba (husky).
        spawnSync('npx', ['--no', 'husky'], { cwd, stdio: 'inherit' });
      }
    } catch (e) {
      console.error(`ganchos: ${e.message}`);
    }
    return 0;
  }
  if (orden === 'envoltorios') {
    // Lo llama `generar` con el ganchos.mjs de la política nueva, ya dentro de la carpeta central.
    escribirEnvoltorios(carpetaCentral(cwd), resto[0] ?? '');
    return 0;
  }
  if (orden === 'reparar') {
    ponerAlDia(cwd);
    return 0;
  }
  if (orden === 'inventario') {
    const inv = inventario(cwd);
    const vivas = inv.filter((c) => c.existe);
    if (resto.includes('--json')) console.log(JSON.stringify(inv, null, 2));
    else {
      for (const c of vivas.filter((x) => !x.central))
        console.log(`no central: ${c.ruta} (${c.rama ?? 'sin rama'}) → ${c.ruta_ganchos}`);
      console.log(
        `copias vivas ${vivas.length} · con la central ${vivas.filter((c) => c.central).length} · ` +
          `con otra ruta ${vivas.filter((c) => !c.central).length} · sin instalación propia ` +
          `${vivas.filter((c) => !c.instalacion_propia).length} · borradas sin podar ${inv.length - vivas.length}`,
      );
    }
    return vivas.every((c) => c.central) ? 0 : 1;
  }
  console.error('Uso: node scripts/devex/ganchos.mjs <instalar|preparar|reparar|inventario>');
  return 2;
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  process.exit(principal(process.argv.slice(2)));

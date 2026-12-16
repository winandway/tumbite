// C-COPIAS-LIMPIEZA-EN-SECO (16 dic 2026, sesión DevEx por orden de Gerencia). Inventario de las copias
// (worktrees) que se PODRÍAN limpiar: sin cambios sin commit, sin archivos nuevos y con su punta ya
// guardada (contenida en origin/main o empujada igual a su rama del remoto). NUNCA borra nada: escribe la
// lista para Gerencia. Borrar es una decisión aparte, con orden expresa y su registro.
//
// Uso:
//   node scripts/devex/copias.mjs inventario [--salida <archivo.md>] [--json]
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { copias } from './ganchos.mjs';

const ok = (cwd, ...a) => spawnSync('git', a, { cwd, stdio: 'ignore' }).status === 0;
const salida = (cwd, ...a) => (spawnSync('git', a, { cwd, encoding: 'utf8' }).stdout ?? '').trim();

/**
 * Decide si una copia se puede limpiar, con su motivo. Pura: la prueba la recorre.
 * `c`: { principal, actual, sucia, enMain, empujadaIgual, existe }
 */
export function clasificar(c, minDias = 1) {
  if (!c.existe)
    return { limpiable: true, motivo: 'la carpeta ya no existe (falta «git worktree prune»)' };
  if (c.principal) return { limpiable: false, motivo: 'es la carpeta principal' };
  if (c.actual) return { limpiable: false, motivo: 'es la copia de esta sesión' };
  if (c.sucia) return { limpiable: false, motivo: 'tiene cambios sin commit o archivos nuevos' };
  if (c.diasQuieta !== null && c.diasQuieta !== undefined && c.diasQuieta < minDias)
    return { limpiable: false, motivo: 'tuvo un commit o cambio de rama hace menos de un día' };
  if (c.enMain) return { limpiable: true, motivo: 'su punta ya está en origin/main' };
  if (c.empujadaIgual) return { limpiable: true, motivo: 'su punta está empujada igual a su rama' };
  return { limpiable: false, motivo: 'tiene commits que no están en origin/main ni empujados' };
}

export function revisar(cwd, { minDias = 1 } = {}) {
  const actual = salida(cwd, 'rev-parse', '--show-toplevel');
  const lista = copias(cwd);
  return lista.map((c, i) => {
    const base = { ...c, principal: i === 0, actual: c.ruta === actual };
    if (!c.existe) return { ...base, ...clasificar(base, minDias) };
    // El último commit o cambio de rama queda en logs/HEAD («git status» no lo toca; el índice sí).
    const gitdir = salida(c.ruta, 'rev-parse', '--absolute-git-dir');
    const marca = [join(gitdir, 'logs', 'HEAD'), join(gitdir, 'HEAD')].find((f) => existsSync(f));
    const diasQuieta = marca ? Math.floor((Date.now() - statSync(marca).mtimeMs) / 864e5) : null;
    const sucia =
      salida(c.ruta, '--no-optional-locks', 'status', '--porcelain', '--untracked-files=normal') !==
      '';
    const enMain = !!c.cabeza && ok(cwd, 'merge-base', '--is-ancestor', c.cabeza, 'origin/main');
    const remoto = c.rama ? salida(cwd, 'rev-parse', '--verify', '-q', `origin/${c.rama}`) : '';
    const empujadaIgual =
      !!remoto && !!c.cabeza && ok(cwd, 'merge-base', '--is-ancestor', c.cabeza, remoto);
    const paquetes = existsSync(join(c.ruta, 'node_modules'));
    const instalacionPropia = existsSync(join(c.ruta, 'node_modules', '.package-lock.json'));
    const r = { ...base, sucia, enMain, empujadaIgual, paquetes, instalacionPropia, diasQuieta };
    return { ...r, ...clasificar(r, minDias) };
  });
}

export function informe(lista, fecha = new Date().toISOString().slice(0, 16).replace('T', ' ')) {
  const limpiables = lista.filter((c) => c.limpiable);
  const conPaquetes = limpiables.filter((c) => c.paquetes).length;
  // C-INSTALACION-PROPIA: las copias en uso sin paquetes propios toman los de la carpeta principal.
  const sinInstalar = lista.filter(
    (c) => c.existe && !c.principal && c.diasQuieta === 0 && !c.instalacionPropia,
  );
  const filas = (xs) =>
    xs
      .map(
        (c) =>
          `- \`${c.ruta}\` · ${c.rama ?? 'sin rama'} · ${c.motivo}${c.paquetes ? ' · con node_modules (~1,4 GB)' : ''}${c.diasQuieta !== null && c.diasQuieta !== undefined ? ` · quieta ${c.diasQuieta} d` : ''}`,
      )
      .join('\n');
  return `# Copias (worktrees) que se podrían limpiar — ${fecha} UTC

Generado por \`node scripts/devex/copias.mjs inventario\`. **No se borró nada.** Limpiar es decisión de
Gerencia; cada copia de esta lista no tiene cambios sin commit ni archivos nuevos, y su punta ya está en
origin/main o empujada igual a su rama.

- Copias en total: ${lista.length}
- Se podrían limpiar: ${limpiables.length} (${conPaquetes} con node_modules propio: unos ${(conPaquetes * 1.4).toFixed(0)} GB de disco)
- Se quedan: ${lista.length - limpiables.length}
- En uso (movimiento en el último día) SIN instalación propia: ${sinInstalar.length}${sinInstalar.length ? ` (${sinInstalar.map((c) => c.rama ?? c.ruta).join(', ')}): \`node scripts/devex/instalar.mjs\` dentro de cada una` : ''}

Cómo se limpiaría una (con la orden expresa, una por una): \`git worktree remove <ruta>\` (git se niega
si tiene cambios) y, al final, \`git worktree prune\`.

## Se podrían limpiar

${filas(limpiables) || '- ninguna'}

## Se quedan (con su motivo)

${filas(lista.filter((c) => !c.limpiable))}
`;
}

function principal(argv) {
  const [orden, ...resto] = argv;
  if (orden !== 'inventario') {
    console.error('Uso: node scripts/devex/copias.mjs inventario [--salida <archivo.md>] [--json]');
    return 2;
  }
  const cwd = process.cwd();
  spawnSync('git', ['fetch', '--quiet', 'origin'], { cwd, timeout: 120_000 });
  const lista = revisar(cwd);
  if (resto.includes('--json')) {
    console.log(JSON.stringify(lista, null, 2));
    return 0;
  }
  const i = resto.indexOf('--salida');
  const texto = informe(lista);
  if (i >= 0 && resto.at(i + 1)) {
    writeFileSync(resto.at(i + 1), texto);
    console.log(`copias: lista escrita en ${resto.at(i + 1)} (no se borró nada).`);
  } else console.log(texto);
  const l = lista.filter((c) => c.limpiable).length;
  console.log(
    `copias: ${lista.length} en total, ${l} se podrían limpiar, ${lista.length - l} se quedan.`,
  );
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  execFileSync('git', ['rev-parse', '--git-dir'], { stdio: 'ignore' });
  process.exit(principal(process.argv.slice(2)));
}

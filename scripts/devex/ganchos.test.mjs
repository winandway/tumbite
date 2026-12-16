// C-GANCHOS-CENTRALES: todas las copias corren la política de origin/main, desde una carpeta central con
// ruta absoluta, sin tocar sus ramas; se repara sola si una instalación vieja (husky) la pisa y se pone
// al día cuando origin/main cambia la política. Vista en ROJO: con la ruta relativa de siempre, una
// copia de una rama vieja corre el gancho de SU rama (el commit con pruebas de antes).
import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { POLITICA } from './ganchos.mjs';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
let base;
let principal;
const g = (cwd, ...a) =>
  execFileSync('git', a, {
    cwd,
    encoding: 'utf8',
    stdio: 'pipe',
    env: { ...process.env, GIT_AUTHOR_DATE: '', GIT_COMMITTER_DATE: '' },
  }).trim();
const marca = () => join(base, 'marca.txt');
const leerMarca = () => (existsSync(marca()) ? readFileSync(marca(), 'utf8') : '');

function commitEn(cwd, nombre) {
  writeFileSync(join(cwd, `${nombre}.txt`), `${nombre}\n`);
  g(cwd, 'add', '.');
  const t = Date.now();
  g(cwd, 'commit', '-qm', nombre);
  return Date.now() - t;
}

beforeAll(() => {
  base = realpathSync(mkdtempSync(join(tmpdir(), 'ganchos-')));
  principal = join(base, 'repo');
  mkdirSync(principal);
  g(principal, 'init', '-q', '-b', 'main');
  g(principal, 'config', 'user.email', 'p@ejemplo.com');
  g(principal, 'config', 'user.name', 'prueba');
  g(principal, 'config', 'extensions.worktreeConfig', 'true');
  // La rama vieja: su propio gancho de commit «con pruebas», con la ruta RELATIVA de siempre.
  mkdirSync(join(principal, 'ganchos-de-la-rama'));
  writeFileSync(
    join(principal, 'ganchos-de-la-rama/pre-commit'),
    `#!/bin/sh\necho "gancho de la rama vieja (pruebas en la Mac)" >> "${marca()}"\n`,
  );
  chmodSync(join(principal, 'ganchos-de-la-rama/pre-commit'), 0o755);
  writeFileSync(join(principal, 'leeme.txt'), 'hola\n');
  g(principal, 'add', '.');
  g(principal, 'commit', '-qm', 'rama vieja', '--no-verify');
  g(principal, 'config', 'core.hooksPath', 'ganchos-de-la-rama');
  g(principal, 'branch', 'vieja-1');
  g(principal, 'branch', 'vieja-2');
  g(principal, 'worktree', 'add', '-q', join(base, 'copia-1'), 'vieja-1');
  g(principal, 'worktree', 'add', '-q', join(base, 'copia-2'), 'vieja-2');
});

afterAll(() => rmSync(base, { recursive: true, force: true }));

describe('ganchos centrales', () => {
  it('ROJO de antes: con la ruta relativa, cada copia corre el gancho de su rama', () => {
    commitEn(join(base, 'copia-1'), 'antes');
    expect(leerMarca()).toContain('gancho de la rama vieja');
  });

  it('instalar desde origin/main: todas las copias apuntan a la central, sin tocar sus ramas', () => {
    // main trae la política (los guiones de verdad del repositorio) y origin/main la apunta.
    for (const p of POLITICA) {
      mkdirSync(dirname(join(principal, p)), { recursive: true });
      copyFileSync(join(RAIZ, p), join(principal, p));
    }
    g(principal, 'add', '.');
    g(principal, 'commit', '-qm', 'política central', '--no-verify');
    g(principal, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
    const ramasAntes = g(principal, 'branch', '-v');

    execFileSync('node', ['scripts/devex/ganchos.mjs', 'instalar', '--sin-fetch'], {
      cwd: principal,
      stdio: 'pipe',
    });
    const central = join(principal, '.git', 'divoox-ganchos');
    expect(existsSync(join(central, 'pre-commit'))).toBe(true);
    for (const c of [principal, join(base, 'copia-1'), join(base, 'copia-2')])
      expect(g(c, 'config', 'core.hooksPath')).toBe(central);
    expect(g(principal, 'branch', '-v')).toBe(ramasAntes);
    expect(g(principal, 'config', 'merge.candados.driver')).toContain(
      join(central, 'politica/scripts/devex/candados.mjs'),
    );
  });

  it('las dos copias de ramas viejas hacen commit con la política central (sin el gancho de su rama)', () => {
    rmSync(marca(), { force: true });
    const t1 = commitEn(join(base, 'copia-1'), 'despues-1');
    const t2 = commitEn(join(base, 'copia-2'), 'despues-2');
    expect(leerMarca()).toBe('');
    expect(t1).toBeLessThan(15_000);
    expect(t2).toBeLessThan(15_000);
    const eventos = readFileSync(join(principal, '.git/divoox-devex/eventos.jsonl'), 'utf8');
    expect(eventos).toContain('"tipo":"commit_gancho"');
    expect(eventos).toContain('"rama":"vieja-2"');
  });

  it('si una instalación vieja (husky) pisa la ruta común, las copias siguen en la central y el próximo gancho la repara', () => {
    // Lo que hace husky en cada `npm install` de una rama vieja.
    g(join(base, 'copia-1'), 'config', 'core.hooksPath', '.husky/_');
    expect(g(principal, 'config', '--file', '.git/config', 'core.hooksPath')).toBe('.husky/_');
    expect(g(join(base, 'copia-2'), 'config', 'core.hooksPath')).toBe(
      join(principal, '.git', 'divoox-ganchos'),
    );
    commitEn(join(base, 'copia-2'), 'repara');
    expect(g(principal, 'config', '--file', '.git/config', 'core.hooksPath')).toBe(
      join(principal, '.git', 'divoox-ganchos'),
    );
  });

  it('cuando origin/main cambia la política, la central se pone al día sola en el siguiente gancho', () => {
    const version = () =>
      JSON.parse(readFileSync(join(principal, '.git/divoox-ganchos/VERSION.json'), 'utf8')).sha;
    const antes = version();
    writeFileSync(
      join(principal, 'scripts/devex/gancho.mjs'),
      readFileSync(join(principal, 'scripts/devex/gancho.mjs'), 'utf8') +
        '\n// cambio de política\n',
    );
    g(principal, 'commit', '-qam', 'política nueva', '--no-verify');
    g(principal, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
    commitEn(join(base, 'copia-1'), 'al-dia');
    expect(version()).not.toBe(antes);
    expect(version()).toBe(g(principal, 'rev-parse', 'HEAD'));
    expect(
      readFileSync(
        join(principal, '.git/divoox-ganchos/politica/scripts/devex/gancho.mjs'),
        'utf8',
      ),
    ).toContain('cambio de política');
  });

  it('una copia nueva queda apuntando a la central', () => {
    g(principal, 'worktree', 'add', '-q', '-b', 'nueva', join(base, 'copia-nueva'), 'main');
    expect(g(join(base, 'copia-nueva'), 'config', '--worktree', 'core.hooksPath')).toBe(
      join(principal, '.git', 'divoox-ganchos'),
    );
  });

  it('el inventario dice cuántas copias usan la central', () => {
    const r = execFileSync('node', ['scripts/devex/ganchos.mjs', 'inventario'], {
      cwd: principal,
      encoding: 'utf8',
    });
    expect(r).toMatch(/copias vivas 4 · con la central 4 · con otra ruta 0/);
  });
});

describe('el repositorio usa la política central', () => {
  it('npm install ya no llama a husky: llama al instalador central', () => {
    const pkg = JSON.parse(readFileSync(join(RAIZ, 'package.json'), 'utf8'));
    expect(pkg.scripts.prepare).toBe('node scripts/devex/ganchos.mjs preparar');
  });
  it('cada archivo de la política existe y solo usa módulos de Node (se copia tal cual)', () => {
    for (const p of POLITICA) {
      const texto = readFileSync(join(RAIZ, p), 'utf8');
      const importa = [...texto.matchAll(/^import .* from '([^']+)';$/gm)].map((m) => m[1]);
      for (const i of importa) expect(i.startsWith('node:') || i.startsWith('./')).toBe(true);
    }
  });
});

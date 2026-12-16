// C-NOVEDADES-UN-ARCHIVO: cada novedad de conductores en su archivo, el índice generado y la unión de
// dos ramas sin choque. Vista en ROJO: la lista de siempre (dos ramas agregan arriba) chocaba.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import {
  clavesDe,
  comprobar,
  fusionar,
  generarIndice,
  ordenar,
  regenerar,
  sueltas,
} from './novedades.mjs';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const GUION = fileURLToPath(new URL('./novedades.mjs', import.meta.url));
const A = 'novedad-2026-12-16-a';
const B = 'novedad-2026-12-16-b';
const VIEJA = 'novedad-2026-12-01-vieja';

describe('el índice de novedades', () => {
  it('más nuevas primero y una línea por novedad', () => {
    const t = generarIndice([VIEJA, A, B]);
    expect(clavesDe(t)).toEqual([B, A, VIEJA]);
    expect(t).toContain('  novedad_2026_12_16_b,\n  novedad_2026_12_16_a,\n');
  });

  it('la unión es de conjuntos: suma lo nuevo de cada lado y respeta lo que un lado quitó', () => {
    const base = generarIndice([VIEJA]);
    expect(clavesDe(fusionar(base, generarIndice([VIEJA, A]), generarIndice([VIEJA, B])))).toEqual([
      B,
      A,
      VIEJA,
    ]);
    expect(clavesDe(fusionar(base, generarIndice([]), generarIndice([VIEJA, B])))).toEqual([B]);
  });

  it('el índice del repositorio es el generado y cada archivo tiene nombre de novedad', () => {
    expect(comprobar(RAIZ)).toEqual([]);
  });
});

const temporales = [];
afterAll(() => temporales.forEach((d) => rmSync(d, { recursive: true, force: true })));

function repo() {
  const d = mkdtempSync(join(tmpdir(), 'novedades-'));
  temporales.push(d);
  const g = (...a) => execFileSync('git', a, { cwd: d, encoding: 'utf8', stdio: 'pipe' });
  g('init', '-q', '-b', 'main');
  g('config', 'user.email', 'p@ejemplo.com');
  g('config', 'user.name', 'prueba');
  g('config', 'core.hooksPath', '/dev/null');
  return { d, g };
}

const archivo = (d, clave) =>
  writeFileSync(
    join(d, 'apps/servidor/src/novedades', `${clave}.ts`),
    `export default { clave: '${clave}' };\n`,
  );

describe('dos ramas con novedades nuevas', () => {
  it('la lista de siempre, con las dos agregando arriba, CHOCA (por eso se partió)', () => {
    const { d, g } = repo();
    const lista = (...xs) => `export const L = [\n${xs.map((x) => `  '${x}',\n`).join('')}];\n`;
    writeFileSync(join(d, 'l.ts'), lista(VIEJA));
    g('add', '.');
    g('commit', '-qm', 'base');
    g('checkout', '-qb', 'a');
    writeFileSync(join(d, 'l.ts'), lista(A, VIEJA));
    g('commit', '-qam', 'a');
    g('checkout', '-q', 'main');
    writeFileSync(join(d, 'l.ts'), lista(B, VIEJA));
    g('commit', '-qam', 'b');
    expect(() => g('merge', '-q', '--no-edit', 'a')).toThrow();
  });

  it('un archivo por novedad y el índice con su controlador de unión: se unen sin tocar nada', () => {
    const { d, g } = repo();
    g('config', 'merge.novedades.driver', `node "${GUION}" fusionar %O %A %B`);
    writeFileSync(
      join(d, '.gitattributes'),
      'apps/servidor/src/novedadesConductores.ts merge=novedades\n',
    );
    mkdirSync(join(d, 'apps/servidor/src/novedades'), { recursive: true });
    archivo(d, VIEJA);
    regenerar(d);
    g('add', '.');
    g('commit', '-qm', 'base');
    g('checkout', '-qb', 'a');
    archivo(d, A);
    regenerar(d);
    g('add', '.');
    g('commit', '-qm', 'a');
    g('checkout', '-q', 'main');
    archivo(d, B);
    regenerar(d);
    g('add', '.');
    g('commit', '-qm', 'b');
    g('merge', '-q', '--no-edit', 'a');
    expect(comprobar(d)).toEqual([]);
    expect(
      clavesDe(readFileSync(join(d, 'apps/servidor/src/novedadesConductores.ts'), 'utf8')),
    ).toEqual([B, A, VIEJA]);
  });

  it('una rama vieja que agregó su novedad dentro de la lista de siempre no la pierde', () => {
    const vieja = (...xs) =>
      `export const NOVEDADES_CONDUCTORES: readonly NovedadConductores[] = [\n${xs
        .map((c) => `  {\n    clave: '${c}',\n    desde: 'x',\n  },\n`)
        .join('')}];\n`;
    const t = fusionar(vieja(VIEJA), generarIndice([VIEJA, A]), vieja(B, VIEJA));
    expect(clavesDe(t)).toEqual([A, VIEJA]);
    expect(sueltas(t).map((x) => x.clave)).toEqual([B]);
    const { d } = repo();
    mkdirSync(join(d, 'apps/servidor/src/novedades'), { recursive: true });
    archivo(d, VIEJA);
    archivo(d, A);
    writeFileSync(join(d, 'apps/servidor/src/novedadesConductores.ts'), t);
    expect(comprobar(d)[0]).toMatch(/sueltas/);
    expect(ordenar(d).movidas).toEqual([B]);
    expect(readFileSync(join(d, `apps/servidor/src/novedades/${B}.ts`), 'utf8')).toContain(
      `clave: '${B}'`,
    );
    expect(comprobar(d)).toEqual([]);
  });
  // Visto al unir origin/main el 16 dic: main BORRÓ una novedad revertida de la lista de siempre y la
  // unión la dejaba viva (su archivo seguía, el índice la importaba). Lo que un lado quita, se quita.
  it('una rama vieja que BORRÓ una novedad de la lista de siempre la quita también del archivo', () => {
    const vieja = (...xs) =>
      `export const NOVEDADES_CONDUCTORES: readonly NovedadConductores[] = [\n${xs
        .map((c) => `  {\n    clave: '${c}',\n    desde: 'x',\n  },\n`)
        .join('')}];\n`;
    // base: la lista vieja con VIEJA y B; nosotros: el índice con las dos más A; ellos: quitaron B.
    const t = fusionar(vieja(VIEJA, B), generarIndice([VIEJA, B, A]), vieja(VIEJA));
    expect(clavesDe(t)).toEqual([A, VIEJA]);
    const { d } = repo();
    mkdirSync(join(d, 'apps/servidor/src/novedades'), { recursive: true });
    for (const c of [VIEJA, A, B]) archivo(d, c);
    writeFileSync(join(d, 'apps/servidor/src/novedadesConductores.ts'), t);
    expect(comprobar(d)).not.toEqual([]);
    expect(ordenar(d).quitadas).toEqual([B]);
    expect(existsSync(join(d, `apps/servidor/src/novedades/${B}.ts`))).toBe(false);
    expect(comprobar(d)).toEqual([]);
  });
});

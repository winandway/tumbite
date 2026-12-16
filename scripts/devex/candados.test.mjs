// C-CANDADOS-UN-ARCHIVO: un archivo por candado, CANDADOS.md como índice generado, ninguno perdido y las
// ramas viejas se unen sin choque. Vista en ROJO: con el índice editado a mano, con un candado migrado
// borrado y con el CANDADOS.md de siempre (dos ramas que agregan arriba chocaban en cada tren).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import {
  CABECERA_INDICE,
  comprobar,
  fusionar,
  generarIndice,
  leerCarpeta,
  nombrar,
  nombreBase,
  ordenar,
  partir,
  sueltos,
  unir,
} from './candados.mjs';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const GUION = fileURLToPath(new URL('./candados.mjs', import.meta.url));

const VIEJO = `# Candados de Tumbite

Cada cosa que funciona.

## C-UNO · el primero (1 dic 2026) — todos los países

- **Qué:** uno.

## C-DOS y C-TRES · el segundo — Venezuela

- **Qué:** dos.

### 1. un subtítulo dentro

texto

## Ensayo general sin ID

- nada

## C-UNO · el primero, otra vez (2 dic 2026)

- **Qué:** repetido.
`;

describe('partir y unir', () => {
  it('ida y vuelta exacta, con subtítulos, secciones sin ID e IDs repetidos', () => {
    const p = partir(VIEJO);
    expect(p.secciones).toHaveLength(4);
    expect(unir(p)).toBe(VIEJO);
    expect(nombrar(p.secciones).map((s) => s.archivo)).toEqual([
      'C-UNO.md',
      'C-DOS.md',
      'sin-id-ensayo-general-sin-id.md',
      'C-UNO--2.md',
    ]);
  });

  it('el nombre sale del primer C-XXX del título', () => {
    expect(nombreBase('## C-CANDIDATOS-JUNTOS, C-OFERTA-15-SEGUNDOS y más')).toBe(
      'C-CANDIDATOS-JUNTOS',
    );
    expect(nombreBase('## Revisión de las pantallas en español (13 oct 2026)')).toBe(
      'sin-id-revision-de-las-pantallas-en-espanol-13-oct-2026',
    );
  });
});

describe('el índice', () => {
  it('una línea por candado, en orden alfabético y sin el README', () => {
    const t = generarIndice([
      { nombre: 'C-ZETA.md', texto: '## C-ZETA · z\n' },
      { nombre: 'README.md', texto: '# no\n' },
      { nombre: 'C-ALFA.md', texto: '## C-ALFA · a\n' },
    ]);
    expect(t.startsWith(CABECERA_INDICE)).toBe(true);
    expect(t.slice(CABECERA_INDICE.length).trim().split('\n')).toEqual([
      '- [C-ALFA](docs/candados/C-ALFA.md) · C-ALFA · a',
      '- [C-ZETA](docs/candados/C-ZETA.md) · C-ZETA · z',
    ]);
    expect(sueltos(t)).toHaveLength(0);
  });

  it('el CANDADOS.md del repositorio es el índice generado, nada suelto y ningún migrado perdido', () => {
    expect(comprobar(RAIZ)).toEqual([]);
    const migrados = readFileSync(join(RAIZ, 'docs/candados/migrados.txt'), 'utf8')
      .split('\n')
      .filter(Boolean);
    expect(migrados.length).toBe(1314);
    expect(leerCarpeta(RAIZ).length).toBeGreaterThanOrEqual(migrados.length);
    // Ninguno pasa de un archivo enorme otra vez: el índice es una fracción del de antes (2,9 MB).
    expect(readFileSync(join(RAIZ, 'CANDADOS.md')).length).toBeLessThan(600_000);
  });
});

// Un repositorio de juguete para ver la unión de verdad, con git.
const temporales = [];
afterAll(() => temporales.forEach((d) => rmSync(d, { recursive: true, force: true })));

function repo() {
  const d = mkdtempSync(join(tmpdir(), 'candados-'));
  temporales.push(d);
  const g = (...a) => execFileSync('git', a, { cwd: d, encoding: 'utf8', stdio: 'pipe' });
  g('init', '-q', '-b', 'main');
  g('config', 'user.email', 'p@ejemplo.com');
  g('config', 'user.name', 'prueba');
  g('config', 'core.hooksPath', '/dev/null');
  return { d, g };
}

const conDriver = (g) => {
  g('config', 'merge.candados.name', 'índice de candados');
  g('config', 'merge.candados.driver', `node "${GUION}" fusionar %O %A %B`);
};

describe('la unión de ramas', () => {
  it('el CANDADOS.md de siempre: dos ramas que agregan arriba CHOCAN (por eso se partió)', () => {
    const { d, g } = repo();
    writeFileSync(join(d, 'CANDADOS.md'), VIEJO);
    g('add', '.');
    g('commit', '-qm', 'base');
    g('checkout', '-qb', 'a');
    writeFileSync(
      join(d, 'CANDADOS.md'),
      VIEJO.replace('## C-UNO', '## C-NUEVO-A · a\n\n- a\n\n## C-UNO'),
    );
    g('commit', '-qam', 'a');
    g('checkout', '-q', 'main');
    writeFileSync(
      join(d, 'CANDADOS.md'),
      VIEJO.replace('## C-UNO', '## C-NUEVO-B · b\n\n- b\n\n## C-UNO'),
    );
    g('commit', '-qam', 'b');
    expect(() => g('merge', '-q', '--no-edit', 'a')).toThrow();
  });

  it('un archivo por candado: dos ramas con candados nuevos (vecinos en el índice) se unen sin tocar nada', () => {
    const { d, g } = repo();
    conDriver(g);
    writeFileSync(join(d, '.gitattributes'), 'CANDADOS.md merge=candados\n');
    mkdirSync(join(d, 'docs/candados'), { recursive: true });
    writeFileSync(join(d, 'docs/candados/C-UNO.md'), '## C-UNO · uno\n');
    ordenar(d);
    g('add', '.');
    g('commit', '-qm', 'base');
    g('checkout', '-qb', 'a');
    writeFileSync(join(d, 'docs/candados/C-NUEVO-A.md'), '## C-NUEVO-A · a\n');
    ordenar(d);
    g('add', '.');
    g('commit', '-qm', 'a');
    g('checkout', '-q', 'main');
    writeFileSync(join(d, 'docs/candados/C-NUEVO-B.md'), '## C-NUEVO-B · b\n');
    ordenar(d);
    g('add', '.');
    g('commit', '-qm', 'b');
    g('merge', '-q', '--no-edit', 'a');
    expect(comprobar(d)).toEqual([]);
    expect(readFileSync(join(d, 'CANDADOS.md'), 'utf8')).toContain('C-NUEVO-A');
  });

  it('una rama vieja que escribe arriba del CANDADOS.md de siempre se une sin conflicto y su candado pasa a su archivo', () => {
    const { d, g } = repo();
    conDriver(g);
    writeFileSync(join(d, '.gitattributes'), 'CANDADOS.md merge=candados\n');
    writeFileSync(join(d, 'CANDADOS.md'), VIEJO);
    g('add', '.');
    g('commit', '-qm', 'base vieja');
    // La rama vieja agrega su candado arriba y corrige uno que ya estaba.
    g('checkout', '-qb', 'vieja');
    writeFileSync(
      join(d, 'CANDADOS.md'),
      VIEJO.replace(
        '## C-UNO · el primero (1 dic',
        '## C-VIEJA · de la rama vieja\n\n- v\n\n## C-UNO · el primero (1 dic',
      ).replace('- **Qué:** dos.', '- **Qué:** dos, corregido.'),
    );
    g('commit', '-qam', 'vieja');
    // main migra a un archivo por candado.
    g('checkout', '-q', 'main');
    const { secciones } = partir(VIEJO);
    mkdirSync(join(d, 'docs/candados'), { recursive: true });
    for (const s of nombrar(secciones))
      writeFileSync(join(d, 'docs/candados', s.archivo), s.texto.replace(/\s+$/, '') + '\n');
    writeFileSync(join(d, 'CANDADOS.md'), generarIndice(leerCarpeta(d)));
    g('add', '.');
    g('commit', '-qm', 'migración');
    // Unir la rama vieja: el controlador no deja conflicto; «ordenar» (lo corre el gancho) lo reparte.
    g('merge', '-q', '--no-commit', 'vieja');
    expect(g('diff', '--name-only', '--diff-filter=U')).toBe('');
    expect(
      sueltos(readFileSync(join(d, 'CANDADOS.md'), 'utf8')).map((s) => nombreBase(s.titulo)),
    ).toEqual(['C-VIEJA', 'C-DOS']);
    const { movidos } = ordenar(d);
    expect(movidos).toEqual(['C-VIEJA.md', 'C-DOS.md']);
    expect(readFileSync(join(d, 'docs/candados/C-DOS.md'), 'utf8')).toContain('dos, corregido');
    expect(existsSync(join(d, 'docs/candados/C-DOS--2.md'))).toBe(false);
    expect(comprobar(d)).toEqual([]);
  });

  // Visto al unir origin/main el 16 dic: main le cambió el TÍTULO a C-CANDIDATOS-JUNTOS («REVERTIDO…»)
  // y la unión lo guardó como candado nuevo (C-CANDIDATOS-JUNTOS--2) dejando el viejo al lado.
  it('una rama vieja que le cambia el título a un candado lo corrige en su archivo, sin duplicarlo', () => {
    const { d, g } = repo();
    conDriver(g);
    writeFileSync(join(d, '.gitattributes'), 'CANDADOS.md merge=candados\n');
    writeFileSync(join(d, 'CANDADOS.md'), VIEJO);
    g('add', '.');
    g('commit', '-qm', 'base vieja');
    g('checkout', '-qb', 'vieja');
    writeFileSync(
      join(d, 'CANDADOS.md'),
      VIEJO.replace('## C-UNO · el primero (1 dic', '## C-UNO (REVERTIDO) · el primero (1 dic'),
    );
    g('commit', '-qam', 'vieja');
    g('checkout', '-q', 'main');
    mkdirSync(join(d, 'docs/candados'), { recursive: true });
    for (const s of nombrar(partir(VIEJO).secciones))
      writeFileSync(join(d, 'docs/candados', s.archivo), s.texto.replace(/\s+$/, '') + '\n');
    writeFileSync(join(d, 'CANDADOS.md'), generarIndice(leerCarpeta(d)));
    g('add', '.');
    g('commit', '-qm', 'migración');
    g('merge', '-q', '--no-commit', 'vieja');
    expect(g('diff', '--name-only', '--diff-filter=U')).toBe('');
    ordenar(d);
    expect(readFileSync(join(d, 'docs/candados/C-UNO.md'), 'utf8')).toContain('(REVERTIDO)');
    // C-UNO--2 es el otro C-UNO del ejemplo (repetido desde antes); no nace un tercero.
    expect(readFileSync(join(d, 'docs/candados/C-UNO--2.md'), 'utf8')).toContain('repetido');
    expect(existsSync(join(d, 'docs/candados/C-UNO--3.md'))).toBe(false);
    expect(comprobar(d)).toEqual([]);
    // Correr la resolución dos veces no duplica: el candado ya está en su archivo con el mismo texto.
    const indice = readFileSync(join(d, 'CANDADOS.md'), 'utf8');
    writeFileSync(join(d, 'CANDADOS.md'), `${indice}\n## C-NUEVO-UNA-VEZ · uno\n\n- x\n`);
    ordenar(d);
    writeFileSync(join(d, 'CANDADOS.md'), `${indice}\n## C-NUEVO-UNA-VEZ · uno\n\n- x\n`);
    ordenar(d);
    expect(existsSync(join(d, 'docs/candados/C-NUEVO-UNA-VEZ--2.md'))).toBe(false);
    // Entre dos ramas viejas, igual: una sola sección con el título nuevo.
    const t = fusionar(VIEJO, VIEJO, VIEJO.replace('## C-UNO · el', '## C-UNO (REVERTIDO) · el'));
    expect(partir(t).secciones.filter((s) => nombreBase(s.titulo) === 'C-UNO')).toHaveLength(2);
    expect(t).toContain('C-UNO (REVERTIDO)');
  });

  it('lo que una rama vieja QUITA del CANDADOS.md de siempre también se quita de su archivo', () => {
    const sinDos = VIEJO.replace(/## C-DOS y C-TRES[\s\S]*?(?=## Ensayo general)/, '');
    // Entre dos ramas viejas: se va.
    expect(fusionar(VIEJO, VIEJO, sinDos)).not.toContain('C-DOS y C-TRES');
    // Contra el índice: la marca hace que «ordenar» borre el archivo.
    const { d, g } = repo();
    conDriver(g);
    writeFileSync(join(d, '.gitattributes'), 'CANDADOS.md merge=candados\n');
    writeFileSync(join(d, 'CANDADOS.md'), VIEJO);
    g('add', '.');
    g('commit', '-qm', 'base vieja');
    g('checkout', '-qb', 'vieja');
    writeFileSync(join(d, 'CANDADOS.md'), sinDos);
    g('commit', '-qam', 'vieja quita C-DOS');
    g('checkout', '-q', 'main');
    mkdirSync(join(d, 'docs/candados'), { recursive: true });
    for (const s of nombrar(partir(VIEJO).secciones))
      writeFileSync(join(d, 'docs/candados', s.archivo), s.texto.replace(/\s+$/, '') + '\n');
    writeFileSync(join(d, 'CANDADOS.md'), generarIndice(leerCarpeta(d)));
    g('add', '.');
    g('commit', '-qm', 'migración');
    g('merge', '-q', '--no-commit', 'vieja');
    expect(g('diff', '--name-only', '--diff-filter=U')).toBe('');
    expect(comprobar(d)).not.toEqual([]);
    expect(ordenar(d).quitados).toEqual(['C-DOS.md']);
    expect(existsSync(join(d, 'docs/candados/C-DOS.md'))).toBe(false);
    expect(existsSync(join(d, 'docs/candados/C-UNO.md'))).toBe(true);
    expect(comprobar(d)).toEqual([]);
  });

  it('fusionar entre dos ramas viejas pone arriba los candados nuevos de las dos', () => {
    const a = VIEJO.replace('## C-UNO · el primero (1', '## C-A · a\n\n## C-UNO · el primero (1');
    const b = VIEJO.replace('## C-UNO · el primero (1', '## C-B · b\n\n## C-UNO · el primero (1');
    const t = fusionar(VIEJO, a, b);
    expect(
      partir(t)
        .secciones.map((s) => nombreBase(s.titulo))
        .slice(0, 3),
    ).toEqual(['C-B', 'C-A', 'C-UNO']);
  });
});

describe('la línea de órdenes', () => {
  it('«comprobar» sale en rojo si alguien edita el índice a mano', () => {
    const { d, g } = repo();
    mkdirSync(join(d, 'docs/candados'), { recursive: true });
    writeFileSync(join(d, 'docs/candados/C-UNO.md'), '## C-UNO · uno\n');
    ordenar(d);
    g('add', '.');
    g('commit', '-qm', 'base');
    writeFileSync(
      join(d, 'CANDADOS.md'),
      readFileSync(join(d, 'CANDADOS.md'), 'utf8') + 'a mano\n',
    );
    const r = () => execFileSync('node', [GUION, 'comprobar'], { cwd: d, stdio: 'pipe' });
    expect(r).toThrow();
    execFileSync('node', [GUION, 'indice'], { cwd: d, stdio: 'pipe' });
    expect(r).not.toThrow();
  });
});

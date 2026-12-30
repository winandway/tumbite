// Pruebas de las herramientas de la Mac (C-ESTADO-MAC, C-COPIAS-LIMPIEZA-EN-SECO, C-INSTALACION-PROPIA,
// C-MEDICION-DEVEX). Todas puras o sobre repositorios de prueba en una carpeta temporal: nunca miran ni
// tocan las copias reales.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { clasificar, informe, revisar } from './copias.mjs';
import { contarProcesos, leerSwap, semaforo } from './estado-mac.mjs';
import { leerEventos, pasosPublicar, percentil, registrar, tramos } from './eventos.mjs';
import { haceFalta, huellaLock, MARCA } from './instalar.mjs';

const tmp = mkdtempSync(join(tmpdir(), 'divoox-herramientas-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));
const g = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: 'pipe' }).trim();

describe('C-ESTADO-MAC: semáforo de memoria', () => {
  it('lee el intercambio de sysctl', () => {
    expect(leerSwap('total = 10240.00M  used = 8719.56M  free = 1520.44M  (encrypted)')).toEqual({
      totalMb: 10240,
      usadoMb: 8719.56,
    });
  });
  it('cuenta sesiones de Claude aunque la ruta tenga espacios, y aparte los MCP', () => {
    const ps = [
      '102400 /Users/x/Library/Application Support/Claude/claude-code/2.1/claude.app/Contents/MacOS/claude --output-format stream-json',
      '51200 claude --resume',
      '20480 node /opt/servidor-mcp/index.js',
      '10240 /usr/bin/ssh-agent',
      '2048 node /x/claude-helper.js',
    ].join('\n');
    expect(contarProcesos(ps)).toMatchObject({ sesiones: 2, mcp: 1 });
  });
  it('C-TOPE-SESIONES (16 dic): una sesión de la app son DOS procesos (lanzador y real) y cuenta como una', () => {
    const bin =
      '/Users/x/Library/Application Support/Claude/claude-code/2.1/claude.app/Contents/MacOS/claude';
    const ps = [
      `0 ${bin} --model=claude-opus-5-5 --session-id=aaa --thinking-display`,
      `214016 ${bin} --model=claude-opus-5-5 --session-id=aaa --thinking-display`,
      `0 ${bin} --model=claude-sonnet-5-5 --resume=bbb --allowedTools=x`,
      `209920 ${bin} --model=claude-sonnet-5-5 --resume=bbb --allowedTools=x`,
      '51200 claude --resume',
    ].join('\n');
    // Antes contaba 5: dieciséis «sesiones» en la Mac cuando eran ocho.
    expect(contarProcesos(ps)).toMatchObject({ sesiones: 3, sesionesMb: 464 });
  });
  it('C-TOPE-SESIONES (30 dic): el lanzador «disclaimer», sin identificador en el comando, no es otra sesión', () => {
    const bin =
      '/Users/x/Library/Application Support/Claude/claude-code-fixed/a/claude.app/Contents/MacOS/claude';
    const lanzador = '/Applications/Claude.app/Contents/Helpers/disclaimer --pgroup --';
    const ps = [
      `1024 ${lanzador} ${bin} --args-from-env`,
      `204800 ${bin} --args-from-env`,
      `1024 ${lanzador} ${bin} --args-from-env`,
      `102400 ${bin} --args-from-env`,
    ].join('\n');
    // Contaba 4: la Mac salía en amarillo con 12 «sesiones» cuando eran 6.
    expect(contarProcesos(ps)).toMatchObject({ sesiones: 2, sesionesMb: 302 });
  });
  it('rojo con presión crítica o poca memoria; amarillo con muchas sesiones; nunca dice que caben si es rojo', () => {
    expect(semaforo({ presion: 4, librePct: 50, swapUsadoPct: 10, sesiones: 1 }, 6)).toMatchObject({
      color: 'rojo',
      caben: 0,
    });
    expect(semaforo({ presion: 1, librePct: 5, swapUsadoPct: 10, sesiones: 1 }, 6).color).toBe(
      'rojo',
    );
    expect(semaforo({ presion: 1, librePct: 60, swapUsadoPct: 10, sesiones: 9 }, 6)).toMatchObject({
      color: 'amarillo',
      caben: 0,
    });
    expect(semaforo({ presion: 1, librePct: 60, swapUsadoPct: 10, sesiones: 2 }, 6)).toMatchObject({
      color: 'verde',
      caben: 4,
    });
  });
});

describe('C-COPIAS-LIMPIEZA-EN-SECO: solo se listan copias sin nada propio', () => {
  it('clasifica sin borrar', () => {
    const b = { existe: true, principal: false, actual: false, sucia: false };
    expect(clasificar({ ...b, principal: true }).limpiable).toBe(false);
    expect(clasificar({ ...b, actual: true }).limpiable).toBe(false);
    expect(clasificar({ ...b, sucia: true, enMain: true }).limpiable).toBe(false);
    expect(clasificar({ ...b, enMain: true }).limpiable).toBe(true);
    expect(clasificar({ ...b, empujadaIgual: true }).limpiable).toBe(true);
    expect(clasificar({ ...b }).limpiable).toBe(false);
    // Una copia con movimiento reciente puede ser de una sesión que sigue trabajando: se queda.
    expect(clasificar({ ...b, enMain: true, diasQuieta: 0 }).limpiable).toBe(false);
    expect(clasificar({ ...b, enMain: true, diasQuieta: 3 }).limpiable).toBe(true);
  });
  it('en un repositorio de prueba: lista la copia ya fusionada y deja la que tiene trabajo propio', () => {
    const remoto = join(tmp, 'remoto.git');
    const p = join(tmp, 'principal');
    g(tmp, 'init', '-q', '--bare', '-b', 'main', remoto);
    g(tmp, 'clone', '-q', remoto, p);
    g(p, 'config', 'user.email', 'p@ejemplo.com');
    g(p, 'config', 'user.name', 'Prueba');
    writeFileSync(join(p, 'a.txt'), 'a\n');
    g(p, 'add', '.');
    g(p, 'commit', '-qm', 'a');
    g(p, 'push', '-q', 'origin', 'main');
    g(p, 'worktree', 'add', '-q', '-b', 'fusionada', join(tmp, 'fusionada'), 'main');
    g(p, 'worktree', 'add', '-q', '-b', 'propia', join(tmp, 'propia'), 'main');
    writeFileSync(join(tmp, 'propia', 'b.txt'), 'b\n');
    g(join(tmp, 'propia'), 'add', '.');
    g(join(tmp, 'propia'), 'commit', '-qm', 'b');
    g(p, 'worktree', 'add', '-q', '-b', 'sucia', join(tmp, 'sucia'), 'main');
    writeFileSync(join(tmp, 'sucia', 'nuevo.txt'), 'sin commit\n');
    g(p, 'fetch', '-q', 'origin');
    const lista = revisar(p, { minDias: 0 });
    const por = Object.fromEntries(lista.map((c) => [c.rama, c.limpiable]));
    expect(por).toMatchObject({ main: false, fusionada: true, propia: false, sucia: false });
    expect(informe(lista)).toContain('No se borró nada');
  });
});

describe('C-INSTALACION-PROPIA: cada copia activa con sus paquetes', () => {
  it('pide instalar sin paquetes propios o con el package-lock cambiado', () => {
    const r = join(tmp, 'copia');
    mkdirSync(join(r, 'node_modules'), { recursive: true });
    writeFileSync(join(r, 'package-lock.json'), '{"v":1}');
    expect(haceFalta(r)).toBe('sin paquetes propios');
    writeFileSync(join(r, 'node_modules', '.package-lock.json'), '{}');
    expect(haceFalta(r)).toBe(null);
    writeFileSync(join(r, MARCA), huellaLock('{"v":1}'));
    expect(haceFalta(r)).toBe(null);
    writeFileSync(join(r, 'package-lock.json'), '{"v":2}');
    expect(haceFalta(r)).toBe('cambió el package-lock');
  });
});

describe('C-MEDICION-DEVEX: eventos en la Mac, nunca en la base', () => {
  it('registra en la carpeta común de git y calcula percentiles', () => {
    const p = join(tmp, 'eventos');
    g(tmp, 'init', '-q', p);
    registrar('commit_gancho', { ms: 1200 }, p);
    registrar('commit_gancho', { ms: 800 }, p);
    expect(leerEventos(p).map((e) => e.ms)).toEqual([1200, 800]);
    expect(percentil([5, 1, 3, 2, 4], 50)).toBe(3);
    expect(percentil([], 90)).toBe(null);
  });
  it('arma los tramos de punta a punta y no cuenta el verify de la propia main', () => {
    const t = (min) => new Date(Date.UTC(2026, 11, 16, 10, min)).toISOString();
    const eventos = [
      { tipo: 'commit', sha: 'a', t: t(0) },
      { tipo: 'push_fin', ok: true, ms: 90000, shas: ['a'], t: t(2) },
    ];
    const corridas = [
      { flujo: 'verify', rama: 'fase-x', sha: 'a', conclusion: 'success', fin: t(20) },
      { flujo: 'verify', rama: 'main', sha: 'a', conclusion: 'success', fin: t(40) },
      // «b» entró directo a main: su verify corre después de entrar y no es un tramo de la rama.
      { flujo: 'verify', rama: 'main', sha: 'b', conclusion: 'success', fin: t(45) },
      { flujo: 'publicar', sha: 'a', conclusion: 'success', fin: t(55), version: t(58) },
    ];
    const r = tramos(eventos, corridas, [
      { sha: 'a', t: t(30) },
      { sha: 'b', t: t(42) },
    ]);
    expect(r.verify_verde_a_main.n).toBe(1);
    expect(r.empuje_a_verify_verde.p50).toBe(18 * 60000);
    expect(r.verify_verde_a_main.p50).toBe(10 * 60000);
    expect(r.main_a_publicado.p50).toBe(25 * 60000);
    expect(r.publicado_a_version.p50).toBe(3 * 60000);
    expect(r.commit_a_version.p50).toBe(58 * 60000);
  });
  it('lee los pasos de publicar', () => {
    const jobs = {
      jobs: [
        {
          steps: [
            {
              name: 'Publicar en producción (rama yapanel-build)',
              conclusion: 'success',
              completedAt: 'P',
            },
            {
              name: 'Semáforo de producción (solo lectura)',
              conclusion: 'success',
              completedAt: 'V',
            },
          ],
        },
      ],
    };
    expect(pasosPublicar(jobs)).toEqual({ fin: 'P', version: 'V' });
  });
});

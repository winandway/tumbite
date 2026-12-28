import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  A_MANO,
  ETIQUETA,
  CONFLICTO,
  ROJO,
  SOLO,
  despues,
  destinoPermitido,
  motivoRechazo,
  candidatasViejas,
  elegir,
  tocaFlujos,
} from './cola.mjs';
import { veredicto } from './listo.mjs';
import { esRamaCompleta } from './ramaCompleta.mjs';
import { veredictoTren } from './tren.mjs';
import { corridaDe } from './nube.mjs';
import { empujes, pasos, plan } from './prepush-ligero.mjs';
import { esDocumento, soloDocumentos, yaVerificado } from './previo.mjs';
import { leerRegla, reglaPara, revisarRegla } from './proteger-main.mjs';

/**
 * Plan de infraestructura CI/CD (12 dic 2026, orden de Richard por Gerencia) — todos los países ·
 * herramientas. Las sesiones dejan de hacer fila en la Mac y de depender de una sola sesión que
 * integra a mano, sin bajar ninguna exigencia: cambia DÓNDE corre cada cosa, no QUÉ se exige.
 */
// eslint-disable-next-line security/detect-non-literal-fs-filename -- archivos fijos del repositorio
const leer = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
const verify = leer('.github/workflows/verify.yml');
const CEROS = '0'.repeat(40);

/**
 * C-GANCHO-CAE-COMPLETO (12 dic 2026, orden de Gerencia): los ganchos de TODAS las carpetas de trabajo
 * salen de la carpeta principal, pero el guion ligero se busca en la carpeta de quien empuja. Una rama
 * cortada antes de C-PREPUSH-LIGERO no lo trae: sin esto su empuje moría con «no se encuentra el
 * módulo». Corre el gancho de verdad en una carpeta de mentira, con `node` y `npm` de mentira que solo
 * anotan qué se les pidió.
 */
/* eslint-disable security/detect-non-literal-fs-filename -- carpeta temporal propia de la prueba */
function correrGancho({ conLigero }) {
  const dir = mkdtempSync(join(tmpdir(), 'gancho-'));
  const bin = join(dir, 'bin');
  mkdirSync(join(dir, 'scripts', 'verify'), { recursive: true });
  mkdirSync(bin);
  if (conLigero) writeFileSync(join(dir, 'scripts', 'verify', 'prepush-ligero.mjs'), '');
  const anota = (n) => `#!/bin/sh\necho "${n} $*" >> "${join(dir, 'llamadas')}"\n`;
  for (const n of ['node', 'npm']) {
    writeFileSync(join(bin, n), anota(n));
    chmodSync(join(bin, n), 0o755);
  }
  const r = spawnSync(
    'sh',
    ['-e', fileURLToPath(new URL('../../.husky/pre-push', import.meta.url))],
    {
      cwd: dir,
      env: { ...process.env, PATH: `${bin}:/usr/bin:/bin`, HOME: dir },
      encoding: 'utf8',
    },
  );
  const llamadas = existsSync(join(dir, 'llamadas'))
    ? readFileSync(join(dir, 'llamadas'), 'utf8')
    : '';
  rmSync(dir, { recursive: true, force: true });
  return { codigo: r.status, llamadas };
}
/* eslint-enable security/detect-non-literal-fs-filename */

describe('C-PREPUSH-LIGERO: el pre-push solo corre lo rápido; lo completo va en la nube', () => {
  it('el gancho llama al guion ligero en su propio carril y ya no a la verificación completa', () => {
    const { codigo, llamadas } = correrGancho({ conLigero: true });
    expect(codigo).toBe(0);
    expect(llamadas).toContain(
      'node scripts/verify/en-fila.mjs node scripts/verify/prepush-ligero.mjs',
    );
    expect(llamadas).not.toContain('npm run verify');
    expect(leer('.husky/pre-push')).toContain(
      'DIVOOX_COMPUERTA_CANDADO="$HOME/.cache/divoox-prepush-ligero.lock" node scripts/verify/en-fila.mjs node scripts/verify/prepush-ligero.mjs',
    );
  });

  it('C-GANCHO-CAE-COMPLETO: una rama sin el guion ligero corre la verificación completa de siempre', () => {
    const { codigo, llamadas } = correrGancho({ conLigero: false });
    expect(codigo).toBe(0);
    expect(llamadas.trim()).toBe('npm run verify');
  });

  it('nada se pierde: lo completo sigue igual y la nube lo corre con el empuje de cada rama', () => {
    const pkg = JSON.parse(leer('package.json'));
    expect(pkg.scripts['verify:completo']).toBe(
      'npm run typecheck && npm run lint && npm run test && npm run build && npm run audit',
    );
    expect(verify).toMatch(/push:\n\s+branches: \[main, 'fase-\*', 'claude\/\*\*'\]/);
    expect(verify).toContain('uses: ./.github/workflows/compuerta.yml');
    expect(verify).toContain('run: npm run visual');
    expect(verify).toContain('npm run recorrido --');
  });

  it('lee lo que git le pasa y no revisa una rama que solo se borra', () => {
    const e = empujes(
      [
        `refs/heads/a aaa1 refs/heads/a bbb2`,
        `refs/heads/nueva ccc3 refs/heads/nueva ${CEROS}`,
        `(delete) ${CEROS} refs/heads/vieja ddd4`,
        '',
      ].join('\n'),
    );
    expect(e).toEqual([
      { refLocal: 'refs/heads/a', shaLocal: 'aaa1', refRemoto: 'refs/heads/a', shaRemoto: 'bbb2' },
      {
        refLocal: 'refs/heads/nueva',
        shaLocal: 'ccc3',
        refRemoto: 'refs/heads/nueva',
        shaRemoto: null,
      },
    ]);
  });

  it('formato y reglas sobre lo tocado, tipos si cambia código, y secretos SIEMPRE', () => {
    const p = plan(
      ['apps/servidor/src/a.ts', 'CANDADOS.md', 'e2e/x.png', 'scripts/b.mjs', 'borrado.ts'],
      (a) => a !== 'borrado.ts',
    );
    expect(p.formato).toEqual(['apps/servidor/src/a.ts', 'CANDADOS.md', 'scripts/b.mjs']);
    expect(p.reglas).toEqual(['apps/servidor/src/a.ts', 'scripts/b.mjs']);
    expect(p.tipos).toBe(true);
    const lista = pasos(p, ['base..punta']);
    expect(lista.map((x) => x.nombre)).toEqual(['formato', 'reglas', 'tipos', 'secretos']);
    expect(lista[1].args).toContain('--max-warnings=0');
    expect(lista[2]).toMatchObject({ cmd: 'npm', args: ['run', 'typecheck'] });
    expect(lista[3]).toMatchObject({ cmd: 'gitleaks' });
    expect(lista[3].args).toContain('--log-opts=base..punta');
    // Ninguno es la verificación completa ni las pruebas.
    for (const x of lista)
      expect([x.cmd, ...x.args].join(' ')).not.toMatch(/verify|vitest|run test/);
  });

  it('un empuje solo de documentos no revisa tipos, pero sí secretos; uno que toca dependencias sí', () => {
    const soloDoc = plan(['docs/nota.md']);
    expect(soloDoc.tipos).toBe(false);
    expect(pasos(soloDoc, ['a..b']).map((x) => x.nombre)).toEqual(['formato', 'secretos']);
    expect(pasos(plan([]), ['a..b']).map((x) => x.nombre)).toEqual(['secretos']);
    expect(plan(['package-lock.json']).tipos).toBe(true);
    expect(plan(['apps/panel/tsconfig.json']).tipos).toBe(true);
  });
});

describe('C-PAQUETE-EN-VERIFY: un paquete que no se puede publicar sale en rojo antes de main', () => {
  it('la compuerta arma y revisa los dos paquetes con el mismo guion y las mismas variables que «publicar»', () => {
    const compuerta = leer('.github/workflows/compuerta.yml');
    const paquetes = compuerta.slice(
      compuerta.indexOf('\n  compilar:'),
      compuerta.indexOf('\n  secretos:'),
    );
    expect(paquetes).toContain('run: npm run build');
    expect(paquetes).toContain('run: bash scripts/empaquetar.sh pruebas');
    expect(paquetes).toContain('run: bash scripts/empaquetar.sh produccion');
    // Lo que entra en lo compilado es lo mismo que al publicar (si no, el peso no sería el mismo).
    const publicar = leer('.github/workflows/publicar.yml');
    for (const variable of publicar.match(
      /^ {6}(VITE|EXPO_PUBLIC)_[A-Z_]+: \$\{\{ vars\.[A-Z_]+ \}\}$/gm,
    ))
      expect(paquetes, variable).toContain(variable.trim());
    // Aquí no se publica nada.
    expect(compuerta).not.toMatch(/actions-gh-pages|publish_branch/);
    // Y el tope sigue donde estaba.
    expect(leer('scripts/verificar-paquete.mjs')).toContain('process.env.PAQUETE_TOPE_MB ?? 112');
  });
});

describe('C-VERIFY-CADA-SUBIDA: una subida no cancela ni deja esperando la verificación de otra', () => {
  it('en main y en la cola cada versión tiene su propio grupo (lleva el commit) y nunca se cancela', () => {
    expect(verify).toContain(
      "group: verify-${{ (github.ref == 'refs/heads/main' || startsWith(github.ref, 'refs/heads/cola/')) && github.sha || github.ref }}",
    );
    expect(verify).toContain(
      "cancel-in-progress: ${{ github.ref != 'refs/heads/main' && !startsWith(github.ref, 'refs/heads/cola/') }}",
    );
    // El grupo viejo, compartido por todas las subidas a main, no vuelve.
    expect(verify).not.toMatch(/group: verify-\$\{\{ github\.ref \}\}/);
    expect(verify).not.toMatch(/cancel-in-progress: true/);
  });
});

describe('C-VERIFY-UNA-SOLA-VEZ y C-VERIFY-SELECTIVO: el trabajo «previo»', () => {
  const base = { sha: 'abc', corrida: '10', repositorio: 'winandway/tumbite' };
  const buena = {
    id: 9,
    head_sha: 'abc',
    status: 'completed',
    conclusion: 'success',
    event: 'push',
    head_branch: 'fase-tren-16dic',
    head_repository: { full_name: 'winandway/tumbite' },
  };

  it('un commit con su verify completo en verde no se vuelve a verificar', () => {
    expect(yaVerificado([buena], base)).toBe(true);
    expect(yaVerificado([{ ...buena, event: 'workflow_dispatch' }], base)).toBe(true);
  });

  it('no vale la propia corrida, ni otro commit, ni una en rojo o sin terminar, ni la de una copia', () => {
    expect(yaVerificado([{ ...buena, id: 10 }], base)).toBe(false);
    expect(yaVerificado([{ ...buena, head_sha: 'otro' }], base)).toBe(false);
    expect(yaVerificado([{ ...buena, conclusion: 'failure' }], base)).toBe(false);
    expect(yaVerificado([{ ...buena, conclusion: 'cancelled' }], base)).toBe(false);
    expect(yaVerificado([{ ...buena, status: 'in_progress', conclusion: null }], base)).toBe(false);
    expect(yaVerificado([{ ...buena, head_repository: { full_name: 'otro/tumbite' } }], base)).toBe(
      false,
    );
    expect(yaVerificado([{ ...buena, event: 'pull_request' }], base)).toBe(false);
    expect(yaVerificado([], base)).toBe(false);
    expect(yaVerificado(null, base)).toBe(false);
  });

  it('solo documentos internos saltan el recorrido y el candado visual; cualquier otra cosa corre todo', () => {
    expect(esDocumento('docs/PLAN.md')).toBe(true);
    expect(esDocumento('CANDADOS.md')).toBe(true);
    for (const a of [
      'apps/panel/src/sitio/docs/guias.ts',
      'apps/panel/public/docs/foto.webp',
      'apps/cliente/AGENTS.md',
      'docs/capturas/recorrido/a.png',
      '.github/workflows/verify.yml',
      'scripts/verify/previo.mjs',
      'package.json',
      'e2e/visual/referencias/a.png',
    ])
      expect(esDocumento(a), a).toBe(false);
    expect(soloDocumentos(['docs/a.md', 'FILA.md'], { esMain: false })).toBe(true);
    expect(soloDocumentos(['docs/a.md', 'apps/servidor/src/a.ts'], { esMain: false })).toBe(false);
    // En main nunca; sin saber qué cambió, nunca; con una lista enorme (pudo venir cortada), nunca.
    expect(soloDocumentos(['docs/a.md'], { esMain: true })).toBe(false);
    expect(soloDocumentos(null, { esMain: false })).toBe(false);
    expect(soloDocumentos([], { esMain: false })).toBe(false);
    expect(soloDocumentos(Array(250).fill('docs/a.md'), { esMain: false })).toBe(false);
  });

  it('el flujo: «previo» va primero y la compuerta nunca se salta por «ligero»', () => {
    expect(verify).toMatch(/previo:\n\s+runs-on: ubuntu-latest\n\s+outputs:/);
    expect(verify).toMatch(
      /compuerta:\n\s+needs: previo\n\s+if: \$\{\{ needs\.previo\.outputs\.ya != 'true' \}\}\n\s+uses: \.\/\.github\/workflows\/compuerta\.yml/,
    );
    const previo = leer('scripts/verify/previo.mjs');
    // Si GitHub no responde, corre todo.
    expect(previo).toMatch(/catch \(e\) \{[\s\S]{0,200}return \{ ya: false, ligero: false \};/);
  });
});

describe('C-VERIFY-HISTORIA-LIGERA y vista previa selectiva', () => {
  it('el candado visual baja la historia completa, pero sin el contenido de los archivos viejos', () => {
    const visual = verify.slice(
      verify.indexOf('\n  candado-visual:'),
      verify.indexOf('\n  recorrido:'),
    );
    expect(visual).toContain("with: { fetch-depth: 0, filter: 'blob:none' }");
    // En una rama, la regla del motivo mira lo que la rama trae frente a main.
    expect(visual).toContain(
      "github.ref == 'refs/heads/main' && github.event.before || 'origin/main'",
    );
  });

  it('la vista previa no se abre para un cambio solo de documentos, y ante la duda sí', () => {
    const vista = leer('.github/workflows/vista-previa-rama.yml');
    expect(vista).toMatch(
      /pruebas:\n\s+needs: previo\n\s+if: \$\{\{ vars\.VISTA_PREVIA_POR_RAMA == 'si' && needs\.previo\.outputs\.ligero != 'true' \}\}/,
    );
    expect(vista).toContain("SOLO_LIGERO: '1'");
  });
});

describe('C-SECRETOS-EN-LO-QUE-SUBE: el verify pedido por la cola revisa secretos sin recorrer la historia', () => {
  const compuerta = leer('.github/workflows/compuerta.yml');
  const secretos = compuerta.slice(
    compuerta.indexOf('\n  secretos:'),
    compuerta.indexOf('\n  pruebas:'),
  );

  it('revisa solo lo que trae la versión, nunca la historia entera', () => {
    expect(secretos).toContain('RANGO="$(bash scripts/verify/rango-secretos.sh)"');
    expect(secretos).toContain('--log-opts="${RANGO}"');
    expect(secretos).not.toMatch(/gitleaks git[^\n]*--log-opts="--all/);
  });

  it('el gitleaks que se baja va fijado por versión y por suma, y el paso no se puede saltar', () => {
    expect(secretos).toMatch(/GITLEAKS_SHA256: [0-9a-f]{64}/);
    expect(secretos).toContain('sha256sum -c -');
    expect(secretos).not.toContain('continue-on-error');
    expect(secretos).not.toContain('|| true');
  });
});

describe('C-SECRETOS-SIN-LICENCIA: los secretos nunca dependen de una licencia ni del cupo de la API', () => {
  const compuerta = leer('.github/workflows/compuerta.yml');
  const secretos = compuerta.slice(
    compuerta.indexOf('\n  secretos:'),
    compuerta.indexOf('\n  pruebas:'),
  );
  const rango = (env, repo) =>
    execFileSync('bash', [fileURLToPath(new URL('./rango-secretos.sh', import.meta.url))], {
      cwd: repo,
      env: { ...process.env, ...env },
      encoding: 'utf8',
    }).trim();

  it('ni gitleaks-action ni licencia: el binario libre en todo evento, con un solo paso', () => {
    expect(secretos).not.toMatch(/uses: gitleaks\//);
    expect(secretos).not.toContain('GITLEAKS_LICENSE');
    expect(secretos).not.toMatch(/if: \$\{\{ github\.event_name/);
    expect(secretos.match(/\/tmp\/gitleaks git /g)).toHaveLength(1);
    expect(compuerta).not.toMatch(/gitleaks\/gitleaks-action@/);
  });

  it('una rama revisa lo que trae frente a main; main, lo que trae el empuje', () => {
    const repo = mkdtempSync(join(tmpdir(), 'rango-secretos-'));
    const git = (...a) => execFileSync('git', a, { cwd: repo, encoding: 'utf8' }).trim();
    git('init', '-q');
    git('-c', 'user.email=a@b', '-c', 'user.name=a', 'commit', '-q', '--allow-empty', '-m', 'uno');
    const uno = git('rev-parse', 'HEAD');
    git('-c', 'user.email=a@b', '-c', 'user.name=a', 'commit', '-q', '--allow-empty', '-m', 'dos');
    const dos = git('rev-parse', 'HEAD');
    expect(rango({ RAMA: 'fase-algo', VERSION: dos, ANTES: uno }, repo)).toBe(
      `origin/main..${dos}`,
    );
    expect(rango({ RAMA: 'main', VERSION: dos, ANTES: uno }, repo)).toBe(`${uno}..${dos}`);
    // Rama nueva o empuje forzado: el «antes» no existe aquí; se revisa el último commit.
    const ceros = '0'.repeat(40);
    expect(rango({ RAMA: 'main', VERSION: dos, ANTES: ceros }, repo)).toBe(`${dos}~1..${dos}`);
    expect(rango({ RAMA: 'main', VERSION: dos, ANTES: 'f'.repeat(40) }, repo)).toBe(
      `${dos}~1..${dos}`,
    );
  });
});

describe('C-MAIN-SOLO-VERDE: «verify-listo» y la protección de main', () => {
  const todo = {
    previo: 'success',
    ya: 'false',
    ligero: 'false',
    compuerta: 'success',
    visual: 'success',
    recorrido: 'success',
    congelados: 'success',
  };

  it('verde solo si todo lo que tenía que correr pasó', () => {
    expect(veredicto(todo)).toEqual([]);
    expect(veredicto({ ...todo, compuerta: 'failure' })).toEqual(['compuerta: failure']);
    expect(veredicto({ ...todo, recorrido: 'cancelled' })).toEqual(['recorrido: cancelled']);
    expect(veredicto({ ...todo, previo: 'failure' })).toHaveLength(1);
  });

  it('un trabajo saltado sin motivo NUNCA pasa por bueno', () => {
    expect(veredicto({ ...todo, visual: 'skipped' })).toEqual(['candado visual: skipped']);
    expect(veredicto({ ...todo, recorrido: 'skipped' })).toEqual(['recorrido: skipped']);
    expect(veredicto({ ...todo, compuerta: 'skipped' })).toEqual(['compuerta: skipped']);
    // Ni siquiera con «ligero» se salta la compuerta.
    expect(
      veredicto({
        ...todo,
        ligero: 'true',
        compuerta: 'skipped',
        visual: 'skipped',
        recorrido: 'skipped',
      }),
    ).toEqual(['compuerta: skipped']);
    expect(veredicto({ ...todo, compuerta: '' })).toEqual(['compuerta: sin resultado']);
  });

  it('con motivo sí: solo documentos (sin pantallas) o un commit que ya estaba verificado', () => {
    expect(veredicto({ ...todo, ligero: 'true', visual: 'skipped', recorrido: 'skipped' })).toEqual(
      [],
    );
    expect(
      veredicto({
        ...todo,
        ya: 'true',
        compuerta: 'skipped',
        visual: 'skipped',
        recorrido: 'skipped',
      }),
    ).toEqual([]);
    expect(
      veredicto({
        ...todo,
        ya: 'true',
        compuerta: 'failure',
        visual: 'skipped',
        recorrido: 'skipped',
      }),
    ).toEqual(['compuerta: failure']);
  });

  // C-MODULOS-CONGELADOS (15 dic 2026): el candado de los módulos congelados corre aunque el cambio
  // sea solo de documentos (descongelar es tocar un documento) y nunca se salta sin motivo.
  it('el candado de módulos congelados tiene que pasar, también en un cambio de solo documentos', () => {
    expect(veredicto({ ...todo, congelados: 'failure' })).toEqual(['módulos congelados: failure']);
    expect(veredicto({ ...todo, congelados: 'skipped' })).toEqual(['módulos congelados: skipped']);
    expect(
      veredicto({
        ...todo,
        ligero: 'true',
        visual: 'skipped',
        recorrido: 'skipped',
        congelados: 'skipped',
      }),
    ).toEqual(['módulos congelados: skipped']);
    expect(
      veredicto({
        ...todo,
        ya: 'true',
        compuerta: 'skipped',
        visual: 'skipped',
        recorrido: 'skipped',
        congelados: 'skipped',
      }),
    ).toEqual([]);
    expect(verify).toMatch(
      /modulos-congelados:\n\s+needs: previo\n\s+if: \$\{\{ needs\.previo\.outputs\.ya != 'true' \}\}/,
    );
    expect(verify).toContain('node scripts/verify/modulosCongelados.mjs');
  });

  it('el flujo termina en «verify-listo», que espera a todos y corre siempre', () => {
    expect(verify).toMatch(
      /verify-listo:\n\s+needs: \[previo, compuerta, candado-visual, recorrido, modulos-congelados\]\n\s+if: \$\{\{ always\(\) \}\}/,
    );
    expect(verify).toContain('run: node scripts/verify/listo.mjs');
  });

  it('la regla escrita exige «verify-listo», no deja borrar ni reescribir main y nadie se la salta', () => {
    const regla = leerRegla();
    expect(revisarRegla(regla)).toEqual([]);
    expect(regla.conditions.ref_name.include).toEqual(['refs/heads/main']);
    expect(
      revisarRegla({ ...regla, bypass_actors: [{ actor_id: 5, actor_type: 'RepositoryRole' }] }),
    ).toEqual(['hay quien se la puede saltar']);
    expect(revisarRegla({ ...regla, enforcement: 'disabled' })).toEqual([
      'la regla no está activa',
    ]);
    expect(
      revisarRegla({
        ...regla,
        rules: regla.rules.filter((r) => r.type !== 'required_status_checks'),
      }),
    ).toEqual(['falta la regla required_status_checks', 'no exige «verify-listo»']);
    const ensayo = reglaPara(regla, 'cola-ensayo/main', 'ensayo');
    expect(ensayo.conditions.ref_name.include).toEqual(['refs/heads/cola-ensayo/main']);
    expect(revisarRegla(ensayo)).toEqual([]);
  });

  it('encenderla pide la confirmación de trenes', () => {
    const guion = leer('scripts/verify/proteger-main.mjs');
    expect(guion).toContain("a !== '--lo-confirmo-trenes'");
  });
});

describe('C-COLA-DE-INTEGRACION: las ramas entran solas a main, y solo en verde', () => {
  const pr = (numero, extra = {}) => ({
    numero,
    rama: `fase-${numero}`,
    sha: `sha${numero}`,
    etiquetas: [ETIQUETA],
    deOtroRepositorio: false,
    ...extra,
  });
  const siempre = () => true;

  it('entran por orden de llegada las que pidieron turno y ya están en verde', () => {
    const { modo, tren } = elegir(
      [pr(7), pr(3), pr(5, { etiquetas: [] }), pr(4)],
      (sha) => sha !== 'sha4',
    );
    expect(modo).toBe('tren');
    expect(tren.map((p) => p.numero)).toEqual([3, 7]);
  });

  it('no entra una de otro repositorio, ni una que salió en rojo o choca', () => {
    const { tren } = elegir(
      [
        pr(1, { deOtroRepositorio: true }),
        pr(2, { etiquetas: [ETIQUETA, ROJO] }),
        pr(3, { etiquetas: [ETIQUETA, CONFLICTO] }),
        pr(4),
      ],
      siempre,
    );
    expect(tren.map((p) => p.numero)).toEqual([4]);
  });

  it('después de un tren en rojo pasan de una en una, la más antigua primero', () => {
    const { modo, tren } = elegir(
      [pr(9), pr(6, { etiquetas: [ETIQUETA, SOLO] }), pr(2, { etiquetas: [ETIQUETA, SOLO] })],
      siempre,
    );
    expect(modo).toBe('solo');
    expect(tren.map((p) => p.numero)).toEqual([2]);
  });

  it('un tren no pasa de su tamaño máximo', () => {
    const muchos = Array.from({ length: 20 }, (_, i) => pr(i + 1));
    expect(elegir(muchos, siempre).tren).toHaveLength(8);
  });

  it('verde: salen de la cola como integradas; rojo con varias: cada una vuelve sola; rojo sola: sale', () => {
    const tren = [pr(1), pr(2)];
    const d = { destino: 'main', sha: 'abcdef1234567', enlace: 'https://x' };
    expect(despues({ ...d, verde: true, tren }).map((a) => a.quitar)).toEqual([
      [ETIQUETA, SOLO],
      [ETIQUETA, SOLO],
    ]);
    const rojoVarias = despues({ ...d, verde: false, tren });
    expect(rojoVarias.map((a) => a.poner)).toEqual([[SOLO], [SOLO]]);
    expect(rojoVarias.every((a) => a.quitar.length === 0)).toBe(true);
    const rojoSola = despues({ ...d, verde: false, tren: [pr(1)] });
    expect(rojoSola[0].poner).toEqual([ROJO]);
    expect(rojoSola[0].quitar).toContain(ETIQUETA);
  });

  it('ensayo 16 dic: si la rama recibió un empuje nuevo mientras estaba en la cola, entra la versión verificada y la nueva sigue en la cola', () => {
    const d = { destino: 'main', sha: 'abcdef1234567', enlace: 'https://x' };
    const [movida, quieta] = despues({
      ...d,
      verde: true,
      tren: [pr(1, { shaActual: 'otro1' }), pr(2, { shaActual: 'sha2' })],
    });
    expect(movida.quitar).not.toContain(ETIQUETA);
    expect(movida.quitar).toContain(SOLO);
    expect(movida.aviso).toContain('otro1');
    expect(quieta.quitar).toEqual([ETIQUETA, SOLO]);
  });

  it('ensayo 16 dic: una vuelta cortada a mitad deja su candidata; la siguiente vuelta la borra (solo las de su destino)', () => {
    const refs = [
      'refs/heads/cola/cola-ensayo-d16b-111',
      'refs/heads/cola/cola-ensayo-d16b-222',
      'refs/heads/cola/main-333',
      'refs/heads/fase-algo',
    ];
    expect(candidatasViejas(refs, 'cola-ensayo/d16b')).toEqual([
      'cola/cola-ensayo-d16b-111',
      'cola/cola-ensayo-d16b-222',
    ]);
    expect(candidatasViejas(refs, 'main')).toEqual(['cola/main-333']);
    expect(candidatasViejas([], 'main')).toEqual([]);
  });

  it('ensayo 16 dic: un empuje rechazado por la regla de la rama no se confunde con «el destino se movió»', () => {
    expect(
      motivoRechazo(
        'remote: error: GH013: Repository rule violations found for refs/heads/main.\n ! [remote rejected] x -> main (push declined due to repository rule violations)',
      ),
    ).toBe('regla');
    expect(
      motivoRechazo(
        ' ! [rejected]        x -> main (fetch first)\nerror: failed to push some refs',
      ),
    ).toBe('movido');
    expect(motivoRechazo(' ! [rejected] x -> main (non-fast-forward)')).toBe('movido');
    expect(motivoRechazo('fatal: unable to access')).toBe('otro');
  });

  it('a main solo empuja con el permiso de Gerencia; lo demás, solo ramas de ensayo', () => {
    expect(destinoPermitido('main', undefined)).toBe(false);
    expect(destinoPermitido('main', '')).toBe(false);
    expect(destinoPermitido('main', 'si')).toBe(true);
    expect(destinoPermitido('cola-ensayo/main', undefined)).toBe(true);
    expect(destinoPermitido('yapanel-build', 'si')).toBe(false);
    expect(destinoPermitido('fase-algo', 'si')).toBe(false);
  });

  it('una rama que cambia los flujos de GitHub no entra al tren: sale «a mano» y no vuelve sola', () => {
    expect(tocaFlujos(['.github/workflows/verify.yml', 'docs/a.md'])).toBe(true);
    expect(tocaFlujos(['scripts/verify/cola.mjs', '.github/reglas/main-solo-verde.json'])).toBe(
      false,
    );
    expect(tocaFlujos([])).toBe(false);
    const prs = [
      { numero: 1, rama: 'a', sha: 'a1', etiquetas: [ETIQUETA, A_MANO] },
      { numero: 2, rama: 'b', sha: 'b1', etiquetas: [ETIQUETA] },
    ];
    expect(elegir(prs, () => true).tren.map((p) => p.numero)).toEqual([2]);
    const guion = leer('scripts/verify/cola.mjs');
    expect(guion).toMatch(/if \(tocaFlujos\(cambia\)\) \{\s*aMano\.push\(p\);\s*continue;/);
  });

  it('la cola nunca fuerza un empuje, verifica la candidata con el verify de siempre y no se salta nada', () => {
    const guion = leer('scripts/verify/cola.mjs');
    // Ningún empuje de git lleva «--force», «-f» ni «+rama»: main avanza solo en avance rápido.
    const empujesGit = guion
      .split("'push'")
      .slice(1)
      .map((t) => t.slice(0, 160));
    expect(empujesGit.length).toBeGreaterThan(1);
    for (const t of empujesGit) expect(t).not.toMatch(/force|'-f'|`\+|'\+/);
    expect(guion).toContain("'workflow', 'run', 'verify.yml', '--ref', rama");
    expect(guion).not.toMatch(/no-verify|HUSKY=0/);
    const flujo = leer('.github/workflows/cola.yml');
    expect(flujo).toContain('COLA_A_MAIN: ${{ vars.COLA_A_MAIN }}');
    expect(flujo).toMatch(/cancel-in-progress: false/);
    expect(flujo).toContain('run: node scripts/verify/cola.mjs tren');
  });

  it('la corrida que manda para un commit es la más nueva', () => {
    const c = (createdAt, extra = {}) => ({
      name: 'verify',
      headSha: 'abc123',
      createdAt,
      ...extra,
    });
    expect(
      corridaDe([c('2026-12-12T01:00:00Z'), c('2026-12-12T03:00:00Z')], 'abc123').createdAt,
    ).toBe('2026-12-12T03:00:00Z');
    expect(corridaDe([c('x', { name: 'publicar' })], 'abc123')).toBeNull();
  });
});

// C-COMMIT-SIN-PRUEBAS-LOCALES (15 dic 2026, orden de Richard): el commit solo revisa formato y secretos
// de lo que se guarda. Las pruebas corren completas en la nube con cada empuje (C-MAIN-SOLO-VERDE).
// Reemplaza a C-COMMIT-CARRIL-LIGERO: un arreglo de emergencia esperó más de 75 min en la fila local.
describe('C-COMMIT-SIN-PRUEBAS-LOCALES: el commit solo revisa formato y secretos', () => {
  const gancho = leer('.husky/pre-commit');
  const orden = gancho.split('\n').filter((l) => l.trim() && !l.trim().startsWith('#'));

  it('corre lint-staged y gitleaks sobre lo preparado, y nada más', () => {
    expect(orden).toEqual([
      'npx lint-staged',
      'gitleaks git --pre-commit --staged --no-banner --redact',
    ]);
  });

  it('no corre pruebas ni espera en la fila de la máquina, y no se salta', () => {
    expect(orden.join('\n')).not.toMatch(/vitest|en-fila|compuerta-commit/);
    expect(gancho).not.toMatch(/--no-verify|HUSKY=0/);
  });
});

describe('C-DEPENDENCIAS-GUARDADAS: las dependencias se instalan una vez por archivo de candados', () => {
  const pieza = leer('.github/actions/dependencias/action.yml');
  const llave =
    "key: dependencias-${{ runner.os }}-${{ runner.arch }}-node24-${{ hashFiles('package-lock.json', 'scripts/parches/**') }}";

  it('la llave es el archivo de candados exacto más nuestros parches, sin llaves parecidas de respaldo', () => {
    expect(pieza).toContain(llave);
    expect(pieza).not.toContain('restore-keys');
    expect(pieza).toMatch(
      /if: \$\{\{ steps\.guardadas\.outputs\.cache-hit != 'true' \}\}\n\s+shell: bash\n\s+run: npm ci/,
    );
  });

  it('los flujos del verify usan la pieza y ninguno instala por su cuenta', () => {
    for (const f of [
      'compuerta.yml',
      'verify.yml',
      'vista-previa-rama.yml',
      'candado-visual.yml',
    ]) {
      const flujo = leer(`.github/workflows/${f}`);
      expect(flujo, f).toContain('- uses: ./.github/actions/dependencias');
      expect(flujo, f).not.toMatch(/^\s*- run: npm ci$/m);
    }
  });

  it('«publicar» usa la misma llave escrita en el flujo (baja versiones anteriores a la pieza) y solo lee', () => {
    const publicar = leer('.github/workflows/publicar.yml');
    expect(publicar).toContain(llave);
    expect(publicar).toContain('uses: actions/cache/restore@v4');
    expect(publicar).not.toContain('./.github/actions/dependencias\n');
    expect(publicar).not.toContain('restore-keys');
    expect(publicar).toMatch(
      /if: \$\{\{ steps\.guardadas\.outputs\.cache-hit != 'true' \}\}\n\s+run: npm ci/,
    );
  });
});

describe('C-PUBLICAR-REVISA-ANTES: los dos paquetes se revisan antes de publicar nada', () => {
  it('el paquete de producción se arma antes de publicar en pruebas', () => {
    const publicar = leer('.github/workflows/publicar.yml');
    const en = (texto) => {
      const i = publicar.indexOf(texto);
      expect(i, texto).toBeGreaterThan(-1);
      return i;
    };
    expect(en('run: bash scripts/empaquetar.sh pruebas')).toBeLessThan(
      en('run: bash scripts/empaquetar.sh produccion'),
    );
    expect(en('run: bash scripts/empaquetar.sh produccion')).toBeLessThan(
      en('publish_branch: yapanel-pruebas'),
    );
    expect(en('publish_branch: yapanel-pruebas')).toBeLessThan(en('publish_branch: yapanel-build'));
  });
});

describe('C-VERIFY-PANTALLAS-EN-TRENES: las pruebas de pantalla corren en main, trenes y cola; nunca dos veces', () => {
  it('main, los trenes y las candidatas de la cola corren el verify completo; una rama suelta no', () => {
    for (const r of ['main', 'refs/heads/main', 'fase-tren-16dic', 'cola/main-123'])
      expect(esRamaCompleta(r)).toBe(true);
    for (const r of ['fase-devex-x', 'fase-tren', 'claude/algo', '', undefined])
      expect(esRamaCompleta(r)).toBe(false);
  });

  it('verify.yml dice lo mismo que esRamaCompleta en las pantallas, el veredicto y su nombre', () => {
    const condicion =
      "(github.ref == 'refs/heads/main' || startsWith(github.ref, 'refs/heads/fase-tren-') || startsWith(github.ref, 'refs/heads/cola/'))";
    // El nombre del veredicto depende SOLO de la rama: pedir pantallas no convierte una rama suelta
    // en «verify-listo». Candado visual, recorrido y COMPLETO: la rama completa o las pantallas pedidas.
    expect(verify).toContain(`name: \${{ ${condicion} && 'verify-listo' || 'verify-rama' }}`);
    const pedidas = `(${condicion.slice(1, -1)} || inputs.pantallas == true || contains(github.event.head_commit.message, '[pantallas]'))`;
    expect(verify.split(`&& ${pedidas} }}`).length - 1).toBe(2);
    expect(verify).toContain(`COMPLETO: \${{ ${pedidas} }}`);
    expect(verify.split(condicion).length - 1).toBe(1);
    const prefijos = [...condicion.matchAll(/refs\/heads\/([\w/-]+)'/g)].map((m) => m[1]);
    expect(prefijos).toEqual(['main', 'fase-tren-', 'cola/']);
    for (const p of prefijos) expect(esRamaCompleta(p === 'main' ? p : `${p}x`)).toBe(true);
  });

  it('EN ROJO: en una rama suelta las pantallas saltadas valen; en un tren o sin dato, NUNCA', () => {
    const suelta = {
      previo: 'success',
      ya: 'false',
      ligero: 'false',
      completo: 'false',
      compuerta: 'success',
      visual: 'skipped',
      recorrido: 'skipped',
      congelados: 'success',
    };
    expect(veredicto(suelta)).toEqual([]);
    expect(veredicto({ ...suelta, compuerta: 'skipped' })).toEqual(['compuerta: skipped']);
    expect(veredicto({ ...suelta, recorrido: 'failure' })).toEqual(['recorrido: failure']);
    expect(veredicto({ ...suelta, completo: 'true' })).toHaveLength(2);
    expect(veredicto({ ...suelta, completo: undefined })).toHaveLength(2);
  });

  it('EN ROJO: el verde de una rama suelta no evita el verify completo de main', () => {
    const base = { sha: 'abc', corrida: '10', repositorio: 'winandway/tumbite' };
    const corrida = {
      id: 9,
      head_sha: 'abc',
      status: 'completed',
      conclusion: 'success',
      event: 'push',
      head_repository: { full_name: 'winandway/tumbite' },
    };
    expect(yaVerificado([{ ...corrida, head_branch: 'fase-devex-x' }], base)).toBe(false);
    expect(yaVerificado([{ ...corrida, head_branch: 'cola/main-1' }], base)).toBe(true);
  });

  it('EN ROJO: para subir a main solo vale el verde completo; para entrar al tren, el de su rama', () => {
    const sha = 'a'.repeat(40);
    const suelta = {
      name: 'verify',
      status: 'completed',
      conclusion: 'success',
      headSha: sha,
      headBranch: 'fase-devex-x',
    };
    expect(veredictoTren([suelta], sha).ok).toBe(false);
    expect(veredictoTren([suelta], sha, { soloCompletas: false }).ok).toBe(true);
    expect(veredictoTren([{ ...suelta, headBranch: 'cola/main-9' }], sha).ok).toBe(true);
    expect(leer('scripts/verify/cola.mjs')).toMatch(/elegir\(prsDe\(destino\), verdeRama\)/);
    expect(leer('scripts/verify/cola.mjs')).not.toMatch(/elegir\(prsDe\(destino\), verde\)/);
    expect(leer('scripts/verify/cola.mjs')).toContain('headBranch');
    expect(leer('scripts/verify/tren.mjs')).toContain(
      "'name,status,conclusion,headSha,event,headBranch'",
    );
  });

  it('EN ROJO: una rama suelta puede pedir sus pantallas y saber si su rama está verde', () => {
    const disparo = verify.slice(
      verify.indexOf('workflow_dispatch:'),
      verify.indexOf('\nconcurrency:'),
    );
    expect(disparo).toContain('inputs:');
    expect(disparo).toContain('pantallas:');
    expect(disparo).toContain('type: boolean');
    const nube = leer('scripts/verify/nube.mjs');
    expect(nube).toContain("'-f', 'pantallas=true'");
    expect(nube).toContain('veredictoTren(corridas, sha, { soloCompletas: false })');
  });
});

// C-PREPUSH-LIGERO (12 dic 2026, orden de Richard por Gerencia: plan de infraestructura CI/CD).
// El pre-push de la Mac ya NO corre la verificación completa: once sesiones hacían fila en una sola
// máquina de 24 GB y había cambios de días sin salir. Aquí queda solo lo rápido, sobre lo que trae el
// empuje: formato (prettier), reglas (eslint, cero avisos), tipos (todo el monorepo: medido en ~35 s)
// y secretos (gitleaks sobre los commits que suben). La verificación COMPLETA (pruebas con cobertura,
// compilar, auditoría, humo, recorrido y candado visual) corre en la nube con cada empuje de la rama
// (flujo «verify») y main solo acepta una versión con ese verify en verde (C-MAIN-SOLO-VERDE).
// Ninguna exigencia baja: cambia DÓNDE corre. Nunca se salta con --no-verify.
//
// Uso (lo llama .husky/pre-push; git le pasa por la entrada «<ref local> <sha local> <ref remoto> <sha remoto>»):
//   node scripts/verify/prepush-ligero.mjs
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const CEROS = /^0+$/;
const FORMATO = /\.(ts|tsx|js|mjs|cjs|json|md|css|html|yml|yaml)$/;
const REGLAS = /\.(ts|tsx|js|mjs)$/;
// Lo que puede romper los tipos: código TypeScript y lo que decide cómo se compila o qué se instala.
const TIPOS =
  /(\.(ts|tsx|mts|cts)$)|((^|\/)(tsconfig[^/]*\.json|package\.json|package-lock\.json)$)/;

/**
 * Las líneas que git le pasa al pre-push → lo que sube de verdad. Una rama que se borra (sha local en
 * ceros) no trae nada que revisar.
 */
export function empujes(entrada) {
  return String(entrada ?? '')
    .split('\n')
    .map((l) => l.trim().split(/\s+/))
    .filter((p) => p.length >= 4 && !CEROS.test(p[1]))
    .map(([refLocal, shaLocal, refRemoto, shaRemoto]) => ({
      refLocal,
      shaLocal,
      refRemoto,
      shaRemoto: CEROS.test(shaRemoto) ? null : shaRemoto,
    }));
}

/**
 * Qué se revisa con esos archivos (los que el empuje agrega o cambia; los borrados no cuentan).
 * `existe` dice si el archivo sigue en la carpeta (uno renombrado dos veces ya no está).
 */
export function plan(archivos, existe = () => true) {
  const vivos = [...new Set(archivos)].filter((a) => a && existe(a));
  return {
    formato: vivos.filter((a) => FORMATO.test(a)),
    reglas: vivos.filter((a) => REGLAS.test(a)),
    tipos: vivos.some((a) => TIPOS.test(a)),
  };
}

/**
 * Los pasos, en orden, como órdenes listas para correr. Pura: la prueba candado exige que estén los
 * cuatro (formato, reglas, tipos y secretos) y que ninguno sea la verificación completa.
 */
export function pasos({ formato, reglas, tipos }, rangos) {
  const lista = [];
  if (formato.length)
    lista.push({
      nombre: 'formato',
      cmd: 'npx',
      args: ['prettier', '--check', '--ignore-unknown', ...formato],
    });
  if (reglas.length)
    lista.push({
      nombre: 'reglas',
      cmd: 'npx',
      args: ['eslint', '--max-warnings=0', '--no-warn-ignored', ...reglas],
    });
  if (tipos) lista.push({ nombre: 'tipos', cmd: 'npm', args: ['run', 'typecheck'] });
  // Secretos: SIEMPRE, sobre cada tramo de commits que sube (aunque no cambie ningún archivo de código).
  for (const r of rangos)
    lista.push({
      nombre: 'secretos',
      cmd: 'gitleaks',
      args: ['git', '--no-banner', '--redact', `--log-opts=${r}`, '.'],
    });
  return lista;
}

const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();
const hay = (...a) => spawnSync('git', a, { stdio: 'ignore' }).status === 0;

/** Desde dónde se mira lo que sube: lo que la rama trae de nuevo frente a main (o al remoto). */
function baseDe(e) {
  for (const ref of ['origin/main', 'main'])
    if (hay('rev-parse', '--verify', '-q', `${ref}^{commit}`)) {
      const b = spawnSync('git', ['merge-base', ref, e.shaLocal], { encoding: 'utf8' });
      if (b.status === 0 && b.stdout.trim()) return b.stdout.trim();
    }
  if (e.shaRemoto && hay('cat-file', '-e', `${e.shaRemoto}^{commit}`)) return e.shaRemoto;
  return null;
}

function principal() {
  const lista = empujes(readFileSync(0, 'utf8'));
  if (lista.length === 0) {
    console.log('pre-push ligero: nada que subir (solo se borran ramas).');
    return 0;
  }
  const archivos = [];
  const rangos = [];
  for (const e of lista) {
    const base = baseDe(e);
    if (base === e.shaLocal) continue; // sube una versión que main ya tiene: nada nuevo
    if (base) {
      archivos.push(
        ...git('diff', '--name-only', '--diff-filter=ACMR', base, e.shaLocal).split('\n'),
      );
      rangos.push(`${base}..${e.shaLocal}`);
    } else {
      // Sin main ni remoto contra qué comparar (repositorio recién clonado a medias): todo.
      archivos.push(...git('ls-tree', '-r', '--name-only', e.shaLocal).split('\n'));
      rangos.push(e.shaLocal);
    }
  }
  const p = plan(archivos, existsSync);
  const inicio = Date.now();
  for (const paso of pasos(p, [...new Set(rangos)])) {
    const t = Date.now();
    const r = spawnSync(paso.cmd, paso.args, { stdio: 'inherit' });
    const s = Math.round((Date.now() - t) / 1000);
    if (r.status !== 0) {
      console.error(
        `\npre-push ligero: falló «${paso.nombre}» (${s} s). Se arregla y se vuelve a subir; nunca --no-verify.`,
      );
      return r.status ?? 1;
    }
    console.log(`pre-push ligero: ${paso.nombre} en verde (${s} s)`);
  }
  console.log(
    `pre-push ligero: listo en ${Math.round((Date.now() - inicio) / 1000)} s. La verificación completa corre en la nube: node scripts/verify/nube.mjs estado`,
  );
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(principal());

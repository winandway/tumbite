// C-TREN-VERDE-ANTES-DE-MAIN (7 dic 2026, regla de Gerencia): un tren de publicación junta varias ramas
// en UNA rama fase-tren-*, regenera en la nube sus referencias visuales DENTRO de esa rama y solo sube
// a main cuando esa misma versión salió verde en el verify completo de la nube (candado visual y
// recorridos incluidos). Antes el tren subía directo a main con la compuerta local, que no fotografía
// pantallas: main quedó rojo dos veces seguidas y producción no publicó.
//
// Uso (desde la carpeta del tren, con la rama ya subida a origin):
//   node scripts/verify/tren.mjs referencias <rama> "<motivo>"  → regenera las fotos en la rama (nube)
//   node scripts/verify/tren.mjs verificar <rama>                → pide el verify completo si esa versión no lo tiene
//   node scripts/verify/tren.mjs estado <rama>                   → dice qué falta para subir
//   node scripts/verify/tren.mjs subir <rama>                    → sube a main SOLO si esa versión está verde
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { esRamaCompleta } from './ramaCompleta.mjs';

/** Una rama de tren se llama fase-tren-* para que la nube le corra el candado visual y sus pruebas. */
export const esRamaDeTren = (rama) => /^fase-tren-[a-z0-9-]+$/.test(String(rama ?? ''));

/**
 * ¿Se puede subir a main la versión `sha`? Solo con un verify completo de la nube TERMINADO y VERDE
 * sobre ese mismo commit. Pura: recibe la lista de corridas de GitHub (gh run list --json).
 */
export function veredictoTren(corridas, sha, { soloCompletas = true } = {}) {
  const falta = [];
  if (!/^[0-9a-f]{7,40}$/.test(String(sha ?? '')))
    return { ok: false, falta: ['commit de la rama'] };
  // C-VERIFY-PANTALLAS-EN-TRENES: para subir a main solo cuenta el verify de main, de un tren o de una
  // candidata de la cola. El de una rama suelta no corre las pantallas: su verde no deja subir (la
  // cola, con un solo PR, arma su candidata). `soloCompletas: false` = «¿su rama está verde?», lo que
  // la cola mira para dejar entrar un PR al tren.
  const propias = (corridas ?? []).filter(
    (c) =>
      c &&
      c.name === 'verify' &&
      String(c.headSha ?? '').startsWith(sha) &&
      (!soloCompletas || esRamaCompleta(c.headBranch)),
  );
  if (propias.length === 0) falta.push('verify completo de la nube sobre este commit');
  else if (propias.some((c) => c.status !== 'completed')) falta.push('verify todavía corriendo');
  else if (!propias.some((c) => c.conclusion === 'success'))
    falta.push('verify en verde (salió en rojo: arréglalo en la rama, no en main)');
  return { ok: falta.length === 0, falta };
}

const sh = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8' }).trim();

function shaDe(rama) {
  sh('git', ['fetch', '-q', 'origin', rama]);
  return sh('git', ['rev-parse', `origin/${rama}`]);
}

function corridasDe(sha) {
  return JSON.parse(
    sh('gh', [
      'run',
      'list',
      '--commit',
      sha,
      '--limit',
      '50',
      '--json',
      'name,status,conclusion,headSha,event,headBranch',
    ]),
  );
}

function principal(argv) {
  const [accion, rama, ...resto] = argv;
  if (!esRamaDeTren(rama)) {
    console.error('La rama del tren se llama fase-tren-<algo> (así la nube le corre sus pruebas).');
    return 1;
  }
  if (accion === 'referencias') {
    const motivo = resto.join(' ').trim();
    if (!motivo) {
      console.error('Falta el motivo: qué pantallas cambian y por qué.');
      return 1;
    }
    sh('gh', ['workflow', 'run', 'candado-visual.yml', '--ref', rama, '-f', `motivo=${motivo}`]);
    console.log(
      `Regenerando las referencias en ${rama}. Al terminar, la rama trae su commit nuevo.`,
    );
    return 0;
  }
  if (accion === 'verificar') {
    // C-VERIFY-EN-LA-NUBE (12 dic 2026): el verify completo corre solo con el empuje de la rama (ya no
    // hace falta abrir un PR). Solo se pide a mano si esta versión no tiene ninguno: pasa cuando el
    // último commit lo empujó la nube (las referencias visuales), que no dispara flujos.
    const sha = shaDe(rama);
    if (corridasDe(sha).some((c) => c.name === 'verify')) {
      console.log(`Verify completo ya pedido en la nube para ${rama} (${sha.slice(0, 10)}).`);
      return 0;
    }
    sh('gh', ['workflow', 'run', 'verify.yml', '--ref', rama]);
    console.log(`Verify completo corriendo en la nube para ${rama}.`);
    return 0;
  }
  const sha = shaDe(rama);
  const v = veredictoTren(corridasDe(sha), sha);
  if (accion === 'estado') {
    console.log(v.ok ? `Listo para main: ${sha}` : `Falta: ${v.falta.join('; ')}`);
    return v.ok ? 0 : 1;
  }
  if (accion === 'subir') {
    if (!v.ok) {
      console.error(`NO sube a main (${sha.slice(0, 10)}). Falta: ${v.falta.join('; ')}`);
      return 1;
    }
    // La misma versión que salió verde, sin rehacer nada: main avanza a ese commit.
    execFileSync('git', ['push', 'origin', `${sha}:refs/heads/main`], { stdio: 'inherit' });
    return 0;
  }
  console.error('Acciones: referencias, verificar, estado, subir.');
  return 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  process.exit(principal(process.argv.slice(2)));

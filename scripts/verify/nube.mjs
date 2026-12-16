// C-VERIFY-EN-LA-NUBE (12 dic 2026): cómo va la verificación completa de una rama en la nube, sin
// ocupar la Mac. Sirve a cualquier rama de trabajo (el tren usa tren.mjs, que exige lo mismo).
//   node scripts/verify/nube.mjs estado [rama]   → dice si esa versión ya está verde, corriendo o en rojo
//   node scripts/verify/nube.mjs esperar [rama]  → espera a que termine (sale 0 solo si quedó verde)
//   node scripts/verify/nube.mjs pedir [rama]    → la pide a mano (si la rama la empujó la nube y no corrió sola)
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { veredictoTren } from './tren.mjs';

const sh = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8' }).trim();

/** La corrida de verify que manda para ese commit: la más nueva. Pura. */
export function corridaDe(corridas, sha) {
  return (
    (corridas ?? [])
      .filter((c) => c && c.name === 'verify' && String(c.headSha ?? '').startsWith(sha))
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0] ?? null
  );
}

function principal([accion = 'estado', ramaDada]) {
  const rama = ramaDada || sh('git', ['rev-parse', '--abbrev-ref', 'HEAD']);
  spawnSync('git', ['fetch', '-q', 'origin', rama]);
  let sha;
  try {
    sha = sh('git', ['rev-parse', `origin/${rama}`]);
  } catch {
    console.error(`La rama ${rama} no está subida a origin: súbela primero.`);
    return 1;
  }
  const leer = () =>
    JSON.parse(
      sh('gh', [
        'run',
        'list',
        '--commit',
        sha,
        '--limit',
        '50',
        '--json',
        'name,status,conclusion,headSha,event,createdAt,url,databaseId',
      ]),
    );
  if (accion === 'pantallas') {
    // C-VERIFY-PANTALLAS-EN-TRENES: la rama suelta que toca pantallas las corre antes de su tren.
    sh('gh', ['workflow', 'run', 'verify.yml', '--ref', rama, '-f', 'pantallas=true']);
    console.log(`Verify con pantallas pedido en la nube para ${rama} (${sha.slice(0, 10)}).`);
    return 0;
  }
  if (accion === 'pedir') {
    sh('gh', ['workflow', 'run', 'verify.yml', '--ref', rama]);
    console.log(`Verificación completa pedida en la nube para ${rama} (${sha.slice(0, 10)}).`);
    return 0;
  }
  let corridas = leer();
  if (accion === 'esperar') {
    const c = corridaDe(corridas, sha);
    if (!c) {
      console.error(
        `No hay verify en la nube para ${sha.slice(0, 10)}. Pídela: nube.mjs pedir ${rama}`,
      );
      return 1;
    }
    if (c.status !== 'completed')
      spawnSync('gh', ['run', 'watch', String(c.databaseId), '--interval', '30'], {
        stdio: ['ignore', 'ignore', 'inherit'],
      });
    corridas = leer();
  }
  // El verde de la rama (con o sin pantallas); para subir a main manda el tren.
  const v = veredictoTren(corridas, sha, { soloCompletas: false });
  const c = corridaDe(corridas, sha);
  console.log(
    v.ok
      ? `Verde en la nube: ${rama} ${sha.slice(0, 10)} (${c?.url ?? ''})`
      : `Falta: ${v.falta.join('; ')}${c ? ` (${c.url})` : ''}`,
  );
  return v.ok ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  process.exit(principal(process.argv.slice(2)));

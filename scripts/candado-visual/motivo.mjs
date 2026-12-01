// C-CANDADO-VISUAL (30 nov 2026): una captura de referencia (e2e/visual/referencias/*.png) solo cambia
// con su motivo escrito. Cada commit que toca una referencia lleva en su mensaje
// «[referencias-visuales: <motivo>]» (el flujo «candado-visual» lo escribe solo al regenerarlas).
// Uso en la nube: node scripts/candado-visual/motivo.mjs <desde> <hasta>
//   → sale con error y nombra los commits sin motivo.
import { execFileSync } from 'node:child_process';

export const CARPETA = 'e2e/visual/referencias/';
// C-CANDADO-VISUAL-PRIVADO: las del superadmin, cifradas, siguen la misma regla.
export const CARPETAS = [CARPETA, 'e2e/visual/referencias-privadas/'];
const MOTIVO = /\[referencias-visuales:\s*([^\]]{8,})\]/;

/** El motivo escrito en un mensaje de commit, o null si no lo trae (o es muy corto para decir algo). */
export function motivoDe(mensaje) {
  const m = MOTIVO.exec(mensaje ?? '');
  return m ? m[1].trim() : null;
}

/**
 * Los commits que cambiaron referencias sin motivo. `commits`: [{ sha, mensaje, archivos: [] }].
 */
export function sinMotivo(commits) {
  return commits.filter(
    (c) => c.archivos.some((a) => CARPETAS.some((d) => a.startsWith(d))) && !motivoDe(c.mensaje),
  );
}

function leerCommits(desde, hasta) {
  const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();
  const rango = /^0+$/.test(desde) ? hasta : `${desde}..${hasta}`;
  const shas = git('rev-list', '--no-merges', rango).split('\n').filter(Boolean);
  return shas.map((sha) => ({
    sha,
    mensaje: git('log', '-1', '--format=%B', sha),
    archivos: git('show', '--name-only', '--format=', sha).split('\n').filter(Boolean),
  }));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [desde, hasta = 'HEAD'] = process.argv.slice(2);
  if (!desde) {
    console.log('candado-visual: sin rango (primera corrida), nada que revisar.');
    process.exit(0);
  }
  const malos = sinMotivo(leerCommits(desde, hasta));
  if (malos.length) {
    for (const c of malos)
      console.error(
        `C-CANDADO-VISUAL: el commit ${c.sha.slice(0, 10)} cambia capturas de referencia sin «[referencias-visuales: motivo]» en su mensaje.`,
      );
    process.exit(1);
  }
  console.log('candado-visual: toda referencia cambiada trae su motivo.');
}

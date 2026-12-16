// C-VERIFY-PANTALLAS-EN-TRENES, condición 3 de Gerencia (16 dic 2026): durante dos días se mide cuántos
// trenes salen en rojo por las pruebas de pantalla (recorrido o candado visual). Si pasan de uno de cada
// cinco, las pantallas vuelven a correr en cada rama suelta (se revierte el cambio).
//   node scripts/devex/trenes-rojos.mjs --desde 2026-12-16T12:00:00Z
// Solo lee GitHub (gh api); no escribe en ninguna parte.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const TOPE = 1 / 5;

/** ¿Este trabajo es una prueba de pantalla? */
export const esPantalla = (nombre) => /^(recorrido|candado-visual)\b/.test(String(nombre ?? ''));

/**
 * Pura. `corridas`: [{ rama, conclusion, trabajos: [{ nombre, conclusion }] }] de verify en trenes.
 * Un tren cuenta una vez: rojo por pantallas si alguna corrida suya falló en una prueba de pantalla.
 */
export function medirTrenes(corridas) {
  const trenes = new Map();
  for (const c of corridas ?? []) {
    if (!c || !/^fase-tren-/.test(String(c.rama ?? ''))) continue;
    if (c.conclusion !== 'success' && c.conclusion !== 'failure') continue;
    const t = trenes.get(c.rama) ?? { rama: c.rama, rojo: false, porPantallas: false };
    if (c.conclusion === 'failure') {
      t.rojo = true;
      if ((c.trabajos ?? []).some((j) => j.conclusion === 'failure' && esPantalla(j.nombre)))
        t.porPantallas = true;
    }
    trenes.set(c.rama, t);
  }
  const lista = [...trenes.values()];
  const porPantallas = lista.filter((t) => t.porPantallas).length;
  const total = lista.length;
  return {
    total,
    rojos: lista.filter((t) => t.rojo).length,
    porPantallas,
    trenesPorPantallas: lista.filter((t) => t.porPantallas).map((t) => t.rama),
    volverAtras: total > 0 && porPantallas / total > TOPE,
  };
}

// Solo los campos que hacen falta: la respuesta entera de GitHub pasa del megabyte.
const gh = (ruta, filtro) =>
  JSON.parse(
    execFileSync('gh', ['api', ruta, '--jq', filtro], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    }),
  );

function principal(argv) {
  const i = argv.indexOf('--desde');
  const desde = i >= 0 ? argv[i + 1] : new Date(Date.now() - 2 * 86400e3).toISOString();
  const repo = execFileSync(
    'gh',
    ['repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner'],
    {
      encoding: 'utf8',
    },
  ).trim();
  const corridas = [];
  for (let pagina = 1; pagina <= 10; pagina++) {
    const r = gh(
      `repos/${repo}/actions/workflows/verify.yml/runs?status=completed&per_page=100&page=${pagina}&created=%3E%3D${desde}`,
      '[.workflow_runs[] | {id, head_branch, conclusion}]',
    );
    for (const c of r.filter((x) => /^fase-tren-/.test(x.head_branch))) {
      const trabajos =
        c.conclusion === 'failure'
          ? gh(
              `repos/${repo}/actions/runs/${c.id}/jobs?per_page=100`,
              '[.jobs[] | {nombre: .name, conclusion}]',
            )
          : [];
      corridas.push({ rama: c.head_branch, conclusion: c.conclusion, trabajos });
    }
    if (r.length < 100) break;
  }
  const m = medirTrenes(corridas);
  console.log(
    `Trenes desde ${desde}: ${m.total}. En rojo: ${m.rojos}. Por pantallas: ${m.porPantallas}.`,
  );
  if (m.trenesPorPantallas.length)
    console.log(`Rojos por pantallas: ${m.trenesPorPantallas.join(', ')}`);
  console.log(
    m.volverAtras
      ? 'PASA DE UNO DE CADA CINCO: volver atrás (pantallas en cada rama suelta).'
      : 'Dentro del tope (uno de cada cinco o menos): se queda.',
  );
  return m.volverAtras ? 2 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  process.exit(principal(process.argv.slice(2)));

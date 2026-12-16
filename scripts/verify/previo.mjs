// C-VERIFY-UNA-SOLA-VEZ y C-VERIFY-SELECTIVO (12 dic 2026, plan CI/CD de Richard). Primer trabajo de
// «verify». Decide dos cosas y las deja como salidas del paso:
//   ya=true      → este MISMO commit ya tiene un verify completo en verde (lo verificó su rama, el tren
//                  o la cola de integración, y main avanzó a ese commit sin rehacer nada). No se repite:
//                  antes main volvía a correr los mismos 37 minutos sobre el mismo commit.
//   ligero=true  → lo que la rama trae frente a main son SOLO documentos internos: no se arma el sitio
//                  para el recorrido ni el candado visual (no pueden cambiar). La compuerta (tipos,
//                  reglas, TODAS las pruebas con cobertura, compilar, auditoría, secretos) corre igual.
// Ante cualquier duda (GitHub no responde, más de 250 archivos, un archivo que no es documento) corre
// TODO: aquí solo se ahorra lo que es seguro ahorrar.
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { esRamaCompleta } from './ramaCompleta.mjs';

/** Solo documentos internos: nada que entre en lo compilado ni en una pantalla. */
const DOCUMENTO = [/^docs\/.+\.(md|pdf|txt)$/, /^[^/]+\.md$/];
export const esDocumento = (archivo) => DOCUMENTO.some((r) => r.test(String(archivo ?? '')));

/**
 * ¿Este commit ya pasó el verify completo? Solo cuenta una corrida de ESTE repositorio (no de una
 * copia), de un empuje o de una llamada a mano, terminada en verde, sobre el mismo commit, y que no
 * sea la corrida que pregunta.
 */
export function yaVerificado(corridas, { sha, corrida, repositorio }) {
  return (corridas ?? []).some(
    (c) =>
      c &&
      String(c.id) !== String(corrida) &&
      c.head_sha === sha &&
      c.status === 'completed' &&
      c.conclusion === 'success' &&
      (c.event === 'push' || c.event === 'workflow_dispatch') &&
      // C-VERIFY-PANTALLAS-EN-TRENES: el verde de una rama suelta no trae las pantallas; no cuenta.
      esRamaCompleta(c.head_branch) &&
      c.head_repository?.full_name === repositorio,
  );
}

/** ¿Lo que cambia frente a main son solo documentos? `archivos` null = no se pudo saber. */
export function soloDocumentos(archivos, { esMain }) {
  if (esMain || !Array.isArray(archivos) || archivos.length === 0 || archivos.length >= 250)
    return false;
  return archivos.every(esDocumento);
}

async function api(ruta) {
  const r = await fetch(`https://api.github.com/${ruta}`, {
    headers: {
      authorization: `Bearer ${process.env.GH_TOKEN}`,
      accept: 'application/vnd.github+json',
    },
  });
  if (!r.ok) throw new Error(`GitHub respondió ${r.status} en ${ruta}`);
  return r.json();
}

/** Pregunta a GitHub. Si no responde, { ya: false, ligero: false }: corre todo. */
async function decidir({ repositorio, sha, esMain, corrida, soloLigero }) {
  try {
    const { workflow_runs: corridas } = await api(
      `repos/${repositorio}/actions/workflows/verify.yml/runs?head_sha=${sha}&status=success&per_page=50`,
    );
    // La vista previa (SOLO_LIGERO) solo pregunta si el cambio es de documentos: su sitio se abre
    // aunque el commit ya esté verificado.
    if (!soloLigero && yaVerificado(corridas, { sha, corrida, repositorio }))
      return { ya: true, ligero: false };
    if (esMain) return { ya: false, ligero: false };
    const cmp = await api(`repos/${repositorio}/compare/main...${sha}?per_page=1`);
    const archivos = (cmp.files ?? []).flatMap((f) =>
      [f.filename, f.previous_filename].filter(Boolean),
    );
    return { ya: false, ligero: soloDocumentos(archivos, { esMain }) };
  } catch (e) {
    console.log(`::warning::previo: ${e.message}. Corre la verificación completa.`);
    return { ya: false, ligero: false };
  }
}

async function principal() {
  const sha = process.env.GITHUB_SHA;
  const { ya, ligero } = await decidir({
    repositorio: process.env.GITHUB_REPOSITORY,
    sha,
    esMain: process.env.GITHUB_REF === 'refs/heads/main',
    corrida: process.env.GITHUB_RUN_ID,
    soloLigero: process.env.SOLO_LIGERO === '1',
  });
  if (ya)
    console.log(
      `::notice::${sha.slice(0, 10)} ya pasó el verify completo en su rama: no se repite (C-VERIFY-UNA-SOLA-VEZ).`,
    );
  else if (ligero)
    console.log(
      '::notice::El cambio es solo de documentos: corre la compuerta completa, sin recorrido ni candado visual (C-VERIFY-SELECTIVO).',
    );
  else console.log('Corre la verificación completa.');
  if (process.env.GITHUB_OUTPUT)
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- archivo de salidas que da GitHub Actions
    appendFileSync(process.env.GITHUB_OUTPUT, `ya=${ya}\nligero=${ligero}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await principal();

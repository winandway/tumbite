#!/usr/bin/env node
/**
 * C-VERIFY-PARALELO (9 dic 2026): las pruebas de la nube corren en TANDAS («vitest --shard»), cada una
 * en su máquina, y el trabajo «cobertura» las junta. Este guion es el candado de que no se perdió
 * ninguna: tienen que llegar las N tandas (un informe por tanda) y TODOS los archivos de prueba que
 * existen («vitest list») tienen que aparecer en el informe juntado. Si una tanda no subió su informe,
 * o un archivo quedó fuera del reparto, la verificación queda en rojo y dice cuál.
 *
 * Uso: node scripts/verify/tandas-completas.mjs <tandas> <carpeta de informes> <informe juntado .json>
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Lo que falta: tandas sin informe, informes de más y archivos de prueba que no corrieron. */
export function revisarTandas({ tandas, informes, esperados, corridos }) {
  const fallos = [];
  if (!Number.isInteger(tandas) || tandas < 1) fallos.push(`número de tandas inválido: ${tandas}`);
  const deseados = Array.from({ length: tandas }, (_, i) => `blob-${i + 1}-${tandas}.json`);
  for (const d of deseados)
    if (!informes.includes(d)) fallos.push(`falta el informe de la tanda ${d}`);
  for (const i of informes)
    if (!deseados.includes(i)) fallos.push(`informe que no corresponde a ninguna tanda: ${i}`);
  const hechos = new Set(corridos);
  const sinCorrer = esperados.filter((f) => !hechos.has(f));
  for (const f of sinCorrer) fallos.push(`archivo de prueba que no corrió en ninguna tanda: ${f}`);
  if (esperados.length === 0) fallos.push('la lista de archivos de prueba salió vacía');
  return fallos;
}

function principal() {
  const [tandasTxt, carpeta, juntado] = process.argv.slice(2);
  if (!tandasTxt || !carpeta || !juntado) {
    console.error(
      'Uso: tandas-completas.mjs <tandas> <carpeta de informes> <informe juntado .json>',
    );
    process.exit(2);
  }
  const raiz = process.cwd();
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta de informes elegida al llamar
  const informes = readdirSync(carpeta).filter((f) => f.endsWith('.json'));
  const lista = JSON.parse(
    execFileSync('npx', ['vitest', 'list', '--filesOnly', '--json'], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    }),
  );
  const esperados = [...new Set(lista.map((x) => relative(raiz, resolve(x.file))))].sort();
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- informe juntado elegido al llamar
  const informe = JSON.parse(readFileSync(juntado, 'utf8'));
  const corridos = informe.testResults.map((t) => relative(raiz, resolve(t.name)));
  const fallos = revisarTandas({ tandas: Number(tandasTxt), informes, esperados, corridos });
  if (fallos.length) {
    console.error('C-VERIFY-PARALELO: las tandas de pruebas NO están completas:');
    for (const f of fallos) console.error(`  - ${f}`);
    process.exit(1);
  }
  console.log(
    `C-VERIFY-PARALELO: ${tandasTxt} tandas completas; ${esperados.length} archivos de prueba, ` +
      `${informe.numTotalTests} pruebas (${informe.numPassedTests} en verde, ` +
      `${informe.numPendingTests + informe.numTodoTests} saltadas, ${informe.numFailedTests} en rojo).`,
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) principal();

// C-RECORRIDO-TANDAS: refresca los tiempos con los que se reparten las tandas del recorrido, leyendo los
// registros de una o varias corridas de «verify» en la nube. Reescribe scripts/recorrido/tiempos-tandas.json.
//   node scripts/recorrido/medir-tandas.mjs <corrida> [otra corrida…]
// Con varias corridas queda el tiempo MÁS ALTO de cada archivo (las máquinas de la nube no son iguales);
// lo mejor es dar dos o tres. Solo cuentan las tandas que terminaron en verde: una cortada o con fallos
// mide de menos. Lo que ninguna tanda verde midió conserva su tiempo anterior.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pruebaTerminada, totalDePruebas } from './registro.mjs';
import { unidadDe } from './tandas.mjs';

const ARCHIVO = join(import.meta.dirname, 'tiempos-tandas.json');

/**
 * Segundos de reloj por archivo en el registro de UNA tanda: de una prueba terminada a la siguiente, así
 * entra también lo que se prepara antes de cada archivo. null si la tanda no terminó o tuvo fallos. Pura.
 */
export function medirRegistro(texto) {
  const tiempos = new Map();
  let total = null;
  let hechas = 0;
  let antes = 0;
  for (const linea of texto.split('\n')) {
    const hora = Date.parse(linea.replace(/^\uFEFF/, '').split(' ', 1)[0]);
    if (Number.isNaN(hora)) continue;
    const n = totalDePruebas(linea);
    if (n !== null) {
      total = n;
      antes = hora;
    }
    const p = total === null ? null : pruebaTerminada(linea);
    if (!p) continue;
    if (p.estado === '✘') return null;
    const unidad = unidadDe(p.archivo, p.titulo);
    tiempos.set(unidad, (tiempos.get(unidad) ?? 0) + (hora - antes) / 1000);
    antes = hora;
    hechas += 1;
  }
  return total !== null && hechas === total ? tiempos : null;
}

/** Junta varias mediciones: el tiempo más alto de cada archivo, en segundos enteros (mínimo 1). Pura. */
export function juntar(mediciones) {
  const alto = new Map();
  for (const m of mediciones)
    for (const [u, s] of m) alto.set(u, Math.max(alto.get(u) ?? 1, Math.round(s)));
  return alto;
}

/** Un corte de red no tira la medición: tres intentos, y si no, el error tal cual. */
function gh(...args) {
  for (let intento = 1; ; intento += 1)
    try {
      return execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
    } catch (e) {
      if (intento === 3) throw e;
    }
}

function principal(corridas) {
  if (!corridas.length || corridas.some((c) => !/^\d+$/.test(c)))
    throw new Error('uso: medir-tandas.mjs <número de corrida de verify> [otra…]');
  const mediciones = [];
  for (const corrida of corridas) {
    const { jobs } = JSON.parse(gh('run', 'view', corrida, '--json', 'jobs'));
    for (const j of jobs.filter((x) => /^recorrido \(tanda \d+\)$/.test(x.name))) {
      const m =
        j.conclusion === 'success'
          ? medirRegistro(gh('api', `repos/{owner}/{repo}/actions/jobs/${j.databaseId}/logs`))
          : null;
      const s = m ? Math.round([...m.values()].reduce((a, b) => a + b, 0)) : null;
      console.log(
        `${corrida} · ${j.name}: ${m ? `${s} s de pruebas` : 'no cuenta (sin verde completo)'}`,
      );
      if (m) mediciones.push(m);
    }
  }
  if (!mediciones.length) throw new Error('ninguna tanda del recorrido en verde en esas corridas');
  const previos = JSON.parse(readFileSync(ARCHIVO, 'utf8'));
  const nuevos = juntar(mediciones);
  const viejos = Object.keys(previos.segundos).filter((u) => !nuevos.has(u));
  if (viejos.length) console.log(`sin medida nueva, conservan la anterior: ${viejos.join(', ')}`);
  const segundos = Object.fromEntries(
    [...Object.entries(previos.segundos).filter(([u]) => !nuevos.has(u)), ...nuevos].sort(
      ([a], [b]) => a.localeCompare(b),
    ),
  );
  const medido = new Date().toISOString().slice(0, 10);
  writeFileSync(
    ARCHIVO,
    `${JSON.stringify({ medido, corridas: corridas.map(Number), segundos }, null, 2)}\n`,
  );
  // El reparto con lo recién escrito, en un proceso nuevo (este ya leyó la tabla anterior).
  console.log(
    execFileSync(process.execPath, [join(import.meta.dirname, 'tandas.mjs'), 'resumen'], {
      encoding: 'utf8',
    }),
  );
}

if (import.meta.url === `file://${process.argv[1]}`) principal(process.argv.slice(2));

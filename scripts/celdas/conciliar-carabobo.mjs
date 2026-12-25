#!/usr/bin/env node
// Conciliación de Carabobo — Venezuela. SOLO LECTURA: corre las dos lecturas de
// conciliacion-carabobo.sql con la herramienta de lectura de producción de esta Mac (que rechaza todo lo
// que no sea SELECT) y entrega el resultado al verificador conciliar_carabobo.py. No escribe en ninguna
// base ni imprime identidades. Salida: 0 sin discrepancias, 2 con casos por revisar, 1 si no pudo validar.
//   node scripts/celdas/conciliar-carabobo.mjs
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const lector =
  process.env.LECTOR_PRODUCCION ??
  join(homedir(), '.config/tumbite/leer-produccion-solo-lectura.mjs');
const partes = readFileSync(join(aqui, 'conciliacion-carabobo.sql'), 'utf8')
  .split(/^-- @lectura \w+$/m)
  .slice(1);
if (partes.length !== 2) throw new Error('Se esperaban dos lecturas');
const leer = (sql) =>
  JSON.parse(
    execFileSync('node', [lector, sql.trim().replace(/;\s*$/, '')], {
      stdio: ['ignore', 'pipe', 'ignore'],
    }).toString(),
  );
const [total] = leer(partes[0]);
const casos = leer(partes[1]);
const r = spawnSync('python3', ['-B', join(aqui, 'conciliar_carabobo.py')], {
  input: JSON.stringify([total, { cantidad: casos.length, casos_de_esta_lectura: casos }]),
  encoding: 'utf8',
});
console.log(JSON.stringify({ leido: new Date().toISOString(), total }));
process.stdout.write(r.stdout || '');
if (r.status === 1 || r.status === null)
  process.stderr.write(r.stderr.split('\n').slice(-2).join('\n'));
process.exit(r.status ?? 1);

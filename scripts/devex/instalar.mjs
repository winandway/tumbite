// C-INSTALACION-PROPIA (16 dic 2026, sesión DevEx por orden de Gerencia). Cada copia (worktree) ACTIVA
// tiene sus propios paquetes. Sin ellos, Node sube de carpeta en carpeta y toma los de la carpeta
// principal (/Users/windocellc/Divoox/node_modules), que son de OTRA rama: los tipos y las pruebas
// fallan con exportaciones que no existen (Trenes, 15 dic). Se instala con `npm ci` y la caché compartida
// de npm (~/.npm): medido en 15 s, sin bajar nada de internet si la caché ya lo tiene.
// Si el package-lock.json no cambió desde la última instalación, no hace nada.
//
// Uso:
//   node scripts/devex/instalar.mjs [--forzar]
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { registrar } from './eventos.mjs';

export const MARCA = join('node_modules', '.divoox-lock');

export const huellaLock = (texto) => createHash('sha256').update(texto).digest('hex');

/** ¿Hace falta instalar? Sin paquetes propios, o con un package-lock distinto al instalado. */
export function haceFalta(raiz) {
  if (!existsSync(join(raiz, 'node_modules', '.package-lock.json'))) return 'sin paquetes propios';
  const lock = join(raiz, 'package-lock.json');
  if (!existsSync(lock)) return null;
  const marca = join(raiz, MARCA);
  if (!existsSync(marca)) return null; // instalada antes de esta herramienta: se respeta
  return readFileSync(marca, 'utf8').trim() === huellaLock(readFileSync(lock))
    ? null
    : 'cambió el package-lock';
}

function principal(argv) {
  const raiz = (
    spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).stdout ?? ''
  ).trim();
  if (!raiz) {
    console.error('instalar: no estoy dentro de una copia del repositorio.');
    return 2;
  }
  const motivo = argv.includes('--forzar') ? 'forzada' : haceFalta(raiz);
  if (!motivo) {
    console.log('instalar: esta copia ya tiene su instalación propia al día.');
    return 0;
  }
  console.log(`instalar: ${motivo}; npm ci con la caché compartida…`);
  const inicio = Date.now();
  const r = spawnSync('npm', ['ci', '--prefer-offline', '--no-audit', '--no-fund'], {
    cwd: raiz,
    stdio: 'inherit',
  });
  const s = Math.round((Date.now() - inicio) / 1000);
  registrar('instalar', { ms: Date.now() - inicio, ok: r.status === 0, motivo }, raiz);
  if (r.status !== 0) {
    console.error(`instalar: npm ci falló (${s} s).`);
    return r.status ?? 1;
  }
  writeFileSync(
    join(raiz, MARCA),
    huellaLock(readFileSync(join(raiz, 'package-lock.json'))) + '\n',
  );
  console.log(`instalar: listo en ${s} s.`);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  process.exit(principal(process.argv.slice(2)));

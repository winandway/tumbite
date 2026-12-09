// C-QR-APPS (8 dic 2026, orden de Richard): agrega al kit del centro de marca (.marca-kit/) los QR de
// las tres apps (qrApps.mjs), su paquete divoox-qr-apps.zip y sus entradas en
// centroMarcaArchivos.json, sin rehacer el resto del kit. La página muestra de vista previa el SVG
// claro del almacén (nada de QR en el paquete, C-PAQUETE-DIETA).
// Después: node scripts/marca/comprobar-qr-apps.mjs .marca-kit
//          node scripts/marca/subir-centro-marca.mjs <sitio> divoox-qr-
// (generar-centro-marca.mjs, al rehacer el kit entero, también los arma.)
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local sobre carpetas fijas del repo */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { escribirQrApps } from './qrApps.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const SALIDA = join(RAIZ, '.marca-kit');
const MANIFIESTO = join(RAIZ, 'apps/panel/src/sitio/centroMarcaArchivos.json');

mkdirSync(SALIDA, { recursive: true });
const archivos = await escribirQrApps(SALIDA);
const zip = 'divoox-qr-apps.zip';
rmSync(join(SALIDA, zip), { force: true });
execFileSync('zip', ['-q', '-X', '-9', zip, ...archivos], { cwd: SALIDA });

const actual = existsSync(MANIFIESTO) ? JSON.parse(readFileSync(MANIFIESTO, 'utf8')) : {};
for (const a of [...archivos, zip]) actual[a] = statSync(join(SALIDA, a)).size;
const ordenado = Object.fromEntries(
  Object.entries(actual).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
);
writeFileSync(MANIFIESTO, `${JSON.stringify(ordenado, null, 2)}\n`);
console.log(`${archivos.length + 1} archivos de QR en .marca-kit/ y en centroMarcaArchivos.json`);

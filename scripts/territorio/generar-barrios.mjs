// C-CAMIONES-BARRIOS (28 dic 2026) — Venezuela. Los barrios, sectores, urbanizaciones y caseríos con su
// punto, sacados de OpenStreetMap (licencia ODbL, ver ATRIBUCION-BARRIOS.txt) y partidos por celdas de un
// grado para que el servidor lea solo las de alrededor de la ciudad. No se inventa ningún punto.
//
// 1. Bajar los datos de https://overpass-api.de/api/interpreter con esta consulta, a un archivo:
//    [out:json][timeout:180];area["ISO3166-1"="VE"][admin_level=2]->.v;
//    (nwr["place"~"^(neighbourhood|suburb|quarter|village|hamlet|town)$"]["name"](area.v);
//     nwr["landuse"="residential"]["name"](area.v););out center tags;
// 2. node scripts/territorio/generar-barrios.mjs <archivo.json>
/* eslint-disable security/detect-non-literal-fs-filename -- guion local: el archivo lo da quien lo corre y la carpeta es fija */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const CARPETA = 'apps/panel/public/territorio/VE/barrios';
const DE_SECTOR = new Set(['neighbourhood', 'suburb', 'quarter', 'village', 'hamlet', 'town']);
/** Un conjunto o un edificio dice casi la dirección: se puede elegir, pero no se le enseña al conductor. */
const CASI_DIRECCION =
  /^(residencias?|resd?a?\.|conjunto|conj\.|edificio|edf?\.|torres?|villas?|parque residencial|manzana|bloque|terraza|quinta)\b/i;

const datos = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const celdas = new Map();
for (const e of datos.elements) {
  const nombre = e.tags?.name?.replace(/\s+/g, ' ').trim() ?? '';
  const { lat, lon } = e.center ?? e;
  const clase = e.tags?.place;
  if (nombre.length < 3 || nombre.length > 60 || !/\p{L}{3}/u.test(nombre)) continue;
  if (clase === 'city_block' || typeof lat !== 'number') continue;
  const celda = `${Math.floor(lat)}_${Math.floor(lon)}`;
  const sector = DE_SECTOR.has(clase) && !CASI_DIRECCION.test(nombre) ? 1 : 0;
  if (!celdas.has(celda)) celdas.set(celda, []);
  celdas.get(celda).push([nombre, Number(lat.toFixed(5)), Number(lon.toFixed(5)), sector]);
}
rmSync(CARPETA, { recursive: true, force: true });
mkdirSync(CARPETA, { recursive: true });
let n = 0;
for (const [celda, lista] of [...celdas].sort()) {
  lista.sort((a, b) => a[0].localeCompare(b[0], 'es') || a[1] - b[1]);
  n += lista.length;
  writeFileSync(
    `${CARPETA}/${celda}.json`,
    `[\n${lista.map((x) => JSON.stringify(x)).join(',\n')}\n]\n`,
  );
}
console.log(`${n} barrios en ${celdas.size} celdas`);

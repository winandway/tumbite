// C-ZONA-VALENCIA (6 dic 2026, Richard por Gerencia) — Venezuela. Arma el polígono de la zona comercial
// de Valencia (estado Carabobo) como la UNIÓN de los límites oficiales de sus cinco municipios
// (Valencia, Naguanagua, San Diego, Los Guayos y Libertador), tomados del mismo archivo de municipios
// que usa el panel (apps/panel/public/territorio/VE/municipios.json, códigos INE/OCHA VE08xx).
//
// Cómo: se pinta una cuadrícula fina (0,0025° ≈ 275 m), se marca cada celda que cae dentro de algún
// municipio, se ensancha una celda (cierra las rendijas entre municipios vecinos y deja un margen de
// unos 275 m afuera del borde), se rellenan los huecos y se recorre el borde exterior. Después se
// simplifica (Douglas-Peucker) hasta quedar bajo el tope de vértices del sistema (MAX_VERTICES = 300).
// Se comprueba que todos los vértices de los cinco municipios queden dentro y que el borde no se cruce.
//
// Uso: node scripts/zonas/poligono-valencia.mjs            → imprime el polígono [lng, lat] en JSON
//      node scripts/zonas/poligono-valencia.mjs --geojson  → lo imprime como GeoJSON (para geojson.io)
/* eslint-disable security/detect-object-injection, security/detect-non-literal-fs-filename -- índices numéricos de una cuadrícula propia y el archivo fijo de municipios del repo */
import { readFileSync } from 'node:fs';

export const MUNICIPIOS_VALENCIA = ['VE0814', 'VE0810', 'VE0812', 'VE0807', 'VE0806'];
const PASO = 0.0025;
const TOLERANCIA = 0.0012;

const dentro = (lng, lat, anillo) => {
  let si = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i];
    const [xj, yj] = anillo[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) si = !si;
  }
  return si;
};

function douglasPeucker(puntos, tol) {
  if (puntos.length < 3) return puntos;
  const [a, b] = [puntos[0], puntos.at(-1)];
  let max = 0;
  let k = 0;
  for (let i = 1; i < puntos.length - 1; i++) {
    const p = puntos[i];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1e-12;
    const d = Math.abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / l;
    if (d > max) {
      max = d;
      k = i;
    }
  }
  if (max <= tol) return [a, b];
  const izq = douglasPeucker(puntos.slice(0, k + 1), tol);
  const der = douglasPeucker(puntos.slice(k), tol);
  return [...izq.slice(0, -1), ...der];
}

const cruzan = (p1, p2, p3, p4) => {
  const o = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  return o(p1, p2, p3) * o(p1, p2, p4) < 0 && o(p3, p4, p1) * o(p3, p4, p2) < 0;
};
export function seCruza(pol) {
  const n = pol.length;
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (cruzan(pol[i], pol[(i + 1) % n], pol[j], pol[(j + 1) % n])) return true;
    }
  return false;
}

// C-ZONA-MARACAY (8 dic 2026): Maracay se arma igual, con sus cinco municipios de Aragua.
export const MUNICIPIOS_MARACAY = ['VE0503', 'VE0508', 'VE0517', 'VE0511', 'VE0507'];

export function poligonoValencia(archivo = 'apps/panel/public/territorio/VE/municipios.json') {
  return poligonoDeMunicipios(MUNICIPIOS_VALENCIA, archivo);
}

export function poligonoDeMunicipios(
  codigos,
  archivo = 'apps/panel/public/territorio/VE/municipios.json',
) {
  const datos = JSON.parse(readFileSync(archivo, 'utf8'));
  const anillos = datos.features
    .filter((f) => codigos.includes(f.properties.c))
    .map((f) => f.geometry.coordinates[0]);
  if (anillos.length !== codigos.length) throw new Error('faltan municipios');
  const todos = anillos.flat();
  const minX = Math.min(...todos.map((p) => p[0])) - 3 * PASO;
  const maxX = Math.max(...todos.map((p) => p[0])) + 3 * PASO;
  const minY = Math.min(...todos.map((p) => p[1])) - 3 * PASO;
  const maxY = Math.max(...todos.map((p) => p[1])) + 3 * PASO;
  const W = Math.ceil((maxX - minX) / PASO);
  const H = Math.ceil((maxY - minY) / PASO);
  let celda = Array.from({ length: H }, (_, y) =>
    Array.from({ length: W }, (_, x) => {
      const lng = minX + (x + 0.5) * PASO;
      const lat = minY + (y + 0.5) * PASO;
      return anillos.some((a) => dentro(lng, lat, a)) ? 1 : 0;
    }),
  );
  // Ensanchar una celda (8 vecinas).
  celda = celda.map((fila, y) =>
    fila.map((v, x) => {
      if (v) return 1;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) if (celda[y + dy]?.[x + dx]) return 1;
      return 0;
    }),
  );
  // Rellenar huecos: lo que no se alcanza desde el borde de la cuadrícula es interior.
  const afuera = celda.map((f) => f.map(() => 0));
  const pila = [];
  for (let x = 0; x < W; x++) pila.push([x, 0], [x, H - 1]);
  for (let y = 0; y < H; y++) pila.push([0, y], [W - 1, y]);
  while (pila.length) {
    const [x, y] = pila.pop();
    if (x < 0 || y < 0 || x >= W || y >= H || afuera[y][x] || celda[y][x]) continue;
    afuera[y][x] = 1;
    pila.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  const lleno = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !afuera[y][x];
  // Bordes dirigidos (sentido antihorario alrededor de lo lleno), en vértices de la cuadrícula.
  const siguiente = new Map();
  const k = (x, y) => `${x},${y}`;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!lleno(x, y)) continue;
      if (!lleno(x, y - 1)) siguiente.set(k(x, y), [x + 1, y]);
      if (!lleno(x + 1, y)) siguiente.set(k(x + 1, y), [x + 1, y + 1]);
      if (!lleno(x, y + 1)) siguiente.set(k(x + 1, y + 1), [x, y + 1]);
      if (!lleno(x - 1, y)) siguiente.set(k(x, y + 1), [x, y]);
    }
  // El anillo exterior: el que pasa por el vértice más bajo a la izquierda.
  const inicio = [...siguiente.keys()]
    .map((s) => s.split(',').map(Number))
    .sort((a, b) => a[1] - b[1] || a[0] - b[0])[0];
  const anillo = [];
  let p = inicio;
  do {
    anillo.push([minX + p[0] * PASO, minY + p[1] * PASO]);
    p = siguiente.get(k(p[0], p[1]));
    if (!p) throw new Error('borde abierto');
  } while (!(p[0] === inicio[0] && p[1] === inicio[1]) && anillo.length < 200000);
  // Un anillo cerrado se simplifica en dos mitades (desde el primer vértice hasta el más lejano y de
  // vuelta): con el primero igual al último, Douglas-Peucker no tiene recta de referencia.
  let lejos = 0;
  anillo.forEach((q, i) => {
    const d = Math.hypot(q[0] - anillo[0][0], q[1] - anillo[0][1]);
    if (d > Math.hypot(anillo[lejos][0] - anillo[0][0], anillo[lejos][1] - anillo[0][1])) lejos = i;
  });
  const simplificar = (t) => [
    ...douglasPeucker(anillo.slice(0, lejos + 1), t).slice(0, -1),
    ...douglasPeucker([...anillo.slice(lejos), anillo[0]], t).slice(0, -1),
  ];
  let tol = TOLERANCIA;
  let pol = simplificar(tol);
  while (pol.length > 280) {
    tol *= 1.25;
    pol = simplificar(tol);
  }
  pol = pol.map(([x, y]) => [Number(x.toFixed(4)), Number(y.toFixed(4))]);
  const fuera = todos.filter(([x, y]) => !dentro(x, y, pol));
  if (fuera.length) throw new Error(`${fuera.length} vértices de los municipios quedan fuera`);
  if (seCruza(pol)) throw new Error('el borde se cruza');
  return pol;
}

if (process.argv[1]?.endsWith('poligono-valencia.mjs')) {
  // «--maracay»: el de Maracay (C-ZONA-MARACAY); sin nada, el de Valencia.
  const pol = process.argv.includes('--maracay')
    ? poligonoDeMunicipios(MUNICIPIOS_MARACAY)
    : poligonoValencia();
  if (process.argv.includes('--geojson'))
    console.log(
      JSON.stringify({
        type: 'Feature',
        properties: {
          nombre: process.argv.includes('--maracay')
            ? 'Maracay y su área urbana'
            : 'Valencia y su área urbana',
        },
        geometry: { type: 'Polygon', coordinates: [[...pol, pol[0]]] },
      }),
    );
  else console.log(JSON.stringify(pol));
}

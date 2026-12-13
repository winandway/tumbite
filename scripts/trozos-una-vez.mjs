/* eslint-disable security/detect-non-literal-fs-filename -- rutas del paquete que arma este mismo guion */
// C-TROZOS-UNA-VEZ (12 dic 2026, dieta del paquete, orden de Gerencia) — todos los países.
// Cada página prearmada traía su copia entera del pie (dos versiones, una por idioma) y de la barra de
// Docs (unas veinte versiones, una por sección e idioma, con la guía abierta marcada): 13 MB de lo
// mismo repetido 759 veces, contra el tope de 112 MB del paquete, que no se sube.
// Aquí cada bloque repetido viaja UNA vez en «_trozos/<nombre>.html» y la página lleva en su lugar una
// marca «<!--divoox-trozo:nombre@posición:cambio…-->». El servidor (apps/servidor/src/trozosPagina.ts)
// la cambia por el bloque al entregar la página, con la guía activa y las secciones abiertas en su
// sitio: la persona y Google reciben los MISMOS bytes que antes. Antes de tocar una página se arma de
// nuevo con su marca y se compara con la original: si no sale idéntica, la página no se toca.
// El nombre lleva la huella del bloque: si el bloque cambia, cambia la página (y su caché).
// Uso: node scripts/trozos-una-vez.mjs <carpeta del paquete>   (antes de paginas-por-servidor.mjs)
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CARPETA_TROZOS = '_trozos';
/** Lo único que cambia de una página a otra dentro de un bloque: la guía activa y lo abierto. */
export const INSERTOS = { a: ' class="activo"', o: ' open' };
export const MARCA = /<!--divoox-trozo:([a-z]+-[0-9a-f]{12})([@\d:ao]*)-->/g;

/** Los bloques que se repiten: el pie entero y la barra de Docs entera. */
const BLOQUES = [
  { tipo: 'pie', buscar: (html) => entre(html, '<footer', '</footer>') },
  { tipo: 'barra', buscar: (html) => entre(html, '<aside class="docs-barra', '</aside>') },
];

function entre(html, abre, cierra) {
  const i = html.indexOf(abre);
  if (i === -1) return null;
  const j = html.indexOf(cierra, i);
  if (j === -1) return null;
  // Un solo bloque por página: con dos, mejor no tocarla.
  if (html.indexOf(abre, i + 1) !== -1) return null;
  return [i, j + cierra.length];
}

/** Separa un bloque en su base común y los cambios de esta página (posiciones sobre la base). */
export function separar(bloque) {
  const cambios = [];
  let base = '';
  let k = 0;
  const re = /( class="activo")|(?<=<details)( open)/g;
  for (let m = re.exec(bloque); m; m = re.exec(bloque)) {
    base += bloque.slice(k, m.index);
    cambios.push([base.length, m[1] ? 'a' : 'o']);
    k = m.index + m[0].length;
  }
  base += bloque.slice(k);
  return { base, cambios };
}

/** El bloque de una página: la base con sus cambios puestos. */
export function juntar(base, cambios) {
  let salida = '';
  let k = 0;
  for (const [pos, c] of cambios) {
    salida += base.slice(k, pos) + (c === 'a' ? INSERTOS.a : INSERTOS.o);
    k = pos;
  }
  return salida + base.slice(k);
}

export const marca = (nombre, cambios) =>
  `<!--divoox-trozo:${nombre}${cambios.map(([p, c]) => `@${p}:${c}`).join('')}-->`;

/** Cambia cada marca por su bloque (lo mismo que hace el servidor). */
export function armar(html, trozo) {
  return html.replace(MARCA, (_, nombre, resto) => {
    const cambios = [...resto.matchAll(/@(\d+):([ao])/g)].map((m) => [Number(m[1]), m[2]]);
    return juntar(trozo(nombre), cambios);
  });
}

const huella = (s) => createHash('sha256').update(s).digest('hex').slice(0, 12);

/**
 * Deja una sola copia de cada bloque repetido. `paginas` es un mapa ruta → html; devuelve las páginas
 * nuevas, los trozos (nombre → bloque) y cuántos bytes ahorra.
 */
export function compactar(paginas) {
  const usos = new Map();
  const porPagina = new Map();
  for (const [ruta, html] of paginas) {
    if (html.includes('<!--divoox-trozo:')) continue;
    const hallados = [];
    for (const { tipo, buscar } of BLOQUES) {
      const r = buscar(html);
      if (!r) continue;
      const { base, cambios } = separar(html.slice(r[0], r[1]));
      const nombre = `${tipo}-${huella(base)}`;
      hallados.push({ r, nombre, base, cambios });
      usos.set(nombre, (usos.get(nombre) ?? 0) + 1);
    }
    porPagina.set(ruta, hallados);
  }
  const trozos = new Map();
  const nuevas = new Map();
  let ahorro = 0;
  for (const [ruta, html] of paginas) {
    // Solo lo que se repite en dos páginas o más; de atrás hacia adelante para no mover posiciones.
    const hallados = (porPagina.get(ruta) ?? [])
      .filter((h) => usos.get(h.nombre) > 1)
      .sort((x, y) => y.r[0] - x.r[0]);
    if (!hallados.length) continue;
    let nueva = html;
    for (const h of hallados)
      nueva = nueva.slice(0, h.r[0]) + marca(h.nombre, h.cambios) + nueva.slice(h.r[1]);
    const bases = new Map(hallados.map((h) => [h.nombre, h.base]));
    if (armar(nueva, (n) => bases.get(n)) !== html) continue;
    for (const h of hallados) trozos.set(h.nombre, h.base);
    nuevas.set(ruta, nueva);
    ahorro += Buffer.byteLength(html) - Buffer.byteLength(nueva);
  }
  for (const b of trozos.values()) ahorro -= Buffer.byteLength(b);
  return { nuevas, trozos, ahorro };
}

function paginasDe(paquete) {
  const salida = new Map();
  const recorrer = (d) => {
    for (const n of readdirSync(d)) {
      const r = join(d, n);
      if (statSync(r).isDirectory()) recorrer(r);
      else if (n.endsWith('.html')) salida.set(r, readFileSync(r, 'utf8'));
    }
  };
  recorrer(paquete);
  return salida;
}

/** Aplica la dieta sobre la carpeta del paquete (páginas todavía en su ruta pública). */
export function trozosUnaVez(paquete) {
  const { nuevas, trozos, ahorro } = compactar(paginasDe(paquete));
  for (const [ruta, html] of nuevas) writeFileSync(ruta, html);
  if (trozos.size) mkdirSync(join(paquete, CARPETA_TROZOS), { recursive: true });
  for (const [nombre, bloque] of trozos)
    writeFileSync(join(paquete, CARPETA_TROZOS, `${nombre}.html`), bloque);
  return { paginas: nuevas.size, trozos: trozos.size, ahorro };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const paquete = process.argv[2];
  if (!paquete) {
    console.error('Uso: node scripts/trozos-una-vez.mjs <carpeta del paquete>');
    process.exit(2);
  }
  const r = trozosUnaVez(paquete);
  console.log(
    `trozos-una-vez: ${r.paginas} páginas comparten ${r.trozos} bloques (${(r.ahorro / 1048576).toFixed(2)} MB menos)`,
  );
}

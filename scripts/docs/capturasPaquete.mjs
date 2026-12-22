// C-PAQUETE-LIVIANO (22 dic 2026, orden de Gerencia) — todos los países. Qué capturas de Docs viajan
// en el paquete del sitio y cuáles viven en el almacén (C-CAPTURAS-ALMACEN).
// Las del recorrido (recorrido-*.webp, unas 800 y 25 MB) van al almacén: las guías de Docs las piden
// en su dirección de siempre, /docs/<nombre>.webp, y el servidor las sirve desde ahí. Solo se quedan
// en el paquete las que usa una página de la web fuera de Docs (portada, «Cómo funciona», Flex): esas
// las ve el candado visual, que corre con un almacén vacío, y cargan sin pasar por el servidor.
/* eslint-disable security/detect-non-literal-fs-filename -- recorre carpetas fijas del propio repositorio */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

export const RAIZ = join(import.meta.dirname, '..', '..');
export const CARPETA_PUBLICA_DOCS = join(RAIZ, 'apps', 'panel', 'public', 'docs');
export const CARPETA_ALMACEN = join(RAIZ, 'docs', 'capturas-almacen');
export const DEL_RECORRIDO = /^recorrido-[a-z0-9-]+\.webp$/;

/** Donde viven las páginas de la web que no son Docs (las guías están en sitio/docs). */
const FUENTES_WEB = [join(RAIZ, 'apps', 'panel', 'src'), join(RAIZ, 'apps', 'flex', 'src')];

function archivosDeCodigo(dir) {
  let lista = [];
  let entradas;
  try {
    entradas = readdirSync(dir);
  } catch {
    return lista;
  }
  for (const nombre of entradas) {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) lista = lista.concat(archivosDeCodigo(ruta));
    else if (/\.(tsx?|html)$/.test(nombre) && !/\.test\./.test(nombre)) lista.push(ruta);
  }
  return lista;
}

/** Las capturas de /docs/ que usa la web fuera de las guías: esas se quedan en el paquete. */
export function capturasDeLaWeb(raiz = RAIZ) {
  const usadas = new Set();
  const fuentes =
    raiz === RAIZ ? FUENTES_WEB : FUENTES_WEB.map((f) => join(raiz, relative(RAIZ, f)));
  for (const dir of fuentes)
    for (const archivo of archivosDeCodigo(dir)) {
      if (/[\\/]sitio[\\/]docs[\\/]/.test(archivo)) continue;
      for (const m of readFileSync(archivo, 'utf8').matchAll(/\/docs\/([a-z0-9-]+\.webp)/g))
        usadas.add(m[1]);
    }
  return usadas;
}

/** ¿Esta captura de Docs va al almacén en vez de al paquete? */
export function vaAlAlmacen(nombre, deLaWeb = capturasDeLaWeb()) {
  return DEL_RECORRIDO.test(nombre) && !deLaWeb.has(nombre);
}

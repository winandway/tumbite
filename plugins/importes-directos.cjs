/* global module, require, process, __dirname */
/**
 * C-PAQUETE-SIN-PIEZAS-AJENAS (30 dic 2026) — las tres apps, todos los países. El índice de
 * `@tumbite/movil` y el de `@tumbite/compartido` reexportan TODAS sus piezas: con importar una sola,
 * el empaquetador metía las demás en las tres apps (la hoja de oferta del conductor y el camión de
 * mudanza dentro de la app del pasajero). Para Apple, código que la app no usa es una función
 * escondida (2.5.19).
 *
 * Este complemento de Babel cambia, al compilar, cada importación desde el índice por la del archivo
 * que de verdad define el nombre:
 *   import { Boton, C } from '@tumbite/movil'
 *     → import { Boton } from '@tumbite/movil/src/ui'; import { C } from '@tumbite/movil/src/tokens'
 * El código fuente se escribe igual que siempre. Un nombre que el índice no exporta para la
 * compilación con un error claro: nunca vuelve en silencio al índice entero.
 */
const { existsSync, readFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const { dirname, join, relative } = require('node:path');
const { parse } = require('@babel/parser');

const PAQUETES = join(__dirname, '..', 'packages');
/** El paquete y lo que su índice hace al cargar (se conserva delante de cada importación). */
const INDICES = {
  '@tumbite/movil': { carpeta: 'movil', antes: ['fechasRapidas'] },
  '@tumbite/compartido': { carpeta: 'compartido', antes: [] },
};

function archivoDe(base) {
  for (const e of ['.ts', '.tsx', '/index.ts', '/index.tsx'])
    if (existsSync(base + e)) return base + e;
  throw new Error(`importes-directos: no encuentro ${base}`);
}

function nombresDe(nodo) {
  if (nodo.type === 'Identifier') return [nodo.name];
  if (nodo.type === 'ObjectPattern')
    return nodo.properties.flatMap((p) =>
      nombresDe(p.type === 'RestElement' ? p.argument : p.value),
    );
  if (nodo.type === 'ArrayPattern') return nodo.elements.flatMap((x) => (x ? nombresDe(x) : []));
  if (nodo.type === 'AssignmentPattern') return nombresDe(nodo.left);
  return [];
}

/** Cada nombre que exporta un archivo → [archivo que lo define, nombre allí]. */
function exportados(archivo, leidos, enCurso = new Set()) {
  if (enCurso.has(archivo)) return new Map();
  enCurso.add(archivo);
  const codigo = readFileSync(archivo, 'utf8');
  leidos.set(archivo, codigo);
  const mapa = new Map();
  const cuerpo = parse(codigo, { sourceType: 'module', plugins: ['typescript', 'jsx'] }).program
    .body;
  for (const n of cuerpo) {
    if (n.type === 'ExportAllDeclaration' && n.source.value.startsWith('.')) {
      const de = exportados(archivoDe(join(dirname(archivo), n.source.value)), leidos, enCurso);
      for (const [k, v] of de) if (k !== 'default' && !mapa.has(k)) mapa.set(k, v);
    } else if (n.type === 'ExportNamedDeclaration') {
      const d = n.declaration;
      if (d?.declarations)
        for (const x of d.declarations) for (const k of nombresDe(x.id)) mapa.set(k, [archivo, k]);
      else if (d?.id) mapa.set(d.id.name, [archivo, d.id.name]);
      for (const s of n.specifiers ?? []) {
        const k = s.exported.name ?? s.exported.value;
        // Reexportado de otro archivo del paquete: se va directo a quien lo define.
        const de =
          n.source?.value.startsWith('.') && s.type === 'ExportSpecifier'
            ? exportados(archivoDe(join(dirname(archivo), n.source.value)), leidos).get(
                s.local.name,
              )
            : null;
        mapa.set(k, de ?? [archivo, k]);
      }
    }
  }
  enCurso.delete(archivo);
  return mapa;
}

let guardado = null;
/** Los nombres de cada índice y la huella de todo lo leído (para no usar una compilación vieja). */
function mapaDeIndices() {
  if (guardado) return guardado;
  const leidos = new Map();
  const mapas = new Map();
  for (const [paquete, { carpeta }] of Object.entries(INDICES)) {
    const raiz = join(PAQUETES, carpeta, 'src');
    const mapa = new Map();
    for (const [k, [archivo, nombre]] of exportados(join(raiz, 'index.ts'), leidos))
      mapa.set(k, {
        desde: `${paquete}/src/${relative(raiz, archivo).replace(/\.tsx?$/, '')}`,
        nombre,
      });
    mapas.set(paquete, mapa);
  }
  const huella = createHash('sha256').update(readFileSync(__filename));
  for (const [paquete, mapa] of mapas)
    for (const [k, v] of mapa) huella.update(`${paquete} ${k} ${v.desde} ${v.nombre}\n`);
  guardado = { mapas, huella: huella.digest('hex') };
  return guardado;
}

function complemento({ types: t }) {
  const nombreDe = (n) => n.name ?? n.value;
  /** El archivo de un nombre, o un error que dice qué falta. */
  const buscar = (camino, paquete, nombre) => {
    const v = mapaDeIndices().mapas.get(paquete).get(nombre);
    if (!v)
      throw camino.buildCodeFrameError(
        `C-PAQUETE-SIN-PIEZAS-AJENAS: «${nombre}» no sale del índice de ${paquete}.`,
      );
    return v;
  };
  return {
    name: 'divoox-importes-directos',
    visitor: {
      Program: {
        enter(programa) {
          let cambio = false;
          const antes = new Set();
          for (const camino of programa.get('body')) {
            const n = camino.node;
            const paquete = n.source?.value;
            if (!paquete || !Object.hasOwn(INDICES, paquete)) continue;
            const deTipos = n.importKind === 'type' || n.exportKind === 'type';
            if (!deTipos) for (const a of INDICES[paquete].antes) antes.add(`${paquete}/src/${a}`);
            if (deTipos) continue;
            if (n.type === 'ExportAllDeclaration')
              throw camino.buildCodeFrameError(
                `C-PAQUETE-SIN-PIEZAS-AJENAS: «export *» de ${paquete} mete el índice entero; nombra el archivo.`,
              );
            const grupos = new Map();
            const sumar = (desde, x) => grupos.set(desde, [...(grupos.get(desde) ?? []), x]);
            if (n.type === 'ImportDeclaration') {
              for (const s of n.specifiers) {
                if (s.type !== 'ImportSpecifier')
                  throw camino.buildCodeFrameError(
                    `C-PAQUETE-SIN-PIEZAS-AJENAS: importa por su nombre lo que uses de ${paquete}.`,
                  );
                const v = buscar(camino, paquete, nombreDe(s.imported));
                const nuevo = t.importSpecifier(s.local, t.identifier(v.nombre));
                nuevo.importKind = s.importKind;
                sumar(v.desde, nuevo);
              }
              camino.replaceWithMultiple(
                [...grupos].map(([desde, l]) => t.importDeclaration(l, t.stringLiteral(desde))),
              );
            } else if (n.type === 'ExportNamedDeclaration') {
              for (const s of n.specifiers) {
                const v = buscar(camino, paquete, nombreDe(s.local));
                const nuevo = t.exportSpecifier(t.identifier(v.nombre), s.exported);
                nuevo.exportKind = s.exportKind;
                sumar(v.desde, nuevo);
              }
              camino.replaceWithMultiple(
                [...grupos].map(([desde, l]) =>
                  t.exportNamedDeclaration(null, l, t.stringLiteral(desde)),
                ),
              );
            }
            cambio = true;
          }
          if (!cambio) return;
          programa.unshiftContainer(
            'body',
            [...antes].map((x) => t.importDeclaration([], t.stringLiteral(x))),
          );
          programa.scope.crawl();
        },
      },
    },
  };
}

module.exports = complemento;
module.exports.mapaDeIndices = mapaDeIndices;
module.exports.INDICES = INDICES;

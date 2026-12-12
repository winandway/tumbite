// C-FILA-CABE (12 dic 2026, orden de Richard por Gerencia) — todos los países.
// Busca en las tres apps las filas («flexDirection: 'row'») que llevan texto y en las que NINGUNA
// pieza puede encogerse. En el celular esa fila no parte el texto: empuja lo de la derecha (el monto,
// la flecha, el botón) fuera de la pantalla. La fila queda protegida cuando al menos una pieza lleva
// `flex` o `flexShrink` (la etiqueta se parte en renglones) o cuando la fila lleva `flexWrap: 'wrap'`.
//
// Uso a mano:  node scripts/diseno/filasSinProteccion.mjs
// El candado (packages/movil/src/candadoFilaCabe.test.ts) usa `filasSinProteccion()`.
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- recorre solo las carpetas fijas de las apps de este repositorio; las claves salen de la lista CLAVES */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

export const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const CARPETAS = [
  'apps/cliente/src',
  'apps/repartidor/src',
  'apps/restaurante/src',
  'packages/movil/src',
];

function archivos(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return archivos(p);
    return /\.tsx$/.test(n) && !/\.test\.tsx$/.test(n) ? [p] : [];
  });
}

const CLAVES = ['flexDirection', 'flexWrap', 'flex', 'flexShrink', 'flexGrow'];

/** Lee de un objeto literal las claves de distribución; lo que no es literal queda como 'dinamico'. */
function leerObjeto(obj, hojas) {
  const r = {};
  for (const p of obj.properties) {
    if (ts.isSpreadAssignment(p)) {
      Object.assign(r, resolver(p.expression, hojas));
      continue;
    }
    if (!ts.isPropertyAssignment(p) || !p.name) continue;
    const clave = p.name.getText();
    if (!CLAVES.includes(clave)) continue;
    const v = p.initializer;
    if (ts.isStringLiteralLike(v)) r[clave] = v.text;
    else if (ts.isNumericLiteral(v)) r[clave] = Number(v.text);
    else r[clave] = 'dinamico';
  }
  return r;
}

/** Resuelve un `style={...}` a sus claves de distribución (une arreglos y ramas de condiciones). */
function resolver(expr, hojas) {
  if (!expr) return {};
  if (ts.isParenthesizedExpression(expr) || ts.isAsExpression(expr))
    return resolver(expr.expression, hojas);
  if (ts.isObjectLiteralExpression(expr)) return leerObjeto(expr, hojas);
  if (ts.isArrayLiteralExpression(expr))
    return Object.assign({}, ...expr.elements.map((x) => resolver(x, hojas)));
  if (ts.isConditionalExpression(expr))
    return { ...resolver(expr.whenFalse, hojas), ...resolver(expr.whenTrue, hojas) };
  if (ts.isBinaryExpression(expr)) return resolver(expr.right, hojas);
  if (ts.isArrowFunction(expr)) return ts.isBlock(expr.body) ? {} : resolver(expr.body, hojas);
  if (ts.isPropertyAccessExpression(expr)) return hojas.get(expr.getText()) ?? {};
  return {};
}

/** Las hojas de estilo `const x = StyleSheet.create({...})` de un archivo: «x.clave» → sus claves. */
function hojasDe(sf, prefijoFijo) {
  const hojas = new Map();
  const ver = (n) => {
    if (
      ts.isVariableDeclaration(n) &&
      n.initializer &&
      ts.isCallExpression(n.initializer) &&
      n.initializer.expression.getText(sf) === 'StyleSheet.create' &&
      n.initializer.arguments[0] &&
      ts.isObjectLiteralExpression(n.initializer.arguments[0])
    ) {
      const nombre = prefijoFijo ?? n.name.getText(sf);
      for (const p of n.initializer.arguments[0].properties) {
        if (ts.isPropertyAssignment(p) && ts.isObjectLiteralExpression(p.initializer))
          hojas.set(`${nombre}.${p.name.getText(sf)}`, leerObjeto(p.initializer, hojas));
      }
    }
    ts.forEachChild(n, ver);
  };
  ver(sf);
  return hojas;
}

const leer = (p) =>
  ts.createSourceFile(p, readFileSync(p, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

/** Las hojas compartidas de @tumbite/movil: `e` (ui.tsx) y `d` (diseno.tsx). */
function hojasCompartidas() {
  const h = new Map();
  for (const [archivo, nombre] of [
    ['packages/movil/src/ui.tsx', 'e'],
    ['packages/movil/src/diseno.tsx', 'd'],
  ]) {
    for (const [k, v] of hojasDe(leer(join(RAIZ, archivo)), nombre)) h.set(k, v);
  }
  return h;
}

const estiloDe = (el, hojas) => {
  const attrs = (ts.isJsxElement(el) ? el.openingElement : el).attributes.properties;
  const a = attrs.find((x) => ts.isJsxAttribute(x) && x.name.getText() === 'style');
  if (!a || !a.initializer || !ts.isJsxExpression(a.initializer)) return {};
  return resolver(a.initializer.expression, hojas);
};
const etiquetaDe = (el) => (ts.isJsxElement(el) ? el.openingElement : el).tagName.getText();

/** Los hijos directos de una fila, abriendo condiciones, `&&`, fragmentos y `.map(...)`. */
function hijosDirectos(nodo, salida = []) {
  const abrir = (x) => {
    if (!x) return;
    if (ts.isJsxElement(x) || ts.isJsxSelfClosingElement(x)) salida.push(x);
    else if (ts.isJsxFragment(x)) x.children.forEach(abrir);
    else if (ts.isJsxExpression(x)) abrir(x.expression);
    else if (ts.isParenthesizedExpression(x)) abrir(x.expression);
    else if (ts.isConditionalExpression(x)) {
      abrir(x.whenTrue);
      abrir(x.whenFalse);
    } else if (ts.isBinaryExpression(x)) abrir(x.right);
    else if (ts.isCallExpression(x)) {
      // `lista.map((x) => <Algo />)`: cuenta como dos piezas iguales.
      const f = x.arguments[0];
      if (f && (ts.isArrowFunction(f) || ts.isFunctionExpression(f)) && !ts.isBlock(f.body)) {
        abrir(f.body);
        abrir(f.body);
      }
    } else if (ts.isJsxText(x) && x.text.trim()) salida.push(x);
  };
  nodo.children.forEach(abrir);
  return salida;
}

const seEncoge = (s) =>
  (s.flex !== undefined && s.flex !== 0) || (s.flexShrink !== undefined && s.flexShrink !== 0);

/** ¿Esta pieza lleva texto adentro? (un `Text` suyo o de sus hijos). */
function llevaTexto(el) {
  if (ts.isJsxText(el)) return true;
  if (etiquetaDe(el) === 'Text') return true;
  let si = false;
  const ver = (n) => {
    if (si) return;
    if ((ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n)) && etiquetaDe(n) === 'Text')
      si = true;
    else ts.forEachChild(n, ver);
  };
  if (ts.isJsxElement(el)) el.children.forEach(ver);
  return si;
}

/**
 * Devuelve las filas sin protección: `{ archivo, linea, texto }`.
 * `fuentes` permite al candado pasar un archivo de mentira para verse en rojo.
 */
export { llevaTexto, etiquetaDe };
export function filasSinProteccion(fuentes) {
  const compartidas = hojasCompartidas();
  const lista =
    fuentes ??
    CARPETAS.flatMap((c) => archivos(join(RAIZ, c))).map((p) => ({
      archivo: relative(RAIZ, p),
      codigo: readFileSync(p, 'utf8'),
    }));
  const malas = [];
  for (const { archivo, codigo } of lista) {
    const sf = ts.createSourceFile(
      archivo,
      codigo,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const hojas = new Map([...compartidas, ...hojasDe(sf)]);
    const ver = (n) => {
      if (ts.isJsxElement(n)) {
        const s = estiloDe(n, hojas);
        if (s.flexDirection === 'row' && s.flexWrap !== 'wrap' && etiquetaDe(n) !== 'ScrollView') {
          const hijos = hijosDirectos(n);
          if (
            hijos.length >= 2 &&
            hijos.some(llevaTexto) &&
            !hijos.some((h) => !ts.isJsxText(h) && seEncoge(estiloDe(h, hojas)))
          ) {
            const { line } = sf.getLineAndCharacterOfPosition(n.getStart(sf));
            malas.push({
              archivo,
              linea: line + 1,
              texto: hijos.map((h) => (ts.isJsxText(h) ? 'texto' : etiquetaDe(h))).join(' + '),
              // Para herramientas de arreglo: los nodos de la fila (no se usan en el candado).
              nodos: { fila: n, hijos, sf },
            });
          }
        }
      }
      ts.forEachChild(n, ver);
    };
    ver(sf);
  }
  return malas;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const malas = filasSinProteccion();
  for (const m of malas) console.log(`${m.archivo}:${m.linea}  ${m.texto}`);
  console.log(`\n${malas.length} filas sin protección`);
  process.exitCode = malas.length ? 1 : 0;
}

/**
 * C-PAQUETE-SIN-PIEZAS-AJENAS (30 dic 2026) — la app de clientes de iPhone, todos los países. La
 * variante «viajes» comparte archivos con la completa (pedir, ver el viaje, los textos). Lo que en esos
 * archivos es de envíos, carga, motocarro o tarjetas de regalo va detrás de `SOLO_VIAJES`, y aquí se
 * quita DE VERDAD al compilar. No queda apagado: no entra al paquete.
 *
 *   1. `SOLO_VIAJES` se vuelve `true` y las ramas que ya no se pueden dar se borran.
 *   2. Se sigue, desde las pantallas de `src/app-viajes`, qué nombres usa cada archivo. Lo que nadie
 *      usa (una función, un texto, un dibujo importado) se borra, en la app y en `packages/`.
 *
 * Es igual para toda persona y todo aparato: se decide al compilar. La completa (Android y la web), el
 * Driver y el Merchant no pasan por aquí.
 */
const { existsSync, readFileSync, readdirSync, statSync } = require('node:fs');
const { createHash } = require('node:crypto');
const { dirname, join } = require('node:path');
const { parse } = require('@babel/parser');
const { default: traverse } = require('@babel/traverse');
const t = require('@babel/types');
const { INDICES, mapaDeIndices } = require('./importes-directos.cjs');

const RAIZ = join(__dirname, '..');
const ENTRADA = join(RAIZ, 'apps', 'cliente', 'src', 'app-viajes');
const BANDERA = 'SOLO_VIAJES';

const leer = (codigo) => parse(codigo, { sourceType: 'module', plugins: ['typescript', 'jsx'] });

/** El archivo de una importación (null: una biblioteca, una imagen o un archivo que no es código). */
function resolver(desde, modulo, plataforma) {
  let base;
  if (modulo.startsWith('.')) base = join(dirname(desde), modulo);
  else {
    const p = Object.keys(INDICES).find((x) => modulo.startsWith(`${x}/src/`));
    if (!p) return null;
    base = join(RAIZ, 'packages', INDICES[p].carpeta, 'src', modulo.slice(`${p}/src/`.length));
  }
  if (/\.(png|webp|jpe?g|json|mp4|wav|ttf)$/.test(base)) return null;
  for (const e of [`.${plataforma}`, '.native', ''])
    for (const x of ['.tsx', '.ts']) if (existsSync(base + e + x)) return base + e + x;
  if (existsSync(base) && statSync(base).isFile()) return base;
  throw new Error(`poda-variante: no encuentro «${modulo}» (desde ${desde})`);
}

/** Vuelve `true` la bandera y borra las ramas que ya no se pueden dar. Dice si cambió algo. */
function plegar(programa) {
  let hay = false;
  for (const n of programa.get('body')) {
    if (!n.isImportDeclaration()) continue;
    for (const s of n.get('specifiers')) {
      if (!s.isImportSpecifier() || (s.node.imported.name ?? s.node.imported.value) !== BANDERA)
        continue;
      for (const r of programa.scope.getBinding(s.node.local.name)?.referencePaths ?? []) {
        if (r.parentPath.isObjectProperty({ shorthand: true })) r.parentPath.node.shorthand = false;
        r.replaceWith(t.booleanLiteral(true));
        hay = true;
      }
      s.remove();
    }
  }
  if (!hay) return false;
  // Un `const` que quedó en verdadero o falso puede decidir otra rama: se repite hasta que no cambie.
  for (let cambio = true; cambio;) {
    cambio = false;
    programa.scope.crawl();
    programa.traverse({
      ConditionalExpression(c) {
        const v = c.get('test').evaluate();
        if (!v.confident) return;
        c.replaceWith(v.value ? c.node.consequent : c.node.alternate);
        cambio = true;
      },
      IfStatement(c) {
        const v = c.get('test').evaluate();
        if (!v.confident) return;
        if (v.value) c.replaceWith(c.node.consequent);
        else if (c.node.alternate) c.replaceWith(c.node.alternate);
        else c.remove();
        cambio = true;
      },
      LogicalExpression(c) {
        if (c.node.operator === '??') return;
        const v = c.get('left').evaluate();
        if (!v.confident) return;
        const izquierda = c.node.operator === '&&' ? !v.value : Boolean(v.value);
        // Lo que decide se queda como su valor (`false`), no como la cuenta que lo dio.
        c.replaceWith(
          !izquierda
            ? c.node.right
            : typeof v.value === 'boolean'
              ? t.booleanLiteral(v.value)
              : c.node.left,
        );
        cambio = true;
      },
      // `...(true ? {} : TEXTOS)` ya plegado: no deja rastro.
      SpreadElement(c) {
        let a = c.node.argument;
        while (a.type.startsWith('TS') && a.expression) a = a.expression;
        if (
          a.type === 'ObjectExpression' &&
          !a.properties.length &&
          c.parentPath.isObjectExpression()
        )
          c.remove();
      },
      // Dentro de una función: lo que nadie nombra y no hace nada al crearse.
      VariableDeclarator(c) {
        if (c.node.id.type !== 'Identifier' || !c.node.init || c.parentPath.parentPath.isProgram())
          return;
        if (c.parentPath.parentPath.isExportNamedDeclaration()) return;
        const b = c.scope.getBinding(c.node.id.name);
        if (!b || b.referenced || b.constantViolations.length) return;
        const i = c.get('init');
        if (i.isFunction() || i.isPure() || i.isIdentifier() || esMemoria(i.node)) {
          c.remove();
          cambio = true;
        }
      },
      FunctionDeclaration(c) {
        if (c.parentPath.isProgram() || c.parentPath.isExportDeclaration() || !c.node.id) return;
        const b = c.parentPath.scope.getBinding(c.node.id.name);
        if (b && !b.referenced) {
          c.remove();
          cambio = true;
        }
      },
    });
  }
  return true;
}
const esMemoria = (n) =>
  n.type === 'CallExpression' && ['useMemo', 'useCallback'].includes(n.callee.name);

/** Los nombres que menciona un trozo de código (sin los de tipos, que no llegan al paquete). */
function menciona(nodo, a = new Set()) {
  if (!nodo || typeof nodo.type !== 'string') return a;
  if (nodo.type === 'Identifier' || nodo.type === 'JSXIdentifier') a.add(nodo.name);
  const conValor = ['TSAsExpression', 'TSNonNullExpression', 'TSSatisfiesExpression'];
  if (nodo.type.startsWith('TS') && !nodo.type.startsWith('TSEnum')) {
    if (conValor.includes(nodo.type)) menciona(nodo.expression, a);
    return a;
  }
  for (const k of t.VISITOR_KEYS[nodo.type] ?? []) {
    if (k === 'property' && !nodo.computed && /MemberExpression$/.test(nodo.type)) continue;
    if (k === 'key' && !nodo.computed) continue;
    const v = nodo[k];
    for (const x of Array.isArray(v) ? v : [v]) if (x) menciona(x, a);
  }
  return a;
}

/** Los nombres que declara (de una función, el suyo; no los de sus parámetros). */
const nombresDe = (n) =>
  // Babel no cuenta el `enum` entre lo que se declara, y sin esto se borraba aunque estuviera en uso.
  n.type === 'TSEnumDeclaration'
    ? [n.id.name]
    : Object.keys(t.getBindingIdentifiers(n, false, true));
const deTipo = (n) =>
  n.importKind === 'type' || n.exportKind === 'type' || n.importKind === 'typeof';
const esDeTipos = (n) =>
  /^(TS(?!Enum)|Declare)/.test(n.type) ||
  Boolean(n.declare) ||
  (n.type === 'ExportNamedDeclaration' &&
    (deTipo(n) || Boolean(n.declaration && esDeTipos(n.declaration))));

/** Lo que un archivo declara, importa y exporta, ya plegado. */
function ficha(archivo) {
  const ast = leer(readFileSync(archivo, 'utf8'));
  traverse(ast, {
    Program(p) {
      plegar(p);
      p.stop();
    },
  });
  const f = { local: new Map(), importa: new Map(), exporta: new Map(), siempre: [], carga: [] };
  const declarar = (d) => {
    if (d.type === 'VariableDeclaration')
      for (const x of d.declarations) {
        const usa = menciona(x.init, menciona(x.id));
        for (const k of nombresDe(x.id)) f.local.set(k, usa);
      }
    else if (d.id) f.local.set(d.id.name, menciona(d));
  };
  for (const n of ast.program.body) {
    if (esDeTipos(n) || deTipo(n)) continue;
    const de = n.source?.value;
    if (n.type === 'ImportDeclaration') {
      if (!n.specifiers.length) f.carga.push(de);
      for (const s of n.specifiers) {
        if (deTipo(s)) continue;
        const nombre =
          s.type === 'ImportSpecifier'
            ? (s.imported.name ?? s.imported.value)
            : s.type === 'ImportDefaultSpecifier'
              ? 'default'
              : '*';
        f.importa.set(s.local.name, { de, nombre });
      }
    } else if (n.type === 'ExportNamedDeclaration') {
      if (n.declaration) {
        declarar(n.declaration);
        for (const k of nombresDe(n.declaration)) f.exporta.set(k, { local: k });
      }
      for (const s of n.specifiers) {
        if (deTipo(s)) continue;
        const como = s.exported.name ?? s.exported.value;
        const local = s.local?.name ?? s.local?.value;
        f.exporta.set(como, de ? { de, nombre: local ?? '*' } : { local });
      }
    } else if (n.type === 'ExportDefaultDeclaration') {
      const usa = menciona(n.declaration);
      f.local.set('*default*', usa);
      if (n.declaration.id) f.local.set(n.declaration.id.name, usa);
      f.exporta.set('default', { local: '*default*' });
    } else if (n.type === 'ExportAllDeclaration') f.exporta.set('*', { de, nombre: '*' });
    else if (/^(Variable|Function|Class)Declaration$|^TSEnumDeclaration$/.test(n.type)) declarar(n);
    else f.siempre.push(menciona(n));
  }
  return f;
}

const analisis = new Map();
/**
 * Qué archivos viajan y qué nombres de cada uno se usan. `vivos`: archivo → nombres de primer nivel que
 * se quedan. `huella`: para que el empaquetador no reutilice una poda vieja.
 */
function analizar(plataforma = 'ios') {
  if (analisis.has(plataforma)) return analisis.get(plataforma);
  const fichas = new Map();
  const vivos = new Map();
  const { mapas } = mapaDeIndices();
  const abrir = (archivo) => {
    if (fichas.has(archivo)) return fichas.get(archivo);
    const f = ficha(archivo);
    fichas.set(archivo, f);
    vivos.set(archivo, new Set());
    for (const usa of f.siempre) for (const k of usa) local(archivo, k);
    for (const de of f.carga) seguir(archivo, de, null);
    return f;
  };
  /** Un nombre de otro archivo (null: solo se carga). */
  const seguir = (desde, modulo, nombre) => {
    if (Object.hasOwn(INDICES, modulo)) {
      if (nombre === null) return;
      const v = mapas.get(modulo).get(nombre);
      if (!v) throw new Error(`poda-variante: «${nombre}» no sale de ${modulo} (${desde})`);
      seguir(desde, v.desde, v.nombre);
      return;
    }
    const archivo = resolver(desde, modulo, plataforma);
    if (!archivo) return;
    const f = abrir(archivo);
    if (nombre === null) return;
    if (nombre === '*') {
      for (const k of f.exporta.keys()) if (k !== '*') seguir(desde, modulo, k);
      if (f.exporta.has('*')) seguir(archivo, f.exporta.get('*').de, '*');
      return;
    }
    const x = f.exporta.get(nombre);
    if (!x) {
      if (f.exporta.has('*')) seguir(archivo, f.exporta.get('*').de, nombre);
      else throw new Error(`poda-variante: ${archivo} no exporta «${nombre}» (lo pide ${desde})`);
      return;
    }
    if (vivos.get(archivo).has(`→${nombre}`)) return;
    vivos.get(archivo).add(`→${nombre}`);
    if (x.de) seguir(archivo, x.de, x.nombre);
    else local(archivo, x.local);
  };
  /** Un nombre de primer nivel de este archivo: se queda él y todo lo que menciona. */
  const local = (archivo, nombre) => {
    const f = fichas.get(archivo);
    if (vivos.get(archivo).has(nombre)) return;
    const i = f.importa.get(nombre);
    if (!i && !f.local.has(nombre)) return;
    vivos.get(archivo).add(nombre);
    if (i) seguir(archivo, i.de, i.nombre);
    else for (const k of f.local.get(nombre)) local(archivo, k);
  };
  for (const e of readdirSync(ENTRADA)
    .filter((x) => /(?<!\.test)\.tsx?$/.test(x))
    .sort()) {
    const archivo = join(ENTRADA, e);
    abrir(archivo);
    seguir(archivo, `./${e}`, '*');
  }
  const huella = createHash('sha256').update(readFileSync(__filename));
  for (const a of [...vivos.keys()].sort())
    huella.update(`${a.slice(RAIZ.length)} ${[...vivos.get(a)].sort().join(' ')}\n`);
  const r = { vivos, huella: huella.digest('hex') };
  analisis.set(plataforma, r);
  return r;
}

/**
 * Borra de un archivo lo que nadie usa en la variante. Si algo de lo que queda nombra una pieza
 * borrada, la compilación se para: ese archivo reventaría al abrirse en el teléfono.
 */
function podar(programa, vivos) {
  const declara = () => programa.node.body.flatMap((n) => nombresDe(n.declaration ?? n));
  const antes = declara();
  const sobra = (k) => !vivos.has(k);
  const limpiar = (d) => {
    if (d.isVariableDeclaration()) {
      for (const x of d.get('declarations')) if (nombresDe(x.node.id).every(sobra)) x.remove();
    } else if (d.node?.id && !esDeTipos(d.node) && sobra(d.node.id.name)) d.remove();
  };
  for (const n of programa.get('body')) {
    if (!n.node || esDeTipos(n.node) || deTipo(n.node)) continue;
    if (n.isImportDeclaration()) {
      if (!n.node.specifiers.length) continue;
      n.node.specifiers = n.node.specifiers.filter((s) => deTipo(s) || vivos.has(s.local.name));
      if (!n.node.specifiers.length) n.remove();
    } else if (n.isExportNamedDeclaration()) {
      if (n.node.declaration) {
        const d = n.get('declaration');
        const nombres = nombresDe(d.node);
        if (nombres.every(sobra)) n.remove();
        else limpiar(d);
      } else {
        n.node.specifiers = n.node.specifiers.filter(
          (s) => deTipo(s) || vivos.has(`→${s.exported.name ?? s.exported.value}`),
        );
        if (!n.node.specifiers.length) n.remove();
      }
    } else if (n.isExportDefaultDeclaration()) {
      if (vivos.has('→default')) continue;
      // Nadie pide el de por defecto: si es una función con nombre que el archivo usa, queda ella sola.
      const d = n.node.declaration;
      if (d.id && vivos.has(d.id.name)) n.replaceWith(d);
      else n.remove();
    } else if (/^(Variable|Function|Class)Declaration$|^TSEnumDeclaration$/.test(n.node.type))
      limpiar(n);
  }
  programa.scope.crawl();
  const quedan = new Set(declara());
  const borrados = new Set(antes.filter((k) => !quedan.has(k)));
  const rotos = new Set();
  const revisar = (c) => {
    const k = c.node.name;
    if (borrados.has(k) && c.isReferenced() && !c.scope.hasBinding(k, true)) rotos.add(k);
  };
  programa.traverse({
    TSType: (c) => c.skip(),
    TSTypeAnnotation: (c) => c.skip(),
    TSTypeParameterInstantiation: (c) => c.skip(),
    TSTypeAliasDeclaration: (c) => c.skip(),
    TSInterfaceDeclaration: (c) => c.skip(),
    Identifier: revisar,
    JSXIdentifier: revisar,
  });
  if (rotos.size)
    throw new Error(
      `poda-variante (C-PAQUETE-SIN-PIEZAS-AJENAS): se borró algo que todavía se usa: ${[...rotos].join(', ')}`,
    );
}

/** El complemento de Babel. Va ANTES de `importes-directos`. */
function complemento() {
  return {
    name: 'divoox-poda-variante',
    visitor: {
      Program: {
        enter(programa, estado) {
          const archivo = estado.file.opts.filename;
          if (!archivo || archivo.includes('node_modules')) return;
          plegar(programa);
          const quien = estado.file.opts.caller ?? {};
          // Al desarrollar, los archivos cambian sin reiniciar: se pliega, pero no se poda.
          if (!quien.isDev) {
            const v = analizar(quien.platform ?? 'ios').vivos.get(archivo);
            if (v) podar(programa, v);
          }
          programa.scope.crawl();
        },
      },
    },
  };
}

module.exports = complemento;
Object.assign(module.exports, { analizar, plegar, podar, leer });

// @vitest-environment node
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * C-FLEX-IDIOMA-CHINO (22 dic 2026, Richard por Gerencia): el panel de empresas de Divoox Flex lleva un
 * tercer idioma, el chino mandarín simplificado, porque el primer cliente es una importadora de China.
 *
 * El barrido: TODO diccionario de textos de apps/flex (los `TEXTOS_…` exportados) trae `zh` con las
 * mismas llaves que `es`, sin vacíos y con letras chinas. Y en el código no queda ninguna comparación
 * `idioma === 'en'` ni `enIdioma(` de dos idiomas: con el chino caerían en el español sin avisar.
 */
const RAIZ = fileURLToPath(new URL('.', import.meta.url));
const CJK = /[\u3400-\u9fff]/;
/** Llaves que guardan un código, no un texto para leer (el idioma del formato del dinero). */
const CODIGOS = new Set(['idiomaMonto']);

function fuentes(dir = RAIZ): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const ruta = join(dir, e.name);
    if (e.isDirectory()) return fuentes(ruta);
    return /\.tsx?$/.test(e.name) && !/\.test\.|\.d\.ts$/.test(e.name) ? [ruta] : [];
  });
}

/** Lo que devuelve un texto que es función, con argumentos de muestra (números o palabras). */
function probar(f: (...a: unknown[]) => unknown): unknown {
  for (const args of [
    [2, 3, 4, 5],
    ['Ana', 'B', 'C', 'D'],
    [2, 'B', 'C', 'D'],
    ['Ana', 2, 3, 4],
  ])
    try {
      const r = f(...args);
      if (typeof r === 'string') return r;
    } catch {
      // Con otros argumentos de muestra.
    }
  return undefined;
}

type Fallo = string;
function comparar(es: unknown, en: unknown, zh: unknown, ruta: string, fallos: Fallo[]) {
  const clave = ruta.split('.').at(-1) ?? '';
  if (typeof es === 'function') {
    if (typeof zh !== 'function') return void fallos.push(`${ruta}: falta la función en zh`);
    return comparar(
      probar(es as never),
      typeof en === 'function' ? probar(en as never) : en,
      probar(zh as never),
      ruta,
      fallos,
    );
  }
  if (typeof es === 'string') {
    if (typeof zh !== 'string') return void fallos.push(`${ruta}: falta en zh`);
    if (CODIGOS.has(clave)) return;
    if (!zh.trim()) {
      if (es.trim()) fallos.push(`${ruta}: vacío en zh`);
      return;
    }
    // Lo que es igual en los tres idiomas (una marca, «CSV», «PDF») o solo signos («/») no lleva chino.
    if (!CJK.test(zh) && !(zh === en && en === es) && /\p{L}/u.test(zh))
      fallos.push(`${ruta}: sin letras chinas («${zh}»)`);
    return;
  }
  if (es && typeof es === 'object') {
    if (!zh || typeof zh !== 'object') return void fallos.push(`${ruta}: falta el objeto en zh`);
    const llavesEs = Object.keys(es).sort();
    const llavesZh = Object.keys(zh).sort();
    if (llavesEs.join('|') !== llavesZh.join('|'))
      fallos.push(
        `${ruta}: llaves distintas (faltan: ${llavesEs.filter((k) => !llavesZh.includes(k)).join(', ') || '-'}; sobran: ${llavesZh.filter((k) => !llavesEs.includes(k)).join(', ') || '-'})`,
      );
    const mapaEn = new Map(Object.entries((en ?? {}) as object));
    const mapaZh = new Map(Object.entries(zh));
    for (const [k, v] of Object.entries(es))
      comparar(v, mapaEn.get(k), mapaZh.get(k), `${ruta}.${k}`, fallos);
  }
}

describe('C-FLEX-IDIOMA-CHINO: cada texto del panel de empresas también en chino', () => {
  it('cada diccionario TEXTOS_ de apps/flex trae zh completo, con las llaves de es', async () => {
    const fallos: Fallo[] = [];
    let diccionarios = 0;
    for (const archivo of fuentes()) {
      if (/main\.tsx$/.test(archivo)) continue; // Dibuja la página al importarse.
      const modulo = (await import(/* @vite-ignore */ archivo)) as Record<string, unknown>;
      for (const [nombre, valor] of Object.entries(modulo)) {
        if (!nombre.startsWith('TEXTOS_') || !valor || typeof valor !== 'object') continue;
        const d = valor as { es?: unknown; en?: unknown; zh?: unknown };
        if (!d.es || !d.en) continue;
        diccionarios += 1;
        comparar(d.es, d.en, d.zh, `${relative(RAIZ, archivo)}:${nombre}`, fallos);
      }
    }
    expect(fallos).toEqual([]);
    // TEXTOS_FLEX y los de cada pantalla: si alguno deja de exportarse, el barrido no lo vería.
    expect(diccionarios).toBeGreaterThanOrEqual(15);
  });

  it('cada color de los grupos de clasificar tiene su nombre en chino', async () => {
    const { COLORES_GRUPO } = await import('@tumbite/compartido');
    const { TEXTOS_CLASIFICAR } = await import('./pantallas/Clasificar');
    for (const c of COLORES_GRUPO) expect(TEXTOS_CLASIFICAR.zh.color(c), c).toMatch(CJK);
  });

  it('todo diccionario con es y en se exporta como TEXTOS_… (para que el barrido lo vea)', () => {
    const escondidos: string[] = [];
    for (const archivo of fuentes()) {
      const fuente = readFileSync(archivo, 'utf8');
      const lineas = fuente.split('\n');
      // Un `const X = {` (con o sin tipo) cuya línea siguiente abre `es: {` es un diccionario.
      for (const [n, linea] of lineas.entries()) {
        if (!/^\s*es: \{/.test(lineas[n + 1] ?? '')) continue;
        const nombre = /^(export )?const (\w+)/.exec(linea);
        if (nombre && !(nombre[1] && nombre[2]?.startsWith('TEXTOS_')))
          escondidos.push(`${relative(RAIZ, archivo)}: ${nombre[2]}`);
      }
    }
    expect(escondidos).toEqual([]);
  });

  it('ninguna comparación de dos idiomas: con el chino caería en el español', () => {
    const malos: string[] = [];
    for (const archivo of fuentes()) {
      for (const [n, linea] of readFileSync(archivo, 'utf8').split('\n').entries())
        if (
          /\bidioma\w*\s*[!=]==?\s*['"](en|es)['"]|['"](en|es)['"]\s*[!=]==?\s*\w*\.?idioma/i.test(
            linea,
          ) ||
          /\benIdioma\(/.test(linea)
        )
          malos.push(`${relative(RAIZ, archivo)}:${n + 1}: ${linea.trim()}`);
    }
    expect(malos).toEqual([]);
  });
});

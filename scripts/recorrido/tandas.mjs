// C-RECORRIDO-TANDAS (16 nov 2026; rehecho el 26 dic 2026): el recorrido completo corre en varias tandas en
// paralelo, una máquina cada una con su propia base. TODO se reparte solo, por los segundos medidos en la
// nube (tiempos-tandas.json): lo más largo va siempre a la tanda más liviana. No hay listas a mano: una
// prueba nueva entra sola, con PESO_SIN_MEDIR hasta que se mida.
//
// Uso: node scripts/recorrido/tandas.mjs <n>       → lo que recibe Playwright para esa tanda
//      node scripts/recorrido/tandas.mjs resumen   → cuánto debería tardar cada una y qué lleva
// Refrescar la medición: node scripts/recorrido/medir-tandas.mjs <corrida verde> [otra corrida…]
// Cambiar el número: NUMERO_DE_TANDAS y la lista «tanda» de .github/workflows/verify.yml, juntos.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const carpeta = join(import.meta.dirname, '..', '..', 'e2e', 'recorrido');

export const NUMERO_DE_TANDAS = 7;
/** Lo más que puede sumar de pruebas una tanda (10 min). Preparar y compilar va aparte (~2,5 min). */
export const MARGEN_SEGUNDOS = 600;
/**
 * Archivos cuyas pruebas se reparten por idioma: el pedido de punta a punta tarda ~5 min en CADA idioma y,
 * junto, ya pasaba de los 10. La mitad «en» lleva todo menos la prueba «es», y al revés: otra prueba
 * en ese archivo correría en las dos, así que va en su propio archivo (lo exige recorridoTandas.test.ts).
 * Los puntos evitan comillas en la consola.
 */
export const PARTIDOS = new Map([
  [
    'recorrido.spec.ts',
    new Map([
      ['en', 'recorrido.completo.de.un.pedido..es.'],
      ['es', 'recorrido.completo.de.un.pedido..en.'],
    ]),
  ],
]);

export function archivosDeRecorrido() {
  return readdirSync(carpeta)
    .filter((f) => f.endsWith('.spec.ts'))
    .sort();
}

/**
 * Títulos de las pruebas de un archivo partido que correrían en más de una mitad: todas menos la que se
 * reparte por idioma. Tiene que salir vacío. `fuente`: el texto del archivo. Pura.
 */
export function pruebasRepetidas(fuente, repartida) {
  const titulos = [...fuente.matchAll(/\btest([.\w]*)\(\s*(['"`])/g)]
    .filter((m) => m[1] !== '.step')
    .map((m) => {
      const desde = m.index + m[0].length;
      return fuente.slice(desde, fuente.indexOf(m[2], desde));
    });
  return titulos.filter((t, i) => t !== repartida || titulos.indexOf(t) !== i);
}

/** Lo que se reparte: el archivo, o «archivo#idioma» si está partido. */
export function unidadesDe(archivos) {
  return archivos.flatMap((f) =>
    PARTIDOS.has(f) ? [...PARTIDOS.get(f).keys()].map((i) => `${f}#${i}`) : [f],
  );
}

/** La unidad a la que pertenece una prueba que corrió (por su archivo y su título). */
export function unidadDe(archivo, titulo) {
  const idioma = PARTIDOS.has(archivo) && /\((\w+)\)\s*$/.exec(titulo)?.[1];
  return idioma && PARTIDOS.get(archivo).has(idioma) ? `${archivo}#${idioma}` : archivo;
}

export const TIEMPOS = JSON.parse(
  readFileSync(join(import.meta.dirname, 'tiempos-tandas.json'), 'utf8'),
);
const medidos = new Map(Object.entries(TIEMPOS.segundos));
/** Una prueba nueva pesa, hasta que se mida, el promedio de las que corren aquí (las que solo corren en
 *  el sitio de pruebas se saltan y miden 1). Antes pesaba 6 s fijos aunque tardara 20 o 40. */
const queCorren = [...medidos.values()].filter((s) => s > 1);
export const PESO_SIN_MEDIR = Math.ceil(queCorren.reduce((a, b) => a + b, 0) / queCorren.length);
export const pesoDe = (unidad) => medidos.get(unidad) ?? PESO_SIN_MEDIR;
export const sinMedir = (unidades) => unidades.filter((u) => !medidos.has(u));

/** Reparte por peso: la más larga va a la tanda más liviana. Siempre igual para lo mismo. Pura. */
export function repartir(unidades, peso, cuantas) {
  const tandas = Array.from({ length: cuantas }, () => ({ unidades: [], suma: 0 }));
  const orden = [...unidades].sort((a, b) => peso(b) - peso(a) || a.localeCompare(b));
  for (const u of orden) {
    const destino = tandas.reduce((menor, t) => (t.suma < menor.suma ? t : menor));
    destino.unidades.push(u);
    destino.suma += peso(u);
  }
  return tandas.map((t) => t.unidades.sort());
}

/** Las tandas que, con esos tiempos, suman más que el margen. Pura. */
export function tandasPasadas(tandas, peso, margen = MARGEN_SEGUNDOS) {
  return tandas
    .map((unidades, i) => ({ tanda: i + 1, segundos: unidades.reduce((s, u) => s + peso(u), 0) }))
    .filter((t) => t.segundos > margen);
}

export const reparto = () => repartir(unidadesDe(archivosDeRecorrido()), pesoDe, NUMERO_DE_TANDAS);

export function tanda(n) {
  if (!Number.isInteger(n) || n < 1 || n > NUMERO_DE_TANDAS)
    throw new Error(`recorrido: tanda no válida: ${n}`);
  return reparto()[n - 1];
}

/** Lo que recibe Playwright: los archivos y, si lleva solo un idioma de uno partido, lo que deja fuera. */
export function argumentos(unidades) {
  const partes = new Map();
  for (const u of unidades) {
    const [archivo, idioma] = u.split('#');
    partes.set(archivo, [...(partes.get(archivo) ?? []), ...(idioma ? [idioma] : [])]);
  }
  const fuera = [...partes].flatMap(([archivo, idiomas]) =>
    idiomas.length === 1 ? [PARTIDOS.get(archivo).get(idiomas[0])] : [],
  );
  return [
    ...[...partes.keys()].map((f) => `e2e/recorrido/${f}`),
    // Playwright solo toma un «--grep-invert»: con dos archivos partidos habría que unirlos.
    ...fuera.flatMap((f) => ['--grep-invert', f]),
  ];
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const suma = (us) => us.reduce((s, u) => s + pesoDe(u), 0);
  if (process.argv[2] === 'resumen') {
    reparto().forEach((us, i) => console.log(`tanda ${i + 1}: ${suma(us)} s · ${us.join(' ')}`));
  } else {
    const n = Number(process.argv[2]);
    const us = tanda(n);
    // Por la salida de errores: la normal es solo lo que recibe Playwright.
    const nuevas = sinMedir(us);
    console.error(
      `tanda ${n}: ${suma(us)} s de pruebas esperados (margen ${MARGEN_SEGUNDOS} s)` +
        (nuevas.length ? `; sin medir: ${nuevas.join(', ')}` : ''),
    );
    console.log(argumentos(us).join(' '));
  }
}

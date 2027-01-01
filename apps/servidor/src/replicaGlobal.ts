import {
  CONFIG_GLOBAL,
  TABLAS_GLOBALES,
  escribirFilas,
  leerTablas,
  ordenDeCopia,
  quitarFilas,
} from './mudanza';

/**
 * C-BASE-POR-PAIS fase 3 (15 dic 2026) — Venezuela. Lo que es de toda la plataforma (catálogos y la
 * configuración por zona que decide el equipo) MANDA la central: cada estado tiene una copia exacta
 * que se pone al día en cada vuelta de su reloj. Solo escribe si algo cambió (compara una huella de
 * cada tabla; nada se escribe por mirar). Lo que un estado tenga de más en esas tablas se quita: la
 * configuración se edita en la central, nunca en un estado.
 */
const ultimaHuella = new WeakMap<D1Database, string>();

/** Lo global de la central, leído una vez (sirve para poner al día a todos los estados de la vuelta). */
export async function fotoDeLoGlobal(central: D1Database) {
  const enCentral = await leerTablas(central);
  // En el orden de sus llaves (las zonas antes que sus tarifas).
  const tablas = ordenDeCopia(enCentral).filter((t) => TABLAS_GLOBALES.includes(t));
  const config = await central
    .prepare('SELECT clave, valor FROM config ORDER BY clave')
    .all<{ clave: string; valor: string }>();
  const globales = config.results.filter((c) => CONFIG_GLOBAL.some((r) => r.test(c.clave)));
  const filas = await Promise.all(
    tablas.map((t) => central.prepare(`SELECT * FROM "${t}"`).all<Record<string, unknown>>()),
  );
  const filasDe = new Map(tablas.map((t, i) => [t, filas.at(i)?.results ?? []]));
  // Una huella de toda la central: si no cambió desde la última vuelta a un estado, nada que hacer allí.
  const huella = JSON.stringify([filas.map((r) => r.results), globales]);
  return { enCentral, tablas, globales, filasDe, huella };
}
export type FotoGlobal = Awaited<ReturnType<typeof fotoDeLoGlobal>>;

/**
 * `foto`: la de la central ya leída (C-REPLICA-UNA-LECTURA, 1 ene 2027). Con 25 estados encendidos, cada
 * minuto se leía 25 veces toda la configuración de la central; ahora una sola vez para todos.
 */
export async function replicarGlobales(
  central: D1Database,
  celda: D1Database,
  foto?: FotoGlobal,
): Promise<number> {
  const {
    enCentral,
    tablas: todas,
    globales,
    filasDe,
    huella: huellaCentral,
  } = foto ?? (await fotoDeLoGlobal(central));
  if (ultimaHuella.get(celda) === huellaCentral) return 0;
  const enCelda = await leerTablas(celda);
  const tablas = todas.filter((t) => enCelda.has(t));
  // C-REPLICA-SIN-EQUIPO (18 dic 2026): una columna de un catálogo que nombra algo que NO es catálogo
  // (quién del equipo lo editó, que vive solo en la central) no viaja al estado: si viajara, su llave
  // foránea fallaría allí y la tabla entera se quedaría vieja (Valencia sin servicios ni tarifas al día).
  // Si esa columna es obligatoria, la fila solo viaja cuando lo que nombra existe en el estado.
  const obligatorias = await central.batch(
    tablas.map((n) =>
      central.prepare(`SELECT name, "notnull" AS nn FROM pragma_table_info(?)`).bind(n),
    ),
  );
  let escritas = 0;
  let fallos = 0;
  // Primero lo que sobra, de los hijos a los padres; después lo nuevo o cambiado, de los padres a los hijos.
  const cambios = [];
  for (const [i, nombre] of tablas.entries()) {
    const t = enCentral.get(nombre)!;
    const td = enCelda.get(nombre)!;
    const exige = new Set(
      ((obligatorias.at(i)?.results ?? []) as { name: string; nn: number }[])
        .filter((c) => c.nn)
        .map((c) => c.name),
    );
    const afuera = t.referencias.filter((r) => !TABLAS_GLOBALES.includes(r.tabla));
    // Solo «quién lo hizo» (una persona, opcional) se queda fuera; cualquier otra referencia cambia lo
    // que la fila significa (una política de UNA empresa no puede llegar como política general), así
    // que la fila espera a que eso exista en el estado.
    const sinViajar = new Set(
      afuera.filter((r) => r.tabla === 'usuarios' && !exige.has(r.columna)).map((r) => r.columna),
    );
    const comun = {
      ...t,
      columnas: t.columnas.filter((c) => td.columnas.includes(c) && !sinViajar.has(c)),
    };
    const exigidas = afuera.filter((r) => !sinViajar.has(r.columna));
    const filas = filasDe.get(nombre) ?? [];
    const llaveDe = (f: Record<string, unknown>) =>
      comun.llave.length === 1
        ? String(Reflect.get(f, comun.llave[0]!))
        : JSON.stringify(comun.llave.map((k) => Reflect.get(f, k)));
    const enLaCelda = await celda
      .prepare(`SELECT * FROM "${nombre}"`)
      .all<Record<string, unknown>>();
    // Cada fila como texto, solo con las columnas que tienen las dos bases.
    const texto = (f: Record<string, unknown>) =>
      JSON.stringify(comun.columnas.map((c) => Reflect.get(f, c) ?? null));
    const deCentral = new Map(filas.map((f) => [llaveDe(f), texto(f)]));
    const deCelda = new Map(enLaCelda.results.map((f) => [llaveDe(f), texto(f)]));
    const sobran = [...deCelda.keys()].filter((k) => !deCentral.has(k));
    let cambian = filas.filter((f) => deCelda.get(llaveDe(f)) !== deCentral.get(llaveDe(f)));
    // Una referencia obligatoria a algo que no es catálogo: solo lo que existe en el estado.
    for (const r of exigidas) {
      if (!cambian.length) break;
      const valores = [
        ...new Set(cambian.map((f) => Reflect.get(f, r.columna)).filter((v) => v != null)),
      ];
      const { results } = await celda
        .prepare(
          `SELECT "${r.columnaDestino}" AS v FROM "${r.tabla}" WHERE "${r.columnaDestino}" IN (SELECT value FROM json_each(?))`,
        )
        .bind(JSON.stringify(valores))
        .all<{ v: unknown }>()
        .catch((e: unknown) => {
          // No se calla: la vuelta siguiente lo intenta otra vez (sin huella nueva).
          console.error(`réplica: no se pudo mirar ${r.tabla} para ${nombre} en el estado`, e);
          fallos++;
          return { results: [] as { v: unknown }[] };
        });
      const hay = new Set(results.map((x) => x.v));
      cambian = cambian.filter((f) => {
        const v = Reflect.get(f, r.columna);
        return v == null || hay.has(v);
      });
    }
    if (sobran.length || cambian.length) cambios.push({ nombre, comun, sobran, cambian });
  }
  const intentar = async (nombre: string, hacer: () => Promise<number>) => {
    try {
      escritas += await hacer();
    } catch (e) {
      // No se calla: queda en el registro y la vuelta siguiente lo intenta otra vez (sin huella nueva).
      console.error(`réplica: la tabla ${nombre} no se pudo poner al día en el estado`, e);
      fallos++;
    }
  };
  // Lo que el estado sembró por su cuenta (una semilla corre en cada base) sale: si no, chocaría con
  // la fila de la central (una sola tarifa activa por servicio y zona).
  for (const c of [...cambios].reverse())
    if (c.sobran.length) await intentar(c.nombre, () => quitarFilas(celda, c.comun, c.sobran));
  for (const c of cambios)
    if (c.cambian.length)
      await intentar(c.nombre, () =>
        escribirFilas(
          celda,
          c.comun,
          c.cambian.map((f) =>
            Object.fromEntries(c.comun.columnas.map((k) => [k, Reflect.get(f, k)])),
          ),
          false,
        ),
      );
  if (globales.length) {
    const enLaCelda = await celda
      .prepare('SELECT clave, valor FROM config WHERE clave IN (SELECT value FROM json_each(?))')
      .bind(JSON.stringify(globales.map((g) => g.clave)))
      .all<{ clave: string; valor: string }>();
    const ya = new Map(enLaCelda.results.map((c) => [c.clave, c.valor]));
    const cambian = globales.filter((g) => ya.get(g.clave) !== g.valor);
    if (cambian.length) {
      await celda
        .prepare(
          `INSERT INTO config (clave, valor) SELECT json_extract(value, '$.clave'), json_extract(value, '$.valor')
             FROM json_each(?) WHERE true ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
        )
        .bind(JSON.stringify(cambian))
        .run();
      escritas += cambian.length;
    }
  }
  // Las ciudades a las que el equipo les quitó la exigencia del pánico: una clave borrada en la central
  // también se borra en el estado (es la única configuración global que se borra en vez de cambiarse).
  const exigen = globales.filter((g) => g.clave.startsWith('zona_exige_panico:'));
  const quitadas = await celda
    .prepare(
      `DELETE FROM config WHERE clave >= 'zona_exige_panico:' AND clave < 'zona_exige_panico;'
         AND clave NOT IN (SELECT value FROM json_each(?))`,
    )
    .bind(JSON.stringify(exigen.map((g) => g.clave)))
    .run();
  escritas += quitadas.meta.changes ?? 0;
  if (!fallos) ultimaHuella.set(celda, huellaCentral);
  return escritas;
}

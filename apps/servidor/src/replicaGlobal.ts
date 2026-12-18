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

export async function replicarGlobales(central: D1Database, celda: D1Database): Promise<number> {
  const [enCentral, enCelda] = await Promise.all([leerTablas(central), leerTablas(celda)]);
  // En el orden de sus llaves (las zonas antes que sus tarifas).
  const tablas = ordenDeCopia(enCentral).filter(
    (t) => TABLAS_GLOBALES.includes(t) && enCelda.has(t),
  );
  const config = await central
    .prepare('SELECT clave, valor FROM config ORDER BY clave')
    .all<{ clave: string; valor: string }>();
  const globales = config.results.filter((c) => CONFIG_GLOBAL.some((r) => r.test(c.clave)));
  // Una huella de toda la central: si no cambió desde la última vuelta a este estado, nada que hacer.
  const filasCentral = await Promise.all(
    tablas.map((t) => central.prepare(`SELECT * FROM "${t}"`).all<Record<string, unknown>>()),
  );
  const huellaCentral = JSON.stringify([filasCentral.map((r) => r.results), globales]);
  if (ultimaHuella.get(celda) === huellaCentral) return 0;
  let escritas = 0;
  let fallos = 0;
  // Primero lo que sobra, de los hijos a los padres; después lo nuevo o cambiado, de los padres a los hijos.
  const cambios = [];
  for (const [i, nombre] of tablas.entries()) {
    const t = enCentral.get(nombre)!;
    const td = enCelda.get(nombre)!;
    const comun = { ...t, columnas: t.columnas.filter((c) => td.columnas.includes(c)) };
    const filas = filasCentral.at(i)?.results ?? [];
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
    const cambian = filas.filter((f) => deCelda.get(llaveDe(f)) !== deCentral.get(llaveDe(f)));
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
  if (!fallos) ultimaHuella.set(celda, huellaCentral);
  return escritas;
}

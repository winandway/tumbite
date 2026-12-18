/**
 * C-EQUIPO-SIN-N-MAS-1 (9 dic 2026, emergencia) — todos los países.
 *
 * Una base que junta en UN solo viaje (`db.batch`) todas las lecturas que se piden a la vez. Sirve para
 * armar la luz de muchas personas con la MISMA pieza de siempre (`barraActivacion`, nunca otro cálculo)
 * sin que cada persona sea su propia tanda de viajes: con 133 personas, el panel del Gerente pasaba de
 * unas 1.700 consultas sueltas a unas pocas tandas (una por cada paso de la barra).
 *
 * Cómo: cada `first`, `all`, `run` y `batch` queda en espera hasta el siguiente turno del reloj
 * (`setTimeout 0`), y todo lo que se pidió en ese turno sale en un solo `db.batch`. Si la tanda falla,
 * cada lectura se repite sola, para que el error de una no tumbe a las demás (igual que antes).
 * `raw` va directo, sin juntar.
 */

import { esBaseOcupada } from './baseOcupada';

/** La sentencia real de cada una envuelta (para pasarla tal cual a `db.batch`). */
const REAL = new WeakMap<object, D1PreparedStatement>();
/** C-OLA-EN-FRIO: cómo se lee cada sentencia envuelta de lectura (para los lotes de solo lecturas). */
const LECTURA = new WeakMap<object, () => Promise<D1Result>>();
/** La base de verdad detrás de cada base agrupada (para guardar memoria por base, no por petición). */
const ORIGEN = new WeakMap<object, D1Database>();

/** C-PREGUNTA-CORTA: la base real, aunque llegue agrupada (una memoria por base se guarda con esta). */
export const baseReal = (db: D1Database): D1Database => ORIGEN.get(db) ?? db;

/**
 * C-OLA-EN-FRIO (18 dic 2026, Gerencia: «lo que es igual para todos los conductores de la misma zona se
 * arma una sola vez por zona y por minuto») — todos los países · servidor.
 *
 * Abrir Driver eran 145 sentencias a la base; unas 35 no dependen del conductor (la configuración, la
 * zona, sus tarifas, sus servicios, sus Gerentes) y se repetían igual en cada una de las 300 aperturas
 * de la ola. Con `memoria`, el arranque:
 * - lee UNA vez por petición la misma lectura (mismo texto y mismos valores), aunque la pidan pasos
 *   distintos; cualquier escritura de la petición la olvida;
 * - y lo que solo toca tablas de `TABLAS_COMUNES` lo guarda `MS_COMUNES` por base, para todas las
 *   aperturas. Una escritura del equipo (/datos/admin) lo olvida en el acto (`olvidarLecturasComunes`).
 * Solo el arranque (lecturas para mostrar): lo que cobra o despacha lee siempre la base.
 */
export const TABLAS_COMUNES = new Set([
  'config',
  'zonas',
  'tarifas_viaje',
  'politicas_financieras',
  'fundador_zonas',
  'zona_grupo_whatsapp',
  'ajustes_regreso_pais',
  'servicio_requisitos',
  'servicio_vehiculos',
  'servicios',
  'servicios_zona',
  'servicios_implementados',
  'programa_clientes_conductor',
  'requisitos_def',
  'gerentes_zona',
]);
export const MS_COMUNES = 30_000;
const TOPE_COMUNES = 2_000;
const comunes = new WeakMap<object, Map<string, { hasta: number; r: D1Result }>>();
let vueltaComunes = 0;
/** Después de un cambio del equipo, lo común se vuelve a leer en la próxima apertura. */
export const olvidarLecturasComunes = () => {
  vueltaComunes += 1;
};
/** ¿Solo lee tablas comunes? (todas las que nombra tras FROM o JOIN están en la lista). */
export function esLecturaComun(sql: string): boolean {
  const tablas = [...sql.matchAll(/\b(?:FROM|JOIN)\s+([a-z_][a-z0-9_]*)/gi)].map((m) =>
    m[1]!.toLowerCase(),
  );
  return tablas.length > 0 && tablas.every((t) => TABLAS_COMUNES.has(t));
}

type Pendiente = {
  st: D1PreparedStatement;
  ok: (r: D1Result) => void;
  mal: (e: unknown) => void;
  /** C-BASE-CARGA: la huella de una LECTURA (texto y valores), para leerla una sola vez por turno. */
  huella?: string;
};

/** Lecturas puras: lo que empieza con SELECT o WITH (y no escribe). */
const ES_LECTURA = /^\s*(SELECT|WITH)\b/i;
const ESCRIBE = /\b(INSERT|UPDATE|DELETE|REPLACE)\b/i;
/**
 * C-OLA-EN-FRIO: lo que empieza con SELECT nunca escribe (la función replace() o una palabra «update»
 * dentro de un texto no la vuelven escritura). Un WITH puede terminar en INSERT, UPDATE o DELETE: ese
 * se mira entero.
 */
export const esSoloLectura = (sql: string) =>
  /^\s*SELECT\b/i.test(sql) || (ES_LECTURA.test(sql) && !ESCRIBE.test(sql));

/**
 * C-OLA-EN-FRIO: tablas SIN disparadores (lo comprueba agrupador.test.ts contra el esquema entero). Una
 * escritura en una de ellas olvida solo lo leído que la nombra; cualquier otra escritura (o una con
 * disparadores, que pueden cambiar otras tablas) olvida todo lo leído en la petición.
 */
export const TABLAS_SIN_DISPARADORES = new Set(['codigos_referido', 'codigos_telefono']);
/** La tabla en la que escribe una sentencia (INSERT, REPLACE, UPDATE o DELETE), o nada. */
function tablaEscrita(sql: string): string | undefined {
  const p = sql
    .trim()
    .split(/\s+/, 6)
    .map((x) => x.toLowerCase());
  const tras = (marca: string) => {
    const k = p.indexOf(marca);
    return k >= 0 ? p[k + 1] : undefined;
  };
  const t =
    p[0] === 'insert' || p[0] === 'replace'
      ? tras('into')
      : p[0] === 'update'
        ? p[1] === 'or'
          ? p[3]
          : p[1]
        : p[0] === 'delete'
          ? tras('from')
          : undefined;
  return t && /^[a-z_][a-z0-9_]*$/.test(t) ? t : undefined;
}
const PALABRA = /[a-z0-9_]/i;
/** ¿El texto nombra la tabla como palabra entera? */
function nombraTabla(texto: string, tabla: string) {
  const bajo = texto.toLowerCase();
  for (let i = bajo.indexOf(tabla); i >= 0; i = bajo.indexOf(tabla, i + 1))
    if (!PALABRA.test(bajo[i - 1] ?? '') && !PALABRA.test(bajo[i + tabla.length] ?? ''))
      return true;
  return false;
}
const TEXTO = new WeakMap<object, string>();

/** Cuántas lecturas caben en una tanda (las demás salen en la siguiente). */
export const TOPE_POR_TANDA = 200;

export function agrupador(
  db: D1Database,
  /**
   * C-BASE-CARGA (arranque de Driver): la MISMA lectura (mismo texto y mismos valores) pedida varias
   * veces en el mismo turno sale una sola vez en la tanda y todas reciben su copia. Solo lecturas.
   */
  opciones: { unirIguales?: boolean; memoria?: boolean } = {},
): D1Database {
  let cola: Pendiente[] = [];
  let programado = false;
  /** C-OLA-EN-FRIO: lo ya leído en esta petición (se comparte dentro de ELLA, nunca entre peticiones). */
  const leidas = new Map<string, Promise<D1Result>>();
  /** Lo que una escritura deja sin valor de lo leído en la petición (ver TABLAS_SIN_DISPARADORES). */
  const olvidar = (sql: string | undefined) => {
    const t = sql ? tablaEscrita(sql) : undefined;
    if (!t || !TABLAS_SIN_DISPARADORES.has(t)) return leidas.clear();
    for (const k of [...leidas.keys()]) if (nombraTabla(k, t)) leidas.delete(k);
  };
  const deLaBase = () => {
    const real = baseReal(db);
    let m = comunes.get(real);
    if (!m) comunes.set(real, (m = new Map()));
    return m;
  };

  const vaciar = async () => {
    programado = false;
    let tanda = cola;
    cola = [];
    if (opciones.unirIguales) {
      const primera = new Map<string, Pendiente>();
      const copias: { de: Pendiente; a: Pendiente }[] = [];
      tanda = tanda.filter((p) => {
        if (!p.huella) return true;
        const ya = primera.get(p.huella);
        if (!ya) {
          primera.set(p.huella, p);
          return true;
        }
        copias.push({ de: ya, a: p });
        return false;
      });
      for (const { de, a } of copias) {
        const okDe = de.ok;
        const malDe = de.mal;
        de.ok = (r) => {
          okDe(r);
          a.ok(structuredClone(r));
        };
        de.mal = (e) => {
          malDe(e);
          a.mal(e);
        };
      }
    }
    for (let i = 0; i < tanda.length; i += TOPE_POR_TANDA) {
      const parte = tanda.slice(i, i + TOPE_POR_TANDA);
      try {
        const res = await db.batch(parte.map((p) => p.st));
        parte.forEach((p, j) => p.ok(res.at(j)!));
      } catch (e) {
        // C-BASE-OCUPADA: con la base saturada NO se repite cada lectura suelta y a la vez (eso
        // mandaba doscientas consultas juntas a una base que ya no daba abasto y tumbaba a todos).
        // Todas devuelven el mismo error; la base ya repitió la tanda una vez (baseOcupada.ts).
        if (esBaseOcupada(e)) {
          parte.forEach((p) => p.mal(e));
          continue;
        }
        // Una sola mala no tumba a las demás: cada una vuelve sola y se lleva su propio error.
        await Promise.all(
          parte.map((p) =>
            p.st.all().then(
              (r) => p.ok(r as D1Result),
              (e: unknown) => p.mal(e),
            ),
          ),
        );
      }
    }
  };

  const encolar = (st: D1PreparedStatement, huella?: string) =>
    new Promise<D1Result>((ok, mal) => {
      cola.push({ st, ok, mal, huella });
      if (!programado) {
        programado = true;
        setTimeout(() => void vaciar(), 0);
      }
    });

  const huellaDe = (sql: string, valores: unknown[]) => {
    if (!(opciones.unirIguales || opciones.memoria) || !esSoloLectura(sql)) return undefined;
    try {
      return `${sql}\u0000${JSON.stringify(valores)}`;
    } catch {
      return undefined;
    }
  };
  const envolver = (
    st: D1PreparedStatement,
    sql: string,
    valores: unknown[] = [],
  ): D1PreparedStatement => {
    const huella = huellaDe(sql, valores);
    const leer = (): Promise<D1Result> => {
      if (!opciones.memoria || !huella) {
        // Una escritura que sale por .first() o .all() (con RETURNING) también olvida lo leído.
        if (opciones.memoria && !huella) olvidar(sql);
        return encolar(st, huella);
      }
      const comun = esLecturaComun(sql);
      const clave = `${vueltaComunes}\u0000${huella}`;
      if (comun) {
        const g = deLaBase().get(clave);
        if (g && g.hasta > Date.now()) return Promise.resolve(structuredClone(g.r));
      }
      let p = leidas.get(huella);
      if (!p) {
        p = encolar(st, huella);
        leidas.set(huella, p);
        p.then(
          (r) => {
            if (!comun) return;
            const m = deLaBase();
            if (m.size >= TOPE_COMUNES) m.clear();
            m.set(clave, { hasta: Date.now() + MS_COMUNES, r: structuredClone(r) });
          },
          () => leidas.delete(huella),
        );
      }
      return p.then((r) => structuredClone(r));
    };
    const w = {
      bind: (...nuevos: unknown[]) => envolver(st.bind(...nuevos), sql, nuevos),
      all: () => leer(),
      run: () => {
        olvidar(sql);
        return encolar(st);
      },
      raw: (...a: unknown[]) => (st.raw as (...x: unknown[]) => unknown)(...a),
      first: async (columna?: string) => {
        const fila = ((await leer()).results?.[0] ?? null) as Record<string, unknown> | null;
        if (!columna) return fila;
        return fila ? (new Map(Object.entries(fila)).get(columna) ?? null) : null;
      },
    };
    REAL.set(w, st);
    TEXTO.set(w, sql);
    if (huella) LECTURA.set(w, leer);
    return w as unknown as D1PreparedStatement;
  };

  const agrupada = {
    prepare: (sql: string) => envolver(db.prepare(sql), sql),
    batch: (sts: D1PreparedStatement[]) => {
      // Un lote de solo lecturas (el de otra base agrupada encima de esta) pasa por la memoria; uno que
      // escribe va tal cual y olvida lo leído en la petición.
      const lecturas = sts.map((s) => LECTURA.get(s));
      if (opciones.memoria && lecturas.every(Boolean))
        return Promise.all(lecturas.map((l) => l!()));
      for (const s of sts) if (!LECTURA.get(s)) olvidar(TEXTO.get(s));
      return Promise.all(sts.map((s) => encolar(REAL.get(s) ?? s)));
    },
    exec: (sql: string) => db.exec(sql),
    dump: () => (db as unknown as { dump: () => Promise<ArrayBuffer> }).dump(),
    withSession: (...a: unknown[]) =>
      (db as unknown as { withSession: (...x: unknown[]) => unknown }).withSession(...a),
  };
  ORIGEN.set(agrupada, db);
  return agrupada as unknown as D1Database;
}

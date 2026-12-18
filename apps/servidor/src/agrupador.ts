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
/** La base de verdad detrás de cada base agrupada (para guardar memoria por base, no por petición). */
const ORIGEN = new WeakMap<object, D1Database>();

/** C-PREGUNTA-CORTA: la base real, aunque llegue agrupada (una memoria por base se guarda con esta). */
export const baseReal = (db: D1Database): D1Database => ORIGEN.get(db) ?? db;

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

/** Cuántas lecturas caben en una tanda (las demás salen en la siguiente). */
export const TOPE_POR_TANDA = 200;

export function agrupador(
  db: D1Database,
  /**
   * C-BASE-CARGA (arranque de Driver): la MISMA lectura (mismo texto y mismos valores) pedida varias
   * veces en el mismo turno sale una sola vez en la tanda y todas reciben su copia. Solo lecturas.
   */
  opciones: { unirIguales?: boolean } = {},
): D1Database {
  let cola: Pendiente[] = [];
  let programado = false;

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
    if (!opciones.unirIguales || !ES_LECTURA.test(sql) || ESCRIBE.test(sql)) return undefined;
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
    const w = {
      bind: (...nuevos: unknown[]) => envolver(st.bind(...nuevos), sql, nuevos),
      all: () => encolar(st, huella),
      run: () => encolar(st),
      raw: (...a: unknown[]) => (st.raw as (...x: unknown[]) => unknown)(...a),
      first: async (columna?: string) => {
        const fila = ((await encolar(st, huella)).results?.[0] ?? null) as Record<
          string,
          unknown
        > | null;
        if (!columna) return fila;
        return fila ? (new Map(Object.entries(fila)).get(columna) ?? null) : null;
      },
    };
    REAL.set(w, st);
    return w as unknown as D1PreparedStatement;
  };

  const agrupada = {
    prepare: (sql: string) => envolver(db.prepare(sql), sql),
    batch: (sts: D1PreparedStatement[]) => Promise.all(sts.map((s) => encolar(REAL.get(s) ?? s))),
    exec: (sql: string) => db.exec(sql),
    dump: () => (db as unknown as { dump: () => Promise<ArrayBuffer> }).dump(),
    withSession: (...a: unknown[]) =>
      (db as unknown as { withSession: (...x: unknown[]) => unknown }).withSession(...a),
  };
  ORIGEN.set(agrupada, db);
  return agrupada as unknown as D1Database;
}

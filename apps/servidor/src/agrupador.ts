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
};

/** Cuántas lecturas caben en una tanda (las demás salen en la siguiente). */
export const TOPE_POR_TANDA = 200;

export function agrupador(db: D1Database): D1Database {
  let cola: Pendiente[] = [];
  let programado = false;

  const vaciar = async () => {
    programado = false;
    const tanda = cola;
    cola = [];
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

  const encolar = (st: D1PreparedStatement) =>
    new Promise<D1Result>((ok, mal) => {
      cola.push({ st, ok, mal });
      if (!programado) {
        programado = true;
        setTimeout(() => void vaciar(), 0);
      }
    });

  const envolver = (st: D1PreparedStatement): D1PreparedStatement => {
    const w = {
      bind: (...valores: unknown[]) => envolver(st.bind(...valores)),
      all: () => encolar(st),
      run: () => encolar(st),
      raw: (...a: unknown[]) => (st.raw as (...x: unknown[]) => unknown)(...a),
      first: async (columna?: string) => {
        const fila = ((await encolar(st)).results?.[0] ?? null) as Record<string, unknown> | null;
        if (!columna) return fila;
        return fila ? (new Map(Object.entries(fila)).get(columna) ?? null) : null;
      },
    };
    REAL.set(w, st);
    return w as unknown as D1PreparedStatement;
  };

  const agrupada = {
    prepare: (sql: string) => envolver(db.prepare(sql)),
    batch: (sts: D1PreparedStatement[]) => Promise.all(sts.map((s) => encolar(REAL.get(s) ?? s))),
    exec: (sql: string) => db.exec(sql),
    dump: () => (db as unknown as { dump: () => Promise<ArrayBuffer> }).dump(),
    withSession: (...a: unknown[]) =>
      (db as unknown as { withSession: (...x: unknown[]) => unknown }).withSession(...a),
  };
  ORIGEN.set(agrupada, db);
  return agrupada as unknown as D1Database;
}

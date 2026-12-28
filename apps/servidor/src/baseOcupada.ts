/**
 * C-BASE-OCUPADA (15 dic 2026, emergencia; Richard: «Verificaciones cada ratico da Algo salió mal») —
 * todos los países.
 *
 * Cuando D1 se satura responde «D1 DB is overloaded. Too many resources consumed within a 10 second
 * window». Es pasajero (dura segundos). Antes, cada petición que caía en esa ventana se volvía un 500
 * «Algo salió mal de nuestro lado», y la vista del equipo del Gerente repetía sus doscientas lecturas
 * una por una, a la vez, empeorando el atasco.
 *
 * Ahora:
 * - Una LECTURA que choca con la saturación se repite UNA sola vez, tras una espera corta con azar
 *   (para que las peticiones no vuelvan todas juntas). Una escritura nunca se repite aquí.
 * - Si vuelve a chocar, el servidor responde 503 con el código `base_ocupada` y el mensaje «Estamos con
 *   mucho movimiento. Reintentando…» (app.ts), y el panel y las apps repiten la lectura una vez más con su
 *   propio azar (packages/compartido/src/api.ts).
 */

/** El código que lleva la respuesta 503 de una base saturada. */
export const CODIGO_BASE_OCUPADA = 'base_ocupada';
// C-BASE-OCUPADA-AMABLE: lo que ve la persona. Nada técnico (nada de «base»), nunca en rojo en las apps.
export const MENSAJE_BASE_OCUPADA = 'Estamos con mucho movimiento. Reintentando…';

/** Espera antes del único reintento: entre `min` y `min + azar` milisegundos. */
export const ESPERA_REINTENTO_MS = { min: 250, azar: 750 } as const;

/** ¿Es la saturación pasajera de D1? */
export function esBaseOcupada(e: unknown): boolean {
  const m = e instanceof Error ? e.message : String(e ?? '');
  return /D1 DB is overloaded|Too many resources consumed|Too many requests queued|Requests queued for too long/i.test(
    m,
  );
}

/** Una consulta que solo lee (SELECT, WITH … SELECT, EXPLAIN): se puede repetir sin riesgo. */
export function soloLee(sql: string): boolean {
  const limpio = sql
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/'(?:[^']|'')*'/g, "''")
    .trim();
  if (!/^(SELECT|WITH|EXPLAIN|VALUES)\b/i.test(limpio)) return false;
  return !/\b(INSERT|UPDATE|DELETE|REPLACE|CREATE|DROP|ALTER|PRAGMA)\b/i.test(limpio);
}

let dormir = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
let azar = () => Math.random();

/** Solo las pruebas: espera y azar de mentira. */
export function _probarBaseOcupada(op: {
  dormir?: (ms: number) => Promise<void>;
  azar?: () => number;
}) {
  if (op.dormir) dormir = op.dormir;
  if (op.azar) azar = op.azar;
}

const espera = () =>
  dormir(ESPERA_REINTENTO_MS.min + Math.floor(azar() * ESPERA_REINTENTO_MS.azar));

// C-BASE-LECTURA-CORTADA: además de soloLee, exigir una sola SELECT inequívoca.
// La tanda no recibe SQL individual. No se reintenta una petición completa ni se cambia el 503.
function corteEnLectura(e: unknown, sql?: string): boolean {
  return (
    e instanceof Error &&
    e.message === 'D1_ERROR: Network connection lost.' &&
    sql !== undefined &&
    /^\s*SELECT\s/i.test(sql) &&
    !/;|\/\*|\0|\b(?:load_extension|writefile)\b/i.test(sql)
  );
}

async function unaVezMas<T>(puede: boolean, hacer: () => Promise<T>, sql?: string): Promise<T> {
  try {
    return await hacer();
  } catch (e) {
    if (!puede || (!esBaseOcupada(e) && !corteEnLectura(e, sql))) throw e;
    if (!esBaseOcupada(e)) console.warn('D1: conexión perdida, se reintenta una lectura segura');
    await espera();
    return hacer();
  }
}

type ConSql = { real: D1PreparedStatement; sql: string };
const REALES = new WeakMap<object, ConSql>();
const ENVUELTAS = new WeakMap<D1Database, D1Database>();
const YA_ENVUELTAS = new WeakSet<D1Database>();

function envolverSentencia(real: D1PreparedStatement, sql: string): D1PreparedStatement {
  const lee = soloLee(sql);
  const p = new Proxy(real, {
    get(t, prop) {
      if (prop === 'bind') return (...a: unknown[]) => envolverSentencia(t.bind(...a), sql);
      if (prop === 'all' || prop === 'run' || prop === 'first' || prop === 'raw') {
        const f = Reflect.get(t, prop, t) as (...x: unknown[]) => Promise<unknown>;
        return (...a: unknown[]) => unaVezMas(lee, () => f.apply(t, a), sql);
      }
      const v = Reflect.get(t, prop, t) as unknown;
      return typeof v === 'function' ? (v as (...x: unknown[]) => unknown).bind(t) : v;
    },
  });
  REALES.set(p, { real, sql });
  return p;
}

/**
 * La base con el reintento único de las lecturas. Siempre la MISMA envoltura por base (las vistas
 * guardadas en memoria se buscan por la base: una envoltura nueva por petición las perdería).
 */
export function conReintentoOcupada(db: D1Database): D1Database;
export function conReintentoOcupada(db: D1Database | undefined): D1Database | undefined;
export function conReintentoOcupada(db: D1Database | undefined): D1Database | undefined {
  if (!db) return db;
  if (YA_ENVUELTAS.has(db)) return db;
  const ya = ENVUELTAS.get(db);
  if (ya) return ya;
  const envuelta = new Proxy(db, {
    get(t, prop) {
      if (prop === 'prepare') return (sql: string) => envolverSentencia(t.prepare(sql), sql);
      if (prop === 'batch')
        return (stmts: D1PreparedStatement[]) => {
          const reales = stmts.map((s) => REALES.get(s)?.real ?? s);
          const lee = stmts.every((s) => {
            const r = REALES.get(s);
            return r ? soloLee(r.sql) : false;
          });
          return unaVezMas(lee, () => t.batch(reales));
        };
      const v = Reflect.get(t, prop, t) as unknown;
      return typeof v === 'function' ? (v as (...x: unknown[]) => unknown).bind(t) : v;
    },
  });
  ENVUELTAS.set(db, envuelta);
  YA_ENVUELTAS.add(envuelta);
  return envuelta;
}

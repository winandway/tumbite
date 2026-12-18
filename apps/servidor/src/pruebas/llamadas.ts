/**
 * C-BASE-CARGA (18 dic 2026): cuenta las LLAMADAS a la base de una petición (cada `first`, `all`, `run`,
 * `raw` es una; un `batch` entero es una sola) y guarda sus sentencias. Es lo que llena D1: con la misma
 * cantidad de consultas, juntarlas en lotes aguanta varias veces más (plan de escala, 16 dic). Solo para
 * pruebas.
 */
export type Llamada = { tipo: string; sentencias: { sql: string; valores: unknown[] }[] };

const SENTENCIA = Symbol('sentencia');

export function contadorDeLlamadas(db: D1Database) {
  let anotar: Llamada[] | null = null;
  const envolver = (s: D1PreparedStatement, sql: string, valores: unknown[]): D1PreparedStatement =>
    new Proxy(s, {
      get(t, p) {
        if (p === 'bind') return (...v: unknown[]) => envolver(t.bind(...v), sql, v);
        if (p === SENTENCIA) return { sql, valores, real: t };
        if (p === 'first' || p === 'all' || p === 'run' || p === 'raw')
          return (...a: unknown[]) => {
            anotar?.push({ tipo: String(p), sentencias: [{ sql, valores }] });
            return (Reflect.get(t, p) as (...x: unknown[]) => unknown).apply(t, a);
          };
        const v = Reflect.get(t, p);
        return typeof v === 'function' ? v.bind(t) : v;
      },
    });
  type Marcada = { [SENTENCIA]?: { sql: string; valores: unknown[]; real: D1PreparedStatement } };
  const envuelta = new Proxy(db, {
    get(t, p) {
      if (p === 'prepare') return (sql: string) => envolver(t.prepare(sql), sql, []);
      if (p === 'batch')
        return (lista: D1PreparedStatement[]) => {
          const datos = lista.map((s) => (s as Marcada)[SENTENCIA]);
          anotar?.push({
            tipo: 'batch',
            sentencias: datos.map((d) => ({ sql: d?.sql ?? '?', valores: d?.valores ?? [] })),
          });
          return t.batch(lista.map((s, i) => datos[i]?.real ?? s));
        };
      const v = Reflect.get(t, p);
      return typeof v === 'function' ? v.bind(t) : v;
    },
  });
  return {
    db: envuelta as D1Database,
    async medir<T>(f: () => Promise<T>): Promise<{ r: T; llamadas: Llamada[] }> {
      anotar = [];
      try {
        const r = await f();
        return { r, llamadas: anotar };
      } finally {
        anotar = null;
      }
    },
  };
}

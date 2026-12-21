// Adaptador de ensayo. Solo agrupa SELECT independientes en la misma base y copia del Worker.
// Ninguna sesión o respuesta queda guardada después de despachar la tanda.
const adaptadores = new WeakMap();
const ventana = 22;
const maximo = 32;
const lectura = (sql) =>
  /^\s*SELECT\s/i.test(sql) &&
  !/;\s*\S|\b(?:insert|update|replace|delete|pragma|alter|drop|create)\b/i.test(sql);
export function agrupar(db) {
  if (adaptadores.has(db)) return adaptadores.get(db);
  const reales = new WeakMap();
  let cola = [],
    cantidad = 0;
  const vaciar = async () => {
    const lote = cola;
    cola = [];
    cantidad = 0;
    if (!lote.length) return;
    const consultas = [];
    let marca;
    for (const p of lote) {
      if (p.marca && marca !== undefined) {
        p.pos = marca;
        continue;
      }
      p.pos = consultas.length;
      if (p.marca) marca = p.pos;
      consultas.push(...p.st);
    }
    try {
      const rs = await db.batch(consultas);
      if (rs.length !== consultas.length || rs.some((r) => !r.success))
        throw Error('Tanda incompleta');
      for (const p of lote) {
        const datos = rs.slice(p.pos, p.pos + p.st.length);
        p.ok(p.marca ? structuredClone(datos) : datos);
      }
    } catch (e) {
      // Nunca convertir la saturación en una ráfaga de reintentos.
      for (const p of lote) p.mal(e);
    }
  };
  const juntar = (st, marca = false) =>
    new Promise((ok, mal) => {
      if (cantidad + st.length > maximo) void vaciar();
      const pendiente = { st, marca, ok, mal };
      cola.push(pendiente);
      cantidad += st.length;
      // Cada petición mantiene su propio temporizador, incluso si se desconecta la primera.
      setTimeout(() => {
        if (cola.includes(pendiente)) void vaciar();
      }, ventana);
    });
  const envolver = (st, sql, vinculada = false) => {
    const marca =
      !vinculada &&
      /^SELECT destino,modo,/.test(sql) &&
      sql.includes('FROM f13_aislamiento WHERE id=1');
    const proxy = new Proxy(st, {
      get(t, k) {
        if (k === 'bind') return (...args) => envolver(t.bind(...args), sql, true);
        if (k === 'all') return async () => (await juntar([t]))[0];
        if (k === 'first')
          return async (columna) => {
            const [res] = await juntar([t], marca);
            const fila = res.results[0];
            if (!fila) return null;
            if (columna === undefined) return fila;
            if (!Object.hasOwn(fila, columna)) throw Error('D1_COLUMN_NOTFOUND');
            return fila[columna];
          };
        const v = t[k];
        return typeof v === 'function' ? v.bind(t) : v;
      },
    });
    reales.set(proxy, st);
    return proxy;
  };
  const proxy = new Proxy(db, {
    get(t, k) {
      if (k === 'prepare')
        return (sql) => (lectura(sql) ? envolver(t.prepare(sql), sql) : t.prepare(sql));
      if (k === 'batch')
        return (st) => {
          const nativos = st.map((s) => reales.get(s) ?? s);
          return st.length && st.length <= maximo && st.every((s) => reales.has(s))
            ? juntar(nativos)
            : t.batch(nativos);
        };
      const v = t[k];
      return typeof v === 'function' ? v.bind(t) : v;
    },
  });
  adaptadores.set(db, proxy);
  return proxy;
}

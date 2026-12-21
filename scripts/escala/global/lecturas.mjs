// Adaptador de ensayo. Solo agrupa SELECT independientes en la misma base y copia del Worker.
// Ninguna sesión o respuesta queda guardada después de despachar la tanda.
const adaptadores = new WeakMap();
const ventana = 13;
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
      const rs = await db.batch(consultas.map(({sql,args}) => args ? db.prepare(sql).bind(...args) : db.prepare(sql)));
      if (rs.length !== consultas.length || rs.some((r) => !r.success))
        throw Error('Tanda incompleta');
      for (const p of lote) {
        const datos = rs.slice(p.pos, p.pos + p.st.length);
        p.datos = p.marca ? structuredClone(datos) : datos;
      }
    } catch (e) {
      // Nunca convertir la saturación en una ráfaga de reintentos.
      for (const p of lote) p.error = String(e?.message || e);
    }
  };
  // Cada petición espera con su propio temporizador. Nunca resolver promesas
  // ni usar objetos de E/S pertenecientes a otra petición de Workers.
  const esperar = ms => new Promise(resolve => setTimeout(resolve, ms));
  const juntar = async (st, marca = false) => {
    while (cantidad + st.length > maximo) await vaciar();
    const pendiente = { st, marca };
    cola.push(pendiente);
    cantidad += st.length;
    await esperar(ventana);
    if (cola.includes(pendiente)) await vaciar();
    for (let i=0; i<500 && !pendiente.datos && !pendiente.error; i++) await esperar(8);
    if (pendiente.error || !pendiente.datos) throw Error(pendiente.error || 'Tanda sin respuesta');
    return pendiente.datos;
  };
  const envolver = (st, sql, args = null) => {
    const spec = { sql, args };
    const marca =
      !args &&
      /^SELECT destino,modo,/.test(sql) &&
      sql.includes('FROM f13_aislamiento WHERE id=1');
    const proxy = new Proxy(st, {
      get(t, k) {
        if (k === 'bind') return (...args) => envolver(t.bind(...args), sql, structuredClone(args));
        if (k === 'all') return async () => (await juntar([spec]))[0];
        if (k === 'first')
          return async (columna) => {
            const [res] = await juntar([spec], marca);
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
    reales.set(proxy, {st, spec});
    return proxy;
  };
  const proxy = new Proxy(db, {
    get(t, k) {
      if (k === 'prepare')
        return (sql) => (lectura(sql) ? envolver(t.prepare(sql), sql) : t.prepare(sql));
      if (k === 'batch')
        return (st) => {
          const nativos = st.map((s) => reales.get(s)?.st ?? s);
          return st.length && st.length <= maximo && st.every((s) => reales.has(s))
            ? juntar(st.map(s => reales.get(s).spec))
            : t.batch(nativos);
        };
      const v = t[k];
      return typeof v === 'function' ? v.bind(t) : v;
    },
  });
  adaptadores.set(db, proxy);
  return proxy;
}

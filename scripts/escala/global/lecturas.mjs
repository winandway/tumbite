// Adaptador de ensayo. Solo agrupa SELECT independientes en la misma base y copia del Worker.
// Solo se conserva la marca técnica por enlace D1 hasta 750 ms para GET de datos.
// Sin caché de sesiones, datos de conductores ni respuestas de aplicación.
const adaptadores = new WeakMap();
const ventana = 55;
const contadores = new WeakMap();
export function recoger(db) {
  const c = contadores.get(db);
  const datos = [c.lotes,c.grupos,c.directas,c.marcas];
  c.lotes=c.grupos=c.directas=c.marcas=0;
  return datos.join(',');
}
const maximo = 32;
const lectura = (sql) =>
  /^\s*(?:SELECT\s|WITH yo AS MATERIALIZED\s*\()/i.test(sql) &&
  !/;\s*\S|\b(?:insert|update|replace|delete|pragma|alter|drop|create)\b/i.test(sql);
export function agrupar(db, reutilizar = false) {
  if (adaptadores.has(db)) return adaptadores.get(db)[Number(reutilizar)];
  const c = {lotes:0,grupos:0,directas:0,marcas:0};
  contadores.set(db,c);
  let enCurso;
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
      if (p.marca && marca !== undefined && consultas[marca].sql === p.st[0].sql) {
        p.pos = marca;
        continue;
      }
      p.pos = consultas.length;
      if (p.marca) marca = p.pos;
      consultas.push(...p.st);
    }
    try {
      c.lotes++;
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
  const juntar = async (st, marca = false, breve = false) => {
    if (marca && breve && enCurso?.st[0].sql === st[0].sql && enCurso.datos && Date.now()-enCurso.inicio < 750) {
      c.marcas++;
      return structuredClone(enCurso.datos);
    }
    c.grupos++;
    if (marca && breve && enCurso?.st[0].sql === st[0].sql && !enCurso.datos && !enCurso.error && Date.now()-enCurso.inicio < 350) {
      const actual = enCurso;
      c.marcas++;
      for (let i=0;i<500 && !actual.datos && !actual.error;i++) await esperar(8);
      if (actual.error || !actual.datos) throw Error(actual.error || 'Marca sin respuesta');
      return structuredClone(actual.datos);
    }
    while (cantidad + st.length > maximo) await vaciar();
    const pendiente = { st, marca };
    if (marca) { pendiente.inicio=Date.now(); enCurso=pendiente; }
    cola.push(pendiente);
    cantidad += st.length;
    await esperar(marca ? 20 : st.length > 3 ? 12 : ventana);
    if (cola.includes(pendiente)) await vaciar();
    for (let i=0; i<500 && !pendiente.datos && !pendiente.error; i++) await esperar(8);
    if (pendiente.error || !pendiente.datos) throw Error(pendiente.error || 'Tanda sin respuesta');
    return pendiente.datos;
  };
  const envolver = (st, sql, args = null, breve = false) => {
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
            const [res] = await juntar([spec], marca, breve);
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
  const crear = breve => new Proxy(db, {
    get(t, k) {
      if (k === 'prepare')
        return (sql) => (lectura(sql) ? envolver(t.prepare(sql), sql, null, breve) : t.prepare(sql));
      if (k === 'batch')
        return (st) => {
          const nativos = st.map((s) => reales.get(s)?.st ?? s);
          return st.length && st.length <= maximo && st.every((s) => reales.has(s))
            ? juntar(st.map(s => reales.get(s).spec))
            : (c.directas++, t.batch(nativos));
        };
      const v = t[k];
      return typeof v === 'function' ? v.bind(t) : v;
    },
  });
  const par = [crear(false), crear(true)];
  adaptadores.set(db, par);
  return par[Number(reutilizar)];
}

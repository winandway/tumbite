// Independiente de Divoox y de sus bases. El receptor agrupa por clave y vigila el latido.
export async function vigilar(pedir, destino, inventario, ahora = Date.now()) {
  const fallos = [];
  const esperadas = inventario
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  async function leer(ruta) {
    try {
      const r = await pedir('https://divoox.com/datos/' + ruta, {
        signal: AbortSignal.timeout(12000),
        redirect: 'error',
        cache: 'no-store',
      });
      if (r.status !== 200) fallos.push(ruta + ' HTTP ' + r.status);
      return await r.json();
    } catch {
      fallos.push(ruta + ' sin respuesta válida');
      return null;
    }
  }
  const [s, e] = await Promise.all([leer('salud'), leer('estado-publico')]);
  if (s?.servicio !== 'Divoox' || s.ok !== true) fallos.push('salud general');
  if (s?.piezas?.base !== 'ok') fallos.push('base central');
  if (s?.piezas?.esquema !== 'ok') fallos.push('esquema');
  const lista = Array.isArray(s?.celdas) ? s.celdas : [];
  if (
    !(s?.celdas === null && s?.piezas?.celdas == null) &&
    (!lista.length || s?.piezas?.celdas !== 'ok')
  )
    fallos.push('salud regional');
  const vistas = new Set();
  for (const c of lista) {
    if (
      typeof c?.celda !== 'string' ||
      !/^[A-Z0-9_-]{2,32}$/.test(c.celda) ||
      vistas.has(c.celda)
    ) {
      fallos.push('inventario inválido');
      continue;
    }
    vistas.add(c.celda);
    if (c.responde !== true || !Number.isInteger(c.tablas) || c.tablas < 1)
      fallos.push('sin base ' + c.celda);
  }
  for (const codigo of esperadas) {
    if (!/^[A-Z0-9_-]{2,32}$/.test(codigo)) fallos.push('configuración inválida');
    else if (!vistas.has(codigo)) fallos.push('ausente ' + codigo);
  }
  const edad = ahora - Date.parse(e?.comprobado);
  if (!Number.isFinite(edad) || edad > 1800000 || edad < -60000)
    fallos.push('medición sin vigencia');
  if (
    e?.general !== 'operativo' ||
    !Array.isArray(e.componentes) ||
    !e.componentes.some((c) => c?.clave === 'base' && c.nivel === 'operativo')
  )
    fallos.push('estado público');
  const parte = {
    clave: 'divoox-produccion',
    medido: new Date(ahora).toISOString(),
    estado: fallos.length ? 'alerta' : 'operativo',
    fallos,
  };
  let aceptado = false;
  try {
    const url = new URL(destino);
    if (url.protocol === 'https:' && !/(^|\.)divoox\.com\.?$/i.test(url.hostname)) {
      const r = await pedir(url, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parte),
      });
      aceptado = r.ok;
    }
  } catch {
    /* Nunca registrar el destino ni la excepción del transporte. */
  }
  return { parte, aceptado };
}

/* global Response, crypto, TextEncoder, URL, Headers, console */
// Divoox · Progreso (1 nov 2026, pedido de Richard): la página del avance del proyecto para Richard
// y su equipo. Sirve los estáticos (index.html, datos.json…) y tres rutas pequeñas:
//   GET  /datos/marcas  → lo que Richard marcó como «Ya lo hice» (la IA lo lee antes de cada respuesta)
//   POST /datos/marcar  → marcar o desmarcar un punto, con la clave del equipo
//   GET  /datos/salud   → el estado en vivo de divoox.com (sin datos privados)
//   POST /datos/cuentas  → las cuentas demo del sitio de pruebas, SOLO con la clave del equipo
//   POST /datos/cuentas/guardar → la IA las carga o las cambia, con la clave del equipo
//   POST /datos/pase/crear → con la clave del equipo, un pase de UN SOLO USO para una cuenta
//   POST /datos/pase/usar  → el teléfono que leyó el código QR cambia el pase por esa cuenta, una vez
// Las cuentas demo viven en la base de este sitio, nunca en el repositorio (que es público).
// La clave del equipo no está en el repositorio: solo su huella SHA-256.
const HUELLA_CLAVE = 'a937141f91d693b02fb8abc404928bc823a78b807b2383d467e18f3925b64753';

const json = (datos, estado = 200) =>
  new Response(JSON.stringify(datos), {
    status: estado,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

async function huella(texto) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function marcas(env) {
  const { results } = await env.DB.prepare(
    'SELECT id, hecho, nota, quien, actualizado_en FROM marcas ORDER BY actualizado_en DESC',
  ).all();
  return results;
}

async function marcar(request, env) {
  let d;
  try {
    d = await request.json();
  } catch {
    return json({ error: 'No pudimos leer lo que mandaste.' }, 400);
  }
  const id = String(d?.id ?? '').slice(0, 80);
  const clave = String(d?.clave ?? '');
  if (!id || !/^[a-z0-9-]+$/.test(id)) return json({ error: 'Punto desconocido.' }, 400);
  if ((await huella(clave.trim())) !== HUELLA_CLAVE)
    return json({ error: 'La clave del equipo no es correcta.' }, 401);
  const hecho = d.hecho ? 1 : 0;
  const nota = String(d.nota ?? '').slice(0, 500);
  const quien = String(d.quien ?? '').slice(0, 60);
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO marcas (id, hecho, nota, quien, actualizado_en) VALUES (?, ?, ?, ?, datetime('now'))
       ON CONFLICT(id) DO UPDATE SET hecho = excluded.hecho, nota = excluded.nota,
         quien = excluded.quien, actualizado_en = excluded.actualizado_en`,
    ).bind(id, hecho, nota, quien),
    env.DB.prepare(
      "INSERT INTO historial_marcas (id, hecho, nota, quien, creado_en) VALUES (?, ?, ?, ?, datetime('now'))",
    ).bind(id, hecho, nota, quien),
  ]);
  return json({ ok: true, marcas: await marcas(env) });
}

async function leerCuerpo(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

/** Las cuentas demo del sitio de pruebas (14 nov 2026, Richard): solo con la clave del equipo. */
async function cuentas(request, env, guardar) {
  const d = await leerCuerpo(request);
  if (!d) return json({ error: 'No pudimos leer lo que mandaste.' }, 400);
  if ((await huella(String(d.clave ?? '').trim())) !== HUELLA_CLAVE)
    return json({ error: 'La clave del equipo no es correcta.' }, 401);
  if (guardar) {
    const lista = Array.isArray(d.cuentas) ? d.cuentas : null;
    if (!lista || lista.length > 30) return json({ error: 'Lista de cuentas no válida.' }, 400);
    const limpio = JSON.stringify({ nota: String(d.nota ?? '').slice(0, 600), cuentas: lista });
    if (limpio.length > 20000) return json({ error: 'Demasiado largo.' }, 400);
    await env.DB.prepare(
      `INSERT INTO cuentas_demo (id, contenido, actualizado_en) VALUES (1, ?, datetime('now'))
       ON CONFLICT(id) DO UPDATE SET contenido = excluded.contenido,
         actualizado_en = excluded.actualizado_en`,
    )
      .bind(limpio)
      .run();
    return json({ ok: true });
  }
  const fila = await env.DB.prepare(
    'SELECT contenido, actualizado_en FROM cuentas_demo WHERE id = 1',
  ).first();
  if (!fila) return json({ nota: '', cuentas: [], actualizado: null });
  return json({ ...JSON.parse(fila.contenido), actualizado: fila.actualizado_en });
}

/**
 * C-PASE-DE-UN-USO (26 dic 2026, Richard): llevar la cuenta de prueba a un teléfono sin WhatsApp.
 * Quien tiene la clave del equipo crea un pase para UNA cuenta; la página lo pinta como código QR.
 * El pase vale una sola vez y `MINUTOS_PASE` minutos. Aquí se guarda solo su huella: ni el pase ni
 * la clave de la cuenta quedan escritos en otro lado, y el código QR no lleva ninguna clave.
 */
export const MINUTOS_PASE = 10;
export const PASES_VIVOS_MAXIMO = 20;

async function crearPase(request, env) {
  const d = await leerCuerpo(request);
  if (!d) return json({ error: 'No pudimos leer lo que mandaste.' }, 400);
  if ((await huella(String(d.clave ?? '').trim())) !== HUELLA_CLAVE)
    return json({ error: 'La clave del equipo no es correcta.' }, 401);
  const fila = await env.DB.prepare('SELECT contenido FROM cuentas_demo WHERE id = 1').first();
  const lista = fila ? (JSON.parse(fila.contenido).cuentas ?? []) : [];
  const cuenta = Number(d.cuenta);
  if (!Number.isInteger(cuenta) || cuenta < 0 || cuenta >= lista.length)
    return json({ error: 'Esa cuenta no existe.' }, 400);
  // Limpieza: lo vencido o usado hace más de un día se borra; así la tabla no crece.
  await env.DB.prepare("DELETE FROM pases WHERE vence_en < datetime('now', '-1 day')").run();
  const vivos = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM pases WHERE usado_en IS NULL AND vence_en > datetime('now')",
  ).first();
  if ((vivos?.n ?? 0) >= PASES_VIVOS_MAXIMO)
    return json(
      { error: 'Hay muchos códigos sin usar. Espera unos minutos e intenta otra vez.' },
      429,
    );
  const azar = crypto.getRandomValues(new Uint8Array(24));
  const pase = [...azar].map((b) => b.toString(16).padStart(2, '0')).join('');
  await env.DB.prepare(
    `INSERT INTO pases (huella, cuenta, vence_en) VALUES (?, ?, datetime('now', '+${MINUTOS_PASE} minutes'))`,
  )
    .bind(await huella(pase), cuenta)
    .run();
  return json({ pase, minutos: MINUTOS_PASE });
}

async function usarPase(request, env) {
  const d = await leerCuerpo(request);
  const pase = String(d?.pase ?? '');
  const GASTADO = { error: 'Este código ya se usó o venció. Pide uno nuevo a tu equipo.' };
  if (!/^[0-9a-f]{48}$/.test(pase)) return json(GASTADO, 410);
  // Una sola sentencia lo marca usado y dice cuál era: dos teléfonos a la vez no entran los dos.
  const fila = await env.DB.prepare(
    `UPDATE pases SET usado_en = datetime('now')
     WHERE huella = ? AND usado_en IS NULL AND vence_en > datetime('now')
     RETURNING cuenta`,
  )
    .bind(await huella(pase))
    .first();
  if (!fila) return json(GASTADO, 410);
  const guardadas = await env.DB.prepare('SELECT contenido FROM cuentas_demo WHERE id = 1').first();
  const c = guardadas ? (JSON.parse(guardadas.contenido).cuentas ?? [])[fila.cuenta] : null;
  if (!c) return json(GASTADO, 410);
  return json({
    titulo: c.titulo ?? '',
    para: c.para ?? '',
    usuario: c.usuario ?? '',
    clave: c.clave ?? '',
  });
}

/**
 * El estado de Divoox. Desde la plataforma un sitio no alcanza a otro (se queda esperando), así que
 * se sirve la foto que toma scripts/progreso/publicar.sh en cada publicación, con su hora.
 */
async function salud(request, env) {
  try {
    const r = await env.ASSETS.fetch(new URL('/salud.json', request.url));
    const d = await r.json();
    return json({ ok: Boolean(d.ok), piezas: d.piezas ?? {}, medido: d.medido });
  } catch {
    return json({ ok: false, piezas: {}, medido: new Date().toISOString(), sinRespuesta: true });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === '/datos/marcas' && request.method === 'GET')
        return json({ marcas: await marcas(env) });
      if (url.pathname === '/datos/marcar' && request.method === 'POST')
        return marcar(request, env);
      if (url.pathname === '/datos/salud' && request.method === 'GET') return salud(request, env);
      if (url.pathname === '/datos/cuentas' && request.method === 'POST')
        return cuentas(request, env, false);
      if (url.pathname === '/datos/cuentas/guardar' && request.method === 'POST')
        return cuentas(request, env, true);
      if (url.pathname === '/datos/pase/crear' && request.method === 'POST')
        return crearPase(request, env);
      if (url.pathname === '/datos/pase/usar' && request.method === 'POST')
        return usarPase(request, env);
    } catch (e) {
      console.error('progreso:', e);
      return json({ error: 'Algo falló de nuestro lado. Intenta otra vez.' }, 500);
    }
    const r = await env.ASSETS.fetch(request);
    // Los datos del avance cambian con cada actualización: nunca se guardan en caché.
    if (url.pathname.endsWith('.json') || url.pathname === '/' || url.pathname.endsWith('.html')) {
      const h = new Headers(r.headers);
      h.set('cache-control', 'no-store');
      h.set('x-robots-tag', 'noindex, nofollow');
      return new Response(r.body, { status: r.status, headers: h });
    }
    return r;
  },
};

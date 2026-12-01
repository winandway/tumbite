import type { MiddlewareHandler } from 'hono';
import { enIdiomaDePeticion, idiomaDeLaPeticion } from './mensajesEn';

/** Cabeceras de seguridad en TODAS las respuestas. */
export const cabecerasSeguridad: MiddlewareHandler = async (c, next) => {
  await next();
  // Las respuestas que vienen de los estáticos traen cabeceras de solo lectura:
  // se copian antes de tocarlas (si no, el servidor revienta con un 500).
  try {
    c.res.headers.set('X-Content-Type-Options', 'nosniff');
  } catch {
    c.res = new Response(c.res.body, c.res);
  }
  const h = c.res.headers;
  h.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('X-Frame-Options', 'DENY');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self), payment=(self)');
  h.set(
    'Content-Security-Policy',
    // C-CSP-VISTA-PREVIA (14 nov 2026): `blob:` en imágenes (la vista previa del comprobante que se
    // elige antes de subirlo). C-MAPA-GOOGLE-WEB (14 nov 2026): Google Maps en script y connect; el
    // mapa vectorial dibuja con WebGL en trabajadores creados desde `blob:` y pide teselas y datos a
    // *.googleapis.com, *.gstatic.com y *.google.com (política recomendada en la documentación
    // oficial de CSP de Maps JavaScript API). Sin 'unsafe-eval'. C-DOCS-VIDEO (19 nov 2026): el
    // reproductor de YouTube sin cookies, para los videos de Docs que tengan su identificador.
    // C-META-MEDICION (30 nov 2026): el píxel de Meta (fbevents.js de connect.facebook.net; manda a
    // www.facebook.com/tr con imagen o con fetch).
    "default-src 'self'; script-src 'self' https://js.stripe.com https://connect-js.stripe.com https://challenges.cloudflare.com https://static.cloudflareinsights.com https://maps.googleapis.com https://maps.gstatic.com https://connect.facebook.net 'wasm-unsafe-eval'; " +
      "frame-src https://js.stripe.com https://connect-js.stripe.com https://challenges.cloudflare.com https://www.youtube-nocookie.com; img-src 'self' data: blob: https:; " +
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; connect-src 'self' https://api.stripe.com https://maps.googleapis.com https://maps.gstatic.com https://*.googleapis.com https://*.gstatic.com https://*.google.com https://www.facebook.com https://connect.facebook.net data: blob:; worker-src 'self' blob:; frame-ancestors 'none'",
  );
};

/**
 * Límite de intentos por IP y ruta. Vive en memoria del aislado: frena ráfagas
 * de un mismo origen. Para el login y los pagos se refuerza con Turnstile.
 */
export function limiteIntentos(maximo: number, ventanaMs: number): MiddlewareHandler {
  const registro = new Map<string, { cuenta: number; desde: number }>();
  return async (c, next) => {
    const ip = c.req.header('cf-connecting-ip') ?? 'desconocida';
    const llave = `${ip}:${c.req.path}`;
    const ahora = Date.now();
    const r = registro.get(llave);
    if (!r || ahora - r.desde > ventanaMs) {
      registro.set(llave, { cuenta: 1, desde: ahora });
    } else if (++r.cuenta > maximo) {
      const mensaje = 'Demasiados intentos. Espera un momento y vuelve a probar.';
      return c.json(
        {
          error: enIdiomaDePeticion(
            mensaje,
            idiomaDeLaPeticion((n) => c.req.header(n)),
          ),
        },
        429,
      );
    }
    await next();
  };
}

/**
 * Límite de intentos por IP y ruta guardado en la base: sobrevive a que el aislado se reinicie
 * o a que haya varios aislados a la vez (F19 de la auditoría, C-INTENTOS). Sin base, cae al
 * límite en memoria. La tabla se crea sola la primera vez (corre antes del esquema).
 */
export function limiteIntentosPersistente(
  maximo: number,
  ventanaMs: number,
): MiddlewareHandler<{ Bindings: { DB?: D1Database } }> {
  const enMemoria = limiteIntentos(maximo, ventanaMs);
  const tablaLista = new WeakSet<D1Database>();
  const segundos = Math.max(1, Math.round(ventanaMs / 1000));
  return async (c, next) => {
    const db = c.env.DB;
    if (!db) return enMemoria(c, next);
    if (!tablaLista.has(db)) {
      await db
        .prepare(
          "CREATE TABLE IF NOT EXISTS intentos_limite (llave TEXT PRIMARY KEY, cuenta INTEGER NOT NULL DEFAULT 0, desde TEXT NOT NULL DEFAULT (datetime('now')))",
        )
        .run();
      tablaLista.add(db);
    }
    const ip = c.req.header('cf-connecting-ip') ?? 'desconocida';
    const llave = `${ip}:${c.req.path}`;
    const vencida = `datetime('now', '-${segundos} seconds')`;
    const fila = await db
      .prepare(
        `INSERT INTO intentos_limite (llave, cuenta, desde) VALUES (?, 1, datetime('now'))
         ON CONFLICT(llave) DO UPDATE SET
           cuenta = CASE WHEN desde < ${vencida} THEN 1 ELSE cuenta + 1 END,
           desde = CASE WHEN desde < ${vencida} THEN datetime('now') ELSE desde END
         RETURNING cuenta`,
      )
      .bind(llave)
      .first<{ cuenta: number }>();
    if (Number(fila?.cuenta ?? 0) > maximo)
      return c.json(
        {
          error: enIdiomaDePeticion(
            'Demasiados intentos. Espera un momento y vuelve a probar.',
            idiomaDeLaPeticion((n) => c.req.header(n)),
          ),
        },
        429,
      );
    await next();
  };
}

/**
 * C-SESION-TERMINADA (18 nov 2026), defensa para los teléfonos con la versión vieja: un Driver con
 * la sesión vencida preguntaba sin pausa. Tras `maximo` respuestas 401 SEGUIDAS desde una IP con una
 * llave que no sirve, las rutas del conductor responden 429 sin correr la ruta, durante `ventanaMs`.
 * Una petición con sesión buena desde esa IP pone la cuenta en cero y nunca se frena (varios
 * conductores pueden compartir IP). En memoria del aislado: no escribe en la base.
 */
export function frenoLlaveVencida(maximo = 20, ventanaMs = 10 * 60_000): MiddlewareHandler {
  const registro = new Map<string, { cuenta: number; desde: number }>();
  return async (c, next) => {
    const conLlave = (c.req.header('authorization') ?? '').startsWith('Bearer ');
    const conSesion = Boolean(c.get('usuario'));
    const ip = c.req.header('cf-connecting-ip') ?? 'desconocida';
    if (conSesion) {
      registro.delete(ip);
      return next();
    }
    const ahora = Date.now();
    const r = registro.get(ip);
    if (conLlave && r && r.cuenta >= maximo && ahora - r.desde < ventanaMs) {
      c.header('retry-after', String(Math.ceil((r.desde + ventanaMs - ahora) / 1000)));
      // La misma marca que el 401: la app nueva sale enseguida aunque esta IP esté frenada.
      c.header('x-sesion', 'terminada');
      return c.json(
        {
          error: enIdiomaDePeticion(
            'Tu sesión terminó. Vuelve a entrar.',
            idiomaDeLaPeticion((n) => c.req.header(n)),
          ),
          codigo: 'sesion_terminada',
        },
        429,
      );
    }
    await next();
    if (!conLlave || c.res.status !== 401) return;
    if (!r || ahora - r.desde >= ventanaMs) registro.set(ip, { cuenta: 1, desde: ahora });
    else r.cuenta += 1;
    // Que el registro no crezca sin límite en un aislado de larga vida.
    if (registro.size > 5000) registro.clear();
  };
}

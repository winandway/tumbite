import { RUTA_MARCO_MAPA } from '@tumbite/compartido/src/marcoMapa';
import type { Context, MiddlewareHandler } from 'hono';
import { PARAMETROS_DE_LLEGADA, cargaDeEnlace } from '@tumbite/compartido';
import { enIdiomaDePeticion, idiomaDeLaPeticion } from './mensajesEn';

/** C-DRIVER-POCOS-MEGAS: la política de una respuesta de datos (JSON): nada se carga y nadie la enmarca. */
export const CSP_DE_DATOS = "default-src 'none'; frame-ancestors 'none'";

/** ¿Es JSON de la API (`/datos/…`)? Las páginas y los archivos nunca entran aquí. */
export function esRespuestaDeDatos(ruta: string, tipo: string | null | undefined): boolean {
  return ruta.startsWith('/datos/') && (tipo ?? '').toLowerCase().startsWith('application/json');
}

/**
 * C-ENLACE-SECRETO-NO-SALE (25 dic 2026, hallazgo del dueño del módulo web; todos los países): las
 * páginas que se abren con un código secreto en la dirección (ticket, viaje o pedido compartido,
 * recibo de viaje, entrega, contrato, invitaciones personales, voto de precios). «/join/<código>» NO
 * va aquí: es el código público de un equipo y sí se mide. Es la ÚNICA lista: de aquí salen las rutas privadas del servidor
 * (`RUTAS_PRIVADAS`), las páginas sin medición (`medicionMeta.ts`) y la política de referente de abajo.
 * Una página nueva con enlace secreto se agrega aquí y queda cubierta en los tres sitios.
 */
export const RUTAS_CON_ENLACE_SECRETO = [
  '/t/', // ticket de soporte
  '/ride/', // viaje compartido en vivo
  '/receipt/', // recibo de viaje
  '/balance-receipt/', // recibo de una carga de saldo o de un pago de fiado (C-FIADO-RECIBO)
  '/deliver/', // entrega de un paquete
  '/contract/', // contrato para firmar
  '/order-status/', // pedido compartido en vivo
  '/driver-trip/', // ubicación en vivo del repartidor
  '/driver/join/', // invitación personal de una empresa a su conductor
  '/driver/lead/', // invitación personal de un líder
  '/driver/fleet/', // invitación personal de un restaurante a su repartidor
  '/precios/encuesta/', // voto de precios de un conductor
];

/**
 * Páginas que reciben su código secreto después del «?» (cambiar la clave, confirmar el correo, entrar
 * al equipo interno, crear la clave del Gerente). Rutas exactas, sin barra final.
 */
export const PAGINAS_CON_CODIGO_EN_LA_CONSULTA = [
  '/reset-password',
  '/confirm-email',
  '/team-invite',
  '/manager/password',
  '/gerente/password',
];

/**
 * Parámetros de la consulta que llevan un código secreto en CUALQUIER página. La invitación personal
 * de un líder abre la web de Driver con «/driver/?invitacion=<código>». «?equipo=» y «?conductor=» son
 * códigos públicos y no van aquí.
 */
export const PARAMETROS_CON_CODIGO = ['invitacion'];

/**
 * C-DATOS-FUERA-DE-LA-CONSULTA: datos de la persona que un enlace viejo todavía puede traer en la
 * consulta (dónde está y la dirección que escribió en la portada). La carga que llega con ellos no se
 * mide y solo deja viajar el origen; la app los quita de la barra al llegar.
 */
export function llevaDatosDeLaPersona(url: string): boolean {
  const u = new URL(url, 'https://divoox.com');
  return PARAMETROS_DE_LLEGADA.some((p) => !!u.searchParams.get(p));
}

/** ¿La dirección completa de esta página lleva algo que no debe salir de Divoox? */
export const noDebeSalir = (url: string): boolean =>
  llevaCodigoSecreto(url) || llevaDatosDeLaPersona(url);

/** ¿Esta dirección completa (ruta y consulta) lleva un código secreto? */
export function llevaCodigoSecreto(url: string): boolean {
  const u = new URL(url, 'https://divoox.com');
  return esEnlaceSecreto(u.pathname) || PARAMETROS_CON_CODIGO.some((p) => !!u.searchParams.get(p));
}

/** ¿Esta dirección lleva un código secreto? En español («/es/…») o en inglés. */
export function esEnlaceSecreto(ruta: string): boolean {
  const sinIdioma = ruta.startsWith('/es/') ? ruta.slice(3) : ruta;
  return (
    RUTAS_CON_ENLACE_SECRETO.some((p) => sinIdioma.startsWith(p)) ||
    PAGINAS_CON_CODIGO_EN_LA_CONSULTA.some((p) => sinIdioma === p || sinIdioma === `${p}/`)
  );
}

/** Los guiones de medición de terceros que la política de contenido deja cargar en las páginas públicas. */
export const GUIONES_DE_MEDICION = [
  'https://static.cloudflareinsights.com',
  'https://connect.facebook.net',
];

/**
 * C-LLAMADA-WEB (27 dic 2026, todos los países): las páginas donde se puede llamar, que son la web de la
 * app del cliente (/app) y la de Driver (/driver y las cargas del camionero). Ahí el botón «Llamar» existe
 * y fallaba siempre: el sitio negaba el micrófono y la conexión con el servicio de llamadas. El resto del
 * sitio, los paneles y las invitaciones que cuelgan de /driver siguen sin micrófono.
 */
export const dejaLlamar = (ruta: string): boolean =>
  !/^\/driver\/(join|fleet|lead)\//.test(ruta) &&
  (/^\/(app|driver)(\/|$)/.test(ruta) || cargaDeEnlace(ruta) !== null);
const SERVICIO_DE_LLAMADAS = 'https://*.livekit.cloud wss://*.livekit.cloud';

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
  // C-MAPA-EN-MARCO: el marco del mapa es la única página que se deja enmarcar, y solo por nuestro
  // propio sitio. Todo lo demás sigue sin poder enmarcarse.
  const esMarcoMapa = c.req.path === RUTA_MARCO_MAPA;
  h.set('X-Frame-Options', esMarcoMapa ? 'SAMEORIGIN' : 'DENY');
  // C-DRIVER-POCOS-MEGAS (17 dic 2026, todos los países): una respuesta de DATOS (JSON de /datos) no se
  // pinta ni se enmarca, así que la política larga de las páginas (más de 1 KB), los permisos y el
  // referente no le sirven y viajaban en CADA llamada de las apps (medido en el cable con HTTP/2: 480
  // bytes de cabeceras por llamada, contra 270 de una respuesta del borde sin las nuestras; con la app
  // sondeando cada 5 s son megas por hora para quien no tiene buen internet). Los datos llevan la política que recomienda OWASP para APIs (nada se carga, nadie
  // los enmarca) y las páginas conservan la completa.
  if (esRespuestaDeDatos(c.req.path, h.get('Content-Type'))) {
    h.set('Content-Security-Policy', CSP_DE_DATOS);
    return;
  }
  // C-ENLACE-SECRETO-NO-SALE: desde una página con código secreto solo viaja el origen («https://
  // divoox.com/»), nunca la dirección con su código. Con la política normal, tocar un enlace del menú
  // mandaba la dirección completa a la portada (mismo dominio), y de ahí la leía la medición. Se deja
  // el origen, y no «no-referrer», porque la verificación anti-robots de esas páginas lo necesita
  // para saber en qué sitio está.
  h.set(
    'Referrer-Policy',
    noDebeSalir(c.req.url) ? 'strict-origin' : 'strict-origin-when-cross-origin',
  );
  const conLlamadas = dejaLlamar(c.req.path);
  h.set(
    'Permissions-Policy',
    `camera=(), microphone=(${conLlamadas ? 'self' : ''}), geolocation=(self), payment=(self)`,
  );
  const politica =
    // C-CSP-VISTA-PREVIA (14 nov 2026): `blob:` en imágenes (la vista previa del comprobante que se
    // elige antes de subirlo). C-MAPA-GOOGLE-WEB (14 nov 2026): Google Maps en script y connect; el
    // mapa vectorial dibuja con WebGL en trabajadores creados desde `blob:` y pide teselas y datos a
    // *.googleapis.com, *.gstatic.com y *.google.com (política recomendada en la documentación
    // oficial de CSP de Maps JavaScript API). Sin 'unsafe-eval'. C-DOCS-VIDEO (19 nov 2026): el
    // reproductor de YouTube sin cookies, para los videos de Docs que tengan su identificador.
    // C-META-MEDICION (30 nov 2026): el píxel de Meta (fbevents.js de connect.facebook.net; manda a
    // www.facebook.com/tr con imagen o con fetch).
    "default-src 'self'; script-src 'self' https://js.stripe.com https://connect-js.stripe.com https://challenges.cloudflare.com https://static.cloudflareinsights.com https://maps.googleapis.com https://maps.gstatic.com https://connect.facebook.net 'wasm-unsafe-eval'; " +
    "media-src 'self' data:; frame-src 'self' https://js.stripe.com https://connect-js.stripe.com https://challenges.cloudflare.com https://www.youtube-nocookie.com; img-src 'self' data: blob: https:; " +
    `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; connect-src 'self' https://api.stripe.com https://maps.googleapis.com https://maps.gstatic.com https://*.googleapis.com https://*.gstatic.com https://*.google.com https://www.facebook.com https://connect.facebook.net data: blob:${conLlamadas ? ` ${SERVICIO_DE_LLAMADAS}` : ''}; worker-src 'self' blob:; frame-ancestors 'none'`;
  // C-ENLACE-SECRETO-NO-SALE: en una página con código secreto no corre ningún guion de medición de
  // terceros. La analítica de Cloudflare la pone la red en todas las páginas, no nuestro código, y
  // manda la ruta completa de la página (observado el 25 dic 2026): ahí va el código. Sin su origen
  // en `script-src`, el navegador no la carga. Tampoco el píxel de Meta, por si llegara por otro lado.
  h.set(
    'Content-Security-Policy',
    (llevaCodigoSecreto(c.req.url) || esMarcoMapa
      ? GUIONES_DE_MEDICION.reduce((p, origen) => p.replace(` ${origen}`, ''), politica)
      : politica
    ).replace(
      "frame-ancestors 'none'",
      esMarcoMapa ? "frame-ancestors 'self'" : "frame-ancestors 'none'",
    ),
  );
};

/**
 * C-TOPE-POR-RED (24 dic 2026, auditoría de seguridad): los topes contaban por dirección completa.
 * En IPv6 cada cliente recibe un bloque entero (un /64, millones de millones de direcciones): con
 * cambiar de dirección en cada petición se saltaba el tope del login, de los códigos y del registro.
 * Como hacen los grandes [DOC: Cloudflare «rate limiting best practices», que agrupa IPv6 por /64],
 * una dirección IPv6 cuenta por sus primeros cuatro grupos. IPv4 queda igual.
 */
export function redDeIp(ip: string | null | undefined): string {
  const limpia = (ip ?? '').trim().toLowerCase();
  if (!limpia) return 'desconocida';
  if (!limpia.includes(':')) return limpia;
  // IPv4 envuelta en IPv6 (::ffff:1.2.3.4): cuenta como la IPv4.
  const envuelta = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(limpia);
  if (envuelta?.[1]) return envuelta[1];
  const [cabeza = '', cola] = limpia.split('::');
  const izq = cabeza ? cabeza.split(':') : [];
  const der = cola !== undefined && cola ? cola.split(':') : [];
  const faltan = cola !== undefined ? Math.max(0, 8 - izq.length - der.length) : 0;
  const grupos = [...izq, ...Array.from({ length: faltan }, () => '0'), ...der];
  if (grupos.length !== 8 || grupos.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return limpia;
  return `${grupos
    .slice(0, 4)
    .map((g) => g.replace(/^0+(?=.)/, ''))
    .join(':')}::/64`;
}

/** La red de quien llama, para la llave de un tope. */
export const redDeLaPeticion = (c: Context): string => redDeIp(c.req.header('cf-connecting-ip'));

/**
 * Límite de intentos por IP y ruta. Vive en memoria del aislado: frena ráfagas
 * de un mismo origen. Para el login y los pagos se refuerza con Turnstile.
 */
export function limiteIntentos(
  maximo: number,
  ventanaMs: number,
  quien: (c: Context) => string = redDeLaPeticion,
): MiddlewareHandler {
  const registro = new Map<string, { cuenta: number; desde: number }>();
  return async (c, next) => {
    const llave = `${quien(c)}:${c.req.path}`;
    const ahora = Date.now();
    const r = registro.get(llave);
    if (!r || ahora - r.desde > ventanaMs) {
      registro.set(llave, { cuenta: 1, desde: ahora });
    } else if (++r.cuenta > maximo) {
      return c.json(
        {
          error: enIdiomaDePeticion(
            'Demasiados intentos. Espera un momento y vuelve a probar.',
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
 * C-TOPE-POR-CUENTA (24 dic 2026, auditoría): cuenta en la base un intento de una llave propia (una
 * cuenta, un Gerente) dentro de una ventana, en una sola sentencia, y devuelve cuántos lleva. Sirve
 * para topes que no dependen de la red de quien llama: cambiar de dirección no los salta.
 */
export async function contarIntento(
  db: D1Database,
  llave: string,
  ventanaSegundos: number,
): Promise<number> {
  const vencida = `datetime('now', '-${Math.max(1, Math.round(ventanaSegundos))} seconds')`;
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
  return Number(fila?.cuenta ?? 0);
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
    const llave = `${redDeLaPeticion(c)}:${c.req.path}`;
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

/** La cookie de la sesión en la web (COOKIE_SESION de sesion.ts). */
const GALLETA_SESION = /(?:^|; )tumbite_sesion=([^;]+)/;

/** Huella corta (FNV-1a) del token de la sesión: el límite nunca guarda el token en sí. */
function huellaToken(token: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < token.length; i++) {
    h ^= token.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/**
 * Límite por CUENTA (la sesión de la cabecera o de la cookie) y ruta, con un techo aparte para toda
 * la red. Sin sesión, la red cuenta como una cuenta. En memoria del aislado, como limiteIntentos.
 */
export function limiteIntentosPorCuenta(
  maximoCuenta: number,
  maximoRed: number,
  ventanaMs: number,
): MiddlewareHandler {
  const token = (c: Context) => {
    const auth = c.req.header('authorization') ?? '';
    return auth.startsWith('Bearer ')
      ? auth.slice(7).trim()
      : (GALLETA_SESION.exec(c.req.header('cookie') ?? '')?.[1] ?? '');
  };
  const ip = (c: Context) => c.req.header('cf-connecting-ip') ?? 'desconocida';
  const porRed = limiteIntentos(maximoRed, ventanaMs, (c) => `red-${ip(c)}`);
  const porCuenta = limiteIntentos(maximoCuenta, ventanaMs, (c) => {
    const t = token(c);
    return t ? `cuenta-${huellaToken(t)}` : ip(c);
  });
  return async (c, next) => {
    // Sin sesión, la red cuenta como una cuenta (lo de siempre).
    if (!token(c)) return porCuenta(c, next);
    let paso = false;
    const frenoRed = await porRed(c, async () => {
      paso = true;
    });
    if (!paso) return frenoRed;
    return porCuenta(c, next);
  };
}

/**
 * C-FOTOS-POR-CUENTA (14 dic 2026): cada foto de un plato son tres subidas. Contaba 30 por RED y en
 * Venezuela muchos celulares comparten la dirección del operador o el wifi de una reunión: diez
 * dueños subiendo su carta a la vez se trababan. Ahora, 90 por cuenta (30 fotos por minuto) y un
 * techo de 600 por red, que solo frena un abuso.
 */
export const limiteFotosComercio = limiteIntentosPorCuenta(90, 600, 60_000);

import { Hono } from 'hono';
import { puedeSalir } from './destinosDePruebas';
import { z } from 'zod';
import type { Env } from './env';
import { sha256 } from './cripto';
import { type Variables, base, exigir, leerToken } from './sesion';
import { ErrorDatos, leerCuerpo } from './validar';

/**
 * C-AVISOS-WEB (13 nov 2026) — todos los países, urgente para Venezuela. Avisos al celular para las
 * apps instaladas desde el navegador (/app, /driver, /restaurant): el estándar Web Push (RFC 8030),
 * firmado con VAPID (RFC 8292, ES256) y cifrado aes128gcm (RFC 8291). Sin bibliotecas: la API Web
 * Crypto del Worker. Sin las llaves VAPID todo queda apagado sin errores (canario «pendiente»).
 *
 * Presupuesto (regla de la nube): suscribirse = UNA escritura (INSERT … ON CONFLICT); mirar no
 * escribe; un aviso solo lee las suscripciones de la persona y escribe únicamente si el servicio
 * responde 404/410 (la borra), igual que el canal de Expo con DeviceNotRegistered.
 */

const codificador = new TextEncoder();
/** Texto a bytes con su propio ArrayBuffer (lo que piden los tipos de Web Crypto). */
const enc = { encode: (t: string) => new Uint8Array(codificador.encode(t)) };
const TAMANO_REGISTRO = 4096;
/** Lo que cabe en un aviso cifrado de un solo registro (4096 − cabecera − etiqueta − delimitador). */
const MAX_TEXTO = 3000;
const SUJETO_POR_DEFECTO = 'mailto:soporte@windoce.com';

export function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function desdeB64url(texto: string): Uint8Array<ArrayBuffer> {
  const s = texto.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function unir(...partes: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const r = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of partes) {
    r.set(p, i);
    i += p.length;
  }
  return r;
}

async function hkdf(
  sal: Uint8Array<ArrayBuffer>,
  ikm: Uint8Array<ArrayBuffer>,
  info: Uint8Array<ArrayBuffer>,
  bytes: number,
) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'HKDF', hash: 'SHA-256', salt: sal, info },
      k,
      bytes * 8,
    ),
  );
}

/** Los tipos del Worker llaman «$public» a la llave del otro lado; el motor espera «public». */
const ecdhCon = (otra: CryptoKey) =>
  ({ name: 'ECDH', public: otra }) as unknown as SubtleCryptoDeriveKeyAlgorithm;

/** JWK de una llave P-256 a partir de su forma pública sin comprimir (65 bytes) y su `d`. */
function jwk(publica: Uint8Array, d: string): JsonWebKey {
  return {
    kty: 'EC',
    crv: 'P-256',
    x: b64url(publica.slice(1, 33)),
    y: b64url(publica.slice(33, 65)),
    d,
    ext: true,
  };
}

/**
 * Cifra el texto para UNA suscripción (RFC 8291, aes128gcm, un registro). `fijo` solo lo usan las
 * pruebas para reproducir el ejemplo publicado de la RFC; en uso real la sal y la llave efímera son
 * nuevas en cada aviso.
 */
export async function cifrarAvisoWeb(
  texto: Uint8Array,
  p256dh: string,
  auth: string,
  fijo?: { sal: Uint8Array<ArrayBuffer>; privada: string; publica: string },
): Promise<Uint8Array<ArrayBuffer>> {
  const uaPub = desdeB64url(p256dh);
  const curva = { name: 'ECDH', namedCurve: 'P-256' } as const;
  let asPriv: CryptoKey;
  let asPub: Uint8Array<ArrayBuffer>;
  if (fijo) {
    asPub = desdeB64url(fijo.publica);
    asPriv = await crypto.subtle.importKey('jwk', jwk(asPub, fijo.privada), curva, false, [
      'deriveBits',
    ]);
  } else {
    const par = (await crypto.subtle.generateKey(curva, true, ['deriveBits'])) as CryptoKeyPair;
    asPriv = par.privateKey;
    asPub = new Uint8Array((await crypto.subtle.exportKey('raw', par.publicKey)) as ArrayBuffer);
  }
  const uaKey = await crypto.subtle.importKey('raw', uaPub, curva, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits(ecdhCon(uaKey), asPriv, 256));
  const ikm = await hkdf(
    desdeB64url(auth),
    ecdh,
    unir(enc.encode('WebPush: info\0'), uaPub, asPub),
    32,
  );
  const sal = fijo?.sal ?? crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(sal, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(sal, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const clave = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  // Un solo registro: el texto y el delimitador 0x02 (último registro), sin relleno.
  const cifrado = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: nonce },
      clave,
      unir(new Uint8Array(texto), Uint8Array.of(2)),
    ),
  );
  const cab = new Uint8Array(21 + asPub.length);
  cab.set(sal, 0);
  new DataView(cab.buffer).setUint32(16, TAMANO_REGISTRO);
  cab[20] = asPub.length;
  cab.set(asPub, 21);
  return unir(cab, cifrado);
}

/** Cabecera Authorization con VAPID (RFC 8292): JWT ES256 para el origen del servicio, 12 horas. */
export async function cabeceraVapid(
  endpoint: string,
  publica: string,
  privada: string,
  sujeto: string,
  ahora = Date.now(),
): Promise<string> {
  const cab = b64url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const cuerpo = b64url(
    enc.encode(
      JSON.stringify({
        aud: new URL(endpoint).origin,
        exp: Math.floor(ahora / 1000) + 12 * 3600,
        sub: sujeto,
      }),
    ),
  );
  const llave = await crypto.subtle.importKey(
    'jwk',
    jwk(desdeB64url(publica), privada),
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
  // Web Crypto entrega la firma como r‖s (64 bytes), que es lo que pide JWS.
  const firma = new Uint8Array(
    await crypto.subtle.sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      llave,
      enc.encode(`${cab}.${cuerpo}`),
    ),
  );
  return `vapid t=${cab}.${cuerpo}.${b64url(firma)}, k=${publica}`;
}

/** Las dos llaves puestas (pública como variable del sitio y privada como secreto). */
export function avisosWebConfigurado(env: Env): boolean {
  return Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
}

/**
 * Revisión C-AVISOS-WEB: el canario mira una VENTANA, no el último error (un endpoint falso que
 * responde 400 dejaba el rojo fijo hasta reiniciar el Worker). Se recuerdan los envíos de los
 * últimos minutos; hay error solo si los últimos fallaron todos y a servicios distintos.
 */
const VENTANA_MS = 10 * 60_000;
const FALLOS_PARA_ROJO = 2;
let recientes: { cuando: number; host: string; ok: boolean }[] = [];
/** Endpoints que respondieron 400/403 (en este Worker): al tercero se borran. */
const rechazos = new Map<string, number>();
const RECHAZOS_PARA_BORRAR = 3;

function anotar(endpoint: string, ok: boolean, motivo?: string) {
  const ahora = Date.now();
  let host: string;
  try {
    host = new URL(endpoint).hostname;
  } catch {
    host = endpoint;
  }
  recientes = [
    ...recientes.filter((r) => ahora - r.cuando < VENTANA_MS),
    { cuando: ahora, host, ok },
  ].slice(-20);
  if (!ok) console.error('avisos web:', motivo ?? 'fallo');
}

/** Topes del canal web (los usan las pruebas). */
export const avisosWebInterno = { TOPE_MS: 4000, MAX_POR_USUARIO: 10 };

type Transporte = (url: string, init: RequestInit) => Promise<Response>;
let transporte: Transporte = (u, i) => fetch(u, i);
/** Solo para pruebas: ninguna prueba le pega a un servicio de avisos real. */
export function usarTransporteAvisosWeb(t: Transporte | null) {
  transporte = t ?? ((u, i) => fetch(u, i));
  recientes = [];
  rechazos.clear();
}

/**
 * Los servicios de avisos de los navegadores (Chrome/Android, Safari/iPhone, Firefox, Edge). Solo a
 * esos se manda: así nadie puede usar el servidor para llamar a otra dirección registrando una
 * «suscripción» falsa.
 */
const SERVICIOS_EXACTOS = new Set(['fcm.googleapis.com', 'android.googleapis.com']);
const SERVICIOS_DOMINIO = ['push.apple.com', 'push.services.mozilla.com', 'notify.windows.com'];
export function esServicioDeAvisos(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    const h = u.hostname;
    return (
      u.protocol === 'https:' &&
      !u.port &&
      (SERVICIOS_EXACTOS.has(h) || SERVICIOS_DOMINIO.some((d) => h === d || h.endsWith(`.${d}`)))
    );
  } catch {
    return false;
  }
}

/** C-AVISOS-IDIOMA: el idioma que dice la app (cuerpo o cabecera x-idioma); null si no lo dice. */
export function idiomaDeLaApp(
  delCuerpo: string | undefined,
  cabecera: string | undefined,
): 'es' | 'en' | null {
  for (const x of [delCuerpo, cabecera]) {
    const v = (x ?? '').toLowerCase();
    if (v.startsWith('es')) return 'es';
    if (v.startsWith('en')) return 'en';
  }
  return null;
}

export type AvisoWeb = {
  titulo: string;
  cuerpo: string;
  datos?: Record<string, string>;
  /** C-OFERTA-NO-DISPONIBLE: segundos que sirve el aviso; pasado eso el servicio no lo entrega. */
  vigenciaSegundos?: number;
};

/** Un envío a UNA suscripción. Devuelve 1 si el servicio lo aceptó. Nunca lanza. */
async function enviarUno(
  env: Env,
  db: D1Database,
  s: { endpoint: string; p256dh: string; auth: string },
  texto: Uint8Array,
  ttl = 3600,
): Promise<number> {
  // C-PRUEBAS-SOLO-AUTORIZADOS: antes de llamar al servicio; no cuenta como rechazo ni borra nada.
  if (!(await puedeSalir(env, 'web', s.endpoint))) return 0;
  try {
    const res = await transporte(s.endpoint, {
      method: 'POST',
      headers: {
        authorization: await cabeceraVapid(
          s.endpoint,
          env.VAPID_PUBLIC_KEY as string,
          env.VAPID_PRIVATE_KEY as string,
          env.VAPID_SUBJECT ?? SUJETO_POR_DEFECTO,
        ),
        'content-encoding': 'aes128gcm',
        'content-type': 'application/octet-stream',
        // Un pedido de hace una hora ya no sirve: el servicio lo descarta pasado este tiempo. Una
        // oferta, a los segundos que dura (C-OFERTA-NO-DISPONIBLE).
        ttl: String(Math.max(0, Math.round(ttl))),
        urgency: 'high',
      },
      body: await cifrarAvisoWeb(texto, s.p256dh, s.auth),
      // La lista de servicios solo protege la primera llamada: una redirección NO se sigue.
      redirect: 'manual',
      signal: AbortSignal.timeout(avisosWebInterno.TOPE_MS),
    });
    if (res.status === 404 || res.status === 410) {
      // El navegador ya no tiene esa suscripción (app quitada, permiso retirado): se borra.
      await db.prepare('DELETE FROM suscripciones_web WHERE endpoint = ?').bind(s.endpoint).run();
      return 0;
    }
    if (res.status === 400 || res.status === 403) {
      // Mal formada o firmada con otra llave: al tercer rechazo se borra (sin escribir antes).
      const n = (rechazos.get(s.endpoint) ?? 0) + 1;
      rechazos.set(s.endpoint, n);
      if (n >= RECHAZOS_PARA_BORRAR) {
        rechazos.delete(s.endpoint);
        await db.prepare('DELETE FROM suscripciones_web WHERE endpoint = ?').bind(s.endpoint).run();
      }
      anotar(s.endpoint, false, `el servicio de avisos rechazó la suscripción (${res.status})`);
      return 0;
    }
    if (!res.ok) {
      // Incluye un 3xx: con redirect manual no se sigue y cuenta como fallo.
      anotar(s.endpoint, false, `el servicio de avisos respondió ${res.status}`);
      return 0;
    }
    rechazos.delete(s.endpoint);
    anotar(s.endpoint, true);
    return 1;
  } catch (e) {
    anotar(s.endpoint, false, `no se pudo mandar: ${String(e)}`);
    return 0;
  }
}

/**
 * Manda el aviso a todas las apps web de la persona (como mucho 10). Nunca lanza ni frena el flujo:
 * un fallo queda en el canario. Sin llaves, no hace nada (ni siquiera lee). Si la petición trae
 * contexto de ejecución (`ESPERAR_DESPUES`, el waitUntil del Worker), los envíos van DESPUÉS de
 * responder y esto devuelve cuántos quedaron en camino; si no, cada llamada tiene tope de 4 s.
 */
export async function notificarWeb(
  env: Env,
  db: D1Database,
  usuarioId: string,
  aviso: AvisoWeb | ((idioma: 'es' | 'en') => AvisoWeb),
  /** C-CUENTA-UNICA-AVISOS: solo los navegadores de la app de ese papel (el panel recibe todo). */
  app: 'cliente' | 'repartidor' | 'restaurante' | null = null,
): Promise<number> {
  if (!avisosWebConfigurado(env)) return 0;
  try {
    // C-AVISOS-IDIOMA: cada navegador recibe el aviso en el idioma de su app (si no lo dijo, el de
    // la cuenta; si nada se sabe, inglés).
    const { results } = await db
      .prepare(
        `SELECT s.endpoint, s.p256dh, s.auth, s.idioma, u.idioma AS idioma_cuenta FROM suscripciones_web s
           LEFT JOIN usuarios u ON u.id = s.usuario_id WHERE s.usuario_id = ?1
            AND (?2 IS NULL OR s.app IN (?2, 'panel'))
          ORDER BY s.creado_en DESC, s.rowid DESC LIMIT ${avisosWebInterno.MAX_POR_USUARIO}`,
      )
      .bind(usuarioId, app)
      .all<{
        endpoint: string;
        p256dh: string;
        auth: string;
        idioma: string | null;
        idioma_cuenta: string | null;
      }>();
    if (!results.length) return 0;
    const textoEn = (i: 'es' | 'en') => {
      const a = typeof aviso === 'function' ? aviso(i) : aviso;
      return enc.encode(
        JSON.stringify({
          titulo: a.titulo.slice(0, 200),
          cuerpo: a.cuerpo.slice(0, 600),
          datos: a.datos ?? {},
        }).slice(0, MAX_TEXTO),
      );
    };
    const idiomaDe = (x: string | null, cuenta: string | null): 'es' | 'en' =>
      x === 'es' || x === 'en' ? x : cuenta === 'es' || cuenta === 'en' ? cuenta : 'en';
    const vigencia = (typeof aviso === 'function' ? aviso('es') : aviso).vigenciaSegundos;
    const todo = Promise.all(
      results.map((s) =>
        enviarUno(env, db, s, textoEn(idiomaDe(s.idioma, s.idioma_cuenta)), vigencia ?? 3600),
      ),
    ).then((r) => r.reduce<number>((n, x) => n + x, 0));
    if (env.ESPERAR_DESPUES) {
      try {
        env.ESPERAR_DESPUES(todo);
        return results.length;
      } catch {
        // Sin contexto válido: se espera aquí, con el tope de cada llamada.
      }
    }
    return await todo;
  } catch (e) {
    anotar('lectura', false, `no se pudieron leer las suscripciones: ${String(e)}`);
    return 0;
  }
}

/**
 * Canario: sin llaves «pendiente». «error» solo si los últimos envíos de los últimos minutos
 * fallaron todos y a más de un servicio (un endpoint falso no basta para encender el rojo).
 */
export function saludAvisosWeb(env: Env): 'ok' | 'error' | 'pendiente' {
  if (!avisosWebConfigurado(env)) return 'pendiente';
  const ahora = Date.now();
  const ultimos = recientes.filter((r) => ahora - r.cuando < VENTANA_MS).slice(-4);
  const fallidos: typeof ultimos = [];
  for (let i = ultimos.length - 1; i >= 0; i--) {
    const r = ultimos.at(i);
    if (!r || r.ok) break;
    fallidos.push(r);
  }
  const hosts = new Set(fallidos.map((r) => r.host));
  return fallidos.length >= FALLOS_PARA_ROJO && hosts.size >= 2 ? 'error' : 'ok';
}

const esquemaSuscripcion = z.object({
  endpoint: z
    .string()
    .max(1000)
    .refine(esServicioDeAvisos, { error: 'Ese destino de avisos no es válido.' }),
  keys: z.object({
    p256dh: z.string().regex(/^[A-Za-z0-9_-]{86,88}$/),
    auth: z.string().regex(/^[A-Za-z0-9_-]{20,24}$/),
  }),
  app: z.enum(['cliente', 'repartidor', 'restaurante', 'panel']),
  // C-AVISOS-IDIOMA: el idioma de la app en ese navegador (si no viene, el de la cabecera x-idioma).
  idioma: z.enum(['es', 'en']).optional(),
});
const esquemaBaja = z.object({ endpoint: z.string().max(1000) });

export const rutasAvisosWeb = new Hono<{ Bindings: Env; Variables: Variables }>();

/** La llave pública (la usa la app si no la trae compilada). Solo lee el entorno. */
rutasAvisosWeb.get('/llave', (c) =>
  c.json({ llave: avisosWebConfigurado(c.env) ? (c.env.VAPID_PUBLIC_KEY as string) : null }),
);

/**
 * Guarda la suscripción del navegador con su usuario y su app. Quien tiene el endpoint (secreto e
 * imposible de adivinar) tiene ese navegador: si estaba a nombre de otra cuenta que no cerró sesión,
 * pasa a la que entra ahora.
 */
rutasAvisosWeb.post('/suscripcion', async (c) => {
  const u = exigir(c);
  if (!avisosWebConfigurado(c.env))
    throw new ErrorDatos('Los avisos en el navegador todavía no están encendidos.', undefined, 409);
  const d = await leerCuerpo(c, esquemaSuscripcion);
  const idioma = idiomaDeLaApp(d.idioma, c.req.header('x-idioma'));
  // La sesión que la registró: al cerrarla, vencer o borrarla, la suscripción se borra con ella
  // (disparador suscripciones_web_sin_sesion), sin depender del navegador.
  const token = leerToken(c);
  const sesion = token ? await sha256(token) : null;
  const db = base(c);
  await db.batch([
    db
      .prepare(
        `INSERT INTO suscripciones_web (endpoint, usuario_id, app, p256dh, auth, sesion_id, idioma) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(endpoint) DO UPDATE SET usuario_id = excluded.usuario_id, app = excluded.app,
           p256dh = excluded.p256dh, auth = excluded.auth, sesion_id = excluded.sesion_id, idioma = excluded.idioma
         WHERE suscripciones_web.usuario_id != excluded.usuario_id OR suscripciones_web.app != excluded.app
           OR suscripciones_web.p256dh != excluded.p256dh OR suscripciones_web.auth != excluded.auth
           OR suscripciones_web.sesion_id IS NOT excluded.sesion_id
           OR suscripciones_web.idioma IS NOT excluded.idioma`,
      )
      .bind(d.endpoint, u.id, d.app, d.keys.p256dh, d.keys.auth, sesion, idioma),
    // Tope por persona: al pasarlo se borran las más viejas (nadie llena la tabla de destinos).
    db
      .prepare(
        `DELETE FROM suscripciones_web WHERE usuario_id = ? AND endpoint NOT IN (
           SELECT endpoint FROM suscripciones_web WHERE usuario_id = ?
            ORDER BY creado_en DESC, rowid DESC LIMIT ${avisosWebInterno.MAX_POR_USUARIO})`,
      )
      .bind(u.id, u.id),
    // C-AVISOS-IDIOMA: el idioma de la app también es el de la cuenta (correos y SMS); no escribe si ya es ese.
    ...(idioma
      ? [
          db
            .prepare('UPDATE usuarios SET idioma = ?1 WHERE id = ?2 AND idioma IS NOT ?1')
            .bind(idioma, u.id),
        ]
      : []),
  ]);
  return c.json({ ok: true });
});

/** Al cerrar sesión (o al apagar los avisos): se borra. Solo la suya. */
rutasAvisosWeb.delete('/suscripcion', async (c) => {
  const u = exigir(c);
  const d = await leerCuerpo(c, esquemaBaja);
  await base(c)
    .prepare('DELETE FROM suscripciones_web WHERE endpoint = ? AND usuario_id = ?')
    .bind(d.endpoint, u.id)
    .run();
  return c.json({ ok: true });
});

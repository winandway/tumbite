import { RUTA_MARCO_MAPA } from '@tumbite/compartido/src/marcoMapa';
import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from './env';
import {
  limiteIntentos,
  noDebeSalir,
  PAGINAS_CON_CODIGO_EN_LA_CONSULTA,
  RUTAS_CON_ENLACE_SECRETO,
} from './seguridad';
import type { Variables } from './sesion';

/**
 * C-META-MEDICION (30 nov 2026, orden de Richard para la campaña de Meta del 12 dic, Ciudad Guayana)
 * — todos los países. Cómo miden las grandes apps de transporte sus anuncios de Meta: el píxel en la
 * web, la API de Conversiones en el servidor con el MISMO `event_id` (Meta junta los dos y no los
 * cuenta doble) y el SDK en las apps. Documentación pública de Meta: «Conversions API»,
 * «Deduplicate Pixel and Server Events», «Customer Information Parameters».
 *
 * - La web: el servidor pone en el `<head>` de cada página pública el guion `/medicion.js` (sin
 *   código en línea, por la política de seguridad) y, si hay `META_PIXEL_ID`, el ID del píxel en una
 *   etiqueta. El panel interno y las páginas privadas no se miden.
 * - La API de Conversiones solo sale con `META_CAPI_TOKEN`. Sin token, nada sale y nada falla.
 * - Nada de esto escribe en la base (presupuesto de escrituras): el origen se guarda solo al crear
 *   la cuenta, en la misma fila del registro.
 */

export const VERSION_GRAPH = 'v21.0';

/** Las páginas que NO se miden: el panel del equipo y lo privado (tickets, viaje compartido). */
// Las mismas que RUTAS_PRIVADAS de app.ts (el seguimiento de una entrega también es privado).
// C-ENLACE-SECRETO-NO-SALE (25 dic 2026, hallazgo del dueño del módulo web): una página que se abre con
// un enlace secreto (en la ruta o después del «?»: cambiar la clave, confirmar el correo…) nunca se mide:
// medirla le entregaría ese enlace a Meta. Salen de la lista única de seguridad.ts.
const SIN_MEDICION = [
  RUTA_MARCO_MAPA, // C-MAPA-EN-MARCO: el marco del mapa no es una visita
  '/panel',
  '/agent',
  '/agente',
  '/carga', // C-CAMIONES-AVISO-DICE-DONDE: la carga del camionero, con su cuenta
  '/cargas',
  ...RUTAS_CON_ENLACE_SECRETO.map((p) => p.slice(0, -1)),
  ...PAGINAS_CON_CODIGO_EN_LA_CONSULTA,
];

export function seMide(ruta: string): boolean {
  const sinIdioma = ruta === '/es' || ruta.startsWith('/es/') ? ruta.slice(3) || '/' : ruta;
  return !SIN_MEDICION.some((p) => sinIdioma === p || sinIdioma.startsWith(`${p}/`));
}

// C-META-FUERA-DE-LA-APP (1 dic 2026): las páginas que las apps abren dentro de su vista web
// (PaginaEnApp: privacidad, términos, guías, recuperar la clave, borrar la cuenta, soporte) van sin
// píxel. Las compilaciones nuevas además marcan su agente con «DivooxApp» y medicion.js no carga Meta
// ahí; esta lista cubre las compilaciones viejas. Por dirección y no por agente: la página se guarda
// en caché y la misma copia la ven todos.
const SIN_PIXEL = [
  '/privacy',
  '/terms',
  '/driver-terms',
  '/docs',
  '/forgot-password',
  '/delete-account',
  '/sms-consent',
  '/support',
];

export function llevaPixel(ruta: string): boolean {
  const sinIdioma = ruta === '/es' || ruta.startsWith('/es/') ? ruta.slice(3) || '/' : ruta;
  return !SIN_PIXEL.some((p) => sinIdioma === p || sinIdioma.startsWith(`${p}/`));
}

/** Pone el guion de medición (y el ID del píxel, si hay) en el `<head>` de una página HTML. */
export function conMedicion(
  res: Response,
  ruta: string,
  env: Pick<Env, 'META_PIXEL_ID' | 'META_TEST_EVENT_CODE'>,
  /** La dirección completa: con un código secreto en la consulta, la página tampoco se mide. */
  url?: string,
): Response {
  if (!res.headers.get('content-type')?.includes('text/html')) return res;
  if (typeof HTMLRewriter === 'undefined' || !seMide(ruta)) return res;
  // C-ENLACE-SECRETO-NO-SALE: «/driver/?invitacion=<código>» es una página que sí se mide, menos
  // cuando llega con el código de una invitación personal.
  // C-DATOS-FUERA-DE-LA-CONSULTA: tampoco con la ubicación o la dirección de la persona.
  if (url && noDebeSalir(url)) return res;
  const id =
    /^\d{10,20}$/.test(env.META_PIXEL_ID ?? '') && llevaPixel(ruta) ? env.META_PIXEL_ID : null;
  return new HTMLRewriter()
    .on('head', {
      element(e) {
        e.append(
          (id ? `<meta name="divoox-meta-pixel" content="${id}">` : '') +
            // C-META-SOLO-PRODUCCION (1 dic 2026): con código de prueba el sitio es de pruebas; el
            // píxel del navegador solo mide si la pestaña se abrió desde «Probar eventos».
            (id && env.META_TEST_EVENT_CODE ? '<meta name="divoox-meta-prueba" content="1">' : '') +
            '<script src="/medicion.js" defer></script>',
          { html: true },
        );
      },
    })
    .transform(res);
}

// ——— Cookies y origen ———

export function leerCookie(cabecera: string | null | undefined, nombre: string): string | null {
  for (const parte of (cabecera ?? '').split(';')) {
    const i = parte.indexOf('=');
    if (i < 0) continue;
    if (parte.slice(0, i).trim() === nombre) {
      const v = parte.slice(i + 1).trim();
      try {
        return decodeURIComponent(v);
      } catch {
        return v;
      }
    }
  }
  return null;
}

/** El origen de una cuenta: de qué anuncio, campaña o equipo llegó. */
export type Origen = {
  utm_source: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  fbclid: string | null;
  team_code: string | null;
  install_referrer: string | null;
};

const corto = (v: unknown, max = 120): string | null => {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return s && /^[\w.\-~%:+ ]+$/u.test(s) ? s.slice(0, max) : null;
};
/** El referrer tal cual (para revisarlo después), solo con caracteres de una dirección. */
// C-META-ORIGEN-PLAY (1 dic 2026): el referrer de un anuncio de Meta trae en utm_content su JSON cifrado
// (llaves, comillas, comas). Antes un solo carácter así hacía perder el referrer entero; ahora lo raro
// se guarda codificado (%7B…), nunca crudo: ni HTML ni comillas llegan a la base.
const textoReferrer = (v: string | null | undefined): string | null => {
  const s = (v ?? '').trim().replace(/[^\w.\-~%:+=&/ ]/gu, (ch) => encodeURIComponent(ch));
  return s ? s.slice(0, 1000) : null;
};
const codigoEquipo = (v: unknown): string | null => {
  const s = corto(v, 40);
  return s && /^[A-Za-z0-9_-]{3,40}$/.test(s) ? s.toUpperCase() : null;
};

/**
 * Lee las marcas de una cadena tipo «utm_source=meta&utm_campaign=guayana» (la cookie `divoox_origen`
 * de la web o el Play Install Referrer de la app). `team` / `team_code` es el código de equipo.
 */
export function origenDeCadena(cadena: string | null | undefined, referrer = false): Origen {
  const p = new URLSearchParams((cadena ?? '').slice(0, 1000));
  return {
    utm_source: corto(p.get('utm_source')),
    utm_campaign: corto(p.get('utm_campaign')),
    utm_content: corto(p.get('utm_content')),
    fbclid: corto(p.get('fbclid'), 500),
    team_code: codigoEquipo(p.get('team') ?? p.get('team_code')),
    install_referrer: referrer ? textoReferrer(cadena) : null,
  };
}

/** Junta dos orígenes: manda el primero; el segundo llena lo que falte. */
export function juntarOrigen(a: Origen, b: Origen): Origen {
  return {
    utm_source: a.utm_source ?? b.utm_source,
    utm_campaign: a.utm_campaign ?? b.utm_campaign,
    utm_content: a.utm_content ?? b.utm_content,
    fbclid: a.fbclid ?? b.fbclid,
    team_code: a.team_code ?? b.team_code,
    install_referrer: a.install_referrer ?? b.install_referrer,
  };
}

export const hayOrigen = (o: Origen) => Object.values(o).some((v) => v !== null);

// ——— API de Conversiones ———

async function sha256(texto: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** `_fbc` de la cookie o, si la dirección trae `fbclid`, armada como pide Meta: fb.1.<ms>.<fbclid>. */
export function fbcDe(
  cookie: string | null,
  url: string | null,
  ahora = Date.now(),
  cookies?: string | null,
): string | null {
  if (cookie && /^fb\.\d\.\d+\..+/.test(cookie)) return cookie;
  let fbclid: string | null;
  try {
    fbclid = url ? new URL(url).searchParams.get('fbclid') : null;
  } catch {
    fbclid = null;
  }
  // C-META-ORIGEN-PLAY: si la página de ahora ya no trae fbclid (la persona siguió navegando), vale el
  // que quedó en la cookie propia `divoox_origen` al llegar del anuncio.
  fbclid ??= origenDeCadena(leerCookie(cookies ?? null, 'divoox_origen')).fbclid;
  return fbclid ? `fb.1.${ahora}.${fbclid}` : null;
}

export type Persona = {
  correo?: string | null;
  telefono?: string | null;
  nombre?: string | null;
  pais?: string | null;
  id?: string | null;
};

export type EventoMeta = {
  nombre: 'PageView' | 'ViewContent' | 'Lead' | 'CompleteRegistration';
  eventId: string;
  url: string | null;
  params?: Record<string, string>;
  persona?: Persona;
};

type DatosPeticion = { header: (n: string) => string | undefined };

/** El cuerpo exacto que se manda a Meta (separado para probarlo sin red). */
export async function cuerpoCapi(
  ev: EventoMeta,
  req: DatosPeticion,
  testCode?: string,
  ahora = Date.now(),
): Promise<Record<string, unknown>> {
  const cookies = req.header('cookie');
  const user: Record<string, unknown> = {
    client_ip_address: req.header('cf-connecting-ip') ?? undefined,
    client_user_agent: req.header('user-agent') ?? undefined,
  };
  const fbp = leerCookie(cookies, '_fbp');
  if (fbp && /^fb\.\d\.\d+\.\d+$/.test(fbp)) user.fbp = fbp;
  const fbc = fbcDe(leerCookie(cookies, '_fbc'), ev.url, ahora, cookies);
  if (fbc) user.fbc = fbc;
  const p = ev.persona;
  if (p?.correo) user.em = [await sha256(p.correo.trim().toLowerCase())];
  // El teléfono, solo dígitos y con su código de país (58… en Venezuela), como pide Meta.
  const digitos = (p?.telefono ?? '').replace(/\D/g, '');
  if (digitos.length >= 8) user.ph = [await sha256(digitos)];
  const partes = (p?.nombre ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (partes[0]) user.fn = [await sha256(partes[0])];
  if (partes.length > 1) user.ln = [await sha256(partes[partes.length - 1]!)];
  if (p?.pais && /^[A-Za-z]{2}$/.test(p.pais)) user.country = [await sha256(p.pais.toLowerCase())];
  if (p?.id) user.external_id = [await sha256(p.id)];
  const datos: Record<string, unknown> = {
    event_name: ev.nombre,
    event_time: Math.floor(ahora / 1000),
    event_id: ev.eventId,
    action_source: 'website',
    user_data: user,
  };
  if (ev.url) datos.event_source_url = ev.url;
  if (ev.params && Object.keys(ev.params).length) datos.custom_data = ev.params;
  return { data: [datos], ...(testCode ? { test_event_code: testCode } : {}) };
}

/**
 * Manda un evento a la API de Conversiones. Sin token no hace nada. Nunca lanza: lo que falla queda
 * en el registro de errores del servidor (la persona no se entera ni espera).
 */
export async function enviarCapi(
  env: Pick<Env, 'META_PIXEL_ID' | 'META_CAPI_TOKEN' | 'META_TEST_EVENT_CODE'>,
  ev: EventoMeta,
  req: DatosPeticion,
  pedir: typeof fetch = fetch,
): Promise<boolean> {
  if (!env.META_PIXEL_ID || !env.META_CAPI_TOKEN) return false;
  // Control Global de Privacidad: con la señal del navegador, nada sale a Meta (política, sección 3).
  if (req.header('sec-gpc') === '1') return false;
  try {
    const cuerpo = await cuerpoCapi(ev, req, env.META_TEST_EVENT_CODE);
    const r = await pedir(
      `https://graph.facebook.com/${VERSION_GRAPH}/${env.META_PIXEL_ID}/events?access_token=${encodeURIComponent(env.META_CAPI_TOKEN)}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(cuerpo),
      },
    );
    if (!r.ok) {
      console.error('meta-capi: rechazado', r.status, (await r.text()).slice(0, 300));
      return false;
    }
    return true;
  } catch (e) {
    console.error('meta-capi: sin respuesta', String(e).slice(0, 200));
    return false;
  }
}

/** Lo manda después de responder (waitUntil) si hay contexto; si no, lo espera. */
export async function enviarCapiDespues(env: Env, ev: EventoMeta, req: DatosPeticion) {
  const trabajo = enviarCapi(env, ev, req);
  if (env.ESPERAR_DESPUES) env.ESPERAR_DESPUES(trabajo);
  else await trabajo;
}

export const ID_EVENTO = /^[A-Za-z0-9_-]{8,64}$/;
export const nuevoIdEvento = () => crypto.randomUUID();

// ——— La ruta pública de la web ———

const texto = z
  .string()
  .max(60)
  .regex(/^[\w.\- ]*$/u);
const CuerpoEvento = z.object({
  evento: z.enum(['ViewContent', 'Lead']),
  eventId: z.string().regex(ID_EVENTO),
  url: z.url().max(1000).optional(),
  params: z
    .object({ content_name: texto.optional(), content_category: texto.optional() })
    .strict()
    .optional(),
});

/**
 * POST /datos/publico/meta-evento: la copia de servidor de los eventos que la web manda con el
 * píxel (ViewContent de /join y Lead del botón de Google Play). Sin sesión, sin base, con tope por IP.
 * La dirección tiene que ser de este mismo sitio.
 */
export const rutasMedicionMeta = new Hono<{ Bindings: Env; Variables: Variables }>();
rutasMedicionMeta.post('/publico/meta-evento', limiteIntentos(30, 60_000), async (c) => {
  const leido = CuerpoEvento.safeParse(await c.req.json().catch(() => null));
  if (!leido.success) return c.json({ ok: false }, 400);
  const d = leido.data;
  const host = new URL(c.req.url).host;
  const url = d.url && new URL(d.url).host === host ? d.url : null;
  await enviarCapiDespues(
    c.env,
    { nombre: d.evento, eventId: d.eventId, url, params: d.params },
    { header: (n) => c.req.header(n) },
  );
  return c.json({ ok: true });
});

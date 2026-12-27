import { Hono, type Context, type MiddlewareHandler } from 'hono';
import {
  CORREOS_SOPORTE,
  CABECERA_PAIS_SIMULADO,
  CODIGO_REGION_NO_DISPONIBLE,
  COOKIE_PAIS_SIMULADO,
  ESTADO_REGION_NO_DISPONIBLE,
  type LugarConexion,
  jurisdiccionBloqueada,
  lugarSimulado,
  TEXTO_SIN_SERVICIO_EN_LUGAR,
  lugarBloqueado,
  lugarBloqueadoEnDatos,
  textosRegionNoDisponible,
} from '@tumbite/compartido';
import type { Env } from './env';
import { entornoDe } from './entorno';
import { idiomaDeLaPeticion } from './mensajesEn';
import type { Stripe } from './stripe';
import { errorLugarBloqueado, esEmergencia } from './validar';

/**
 * C-GEOBLOQUEO-SANCIONES (16 dic 2026, Stripe por Gerencia) — todos los países.
 *
 * El control real que pidió Stripe para liberar los pagos: desde Cuba, Irán, Corea del Norte, Siria y
 * las regiones de Crimea, Donetsk y Luhansk, Divoox no se puede usar ni pagar. La lista vive en
 * `packages/compartido/src/geobloqueo.ts`.
 *
 *  1. La conexión (aquí): el país y la región de la conexión los da Cloudflare (`request.cf`). Desde un
 *     lugar bloqueado, toda la web responde una página «Divoox no está disponible en tu región» y toda
 *     la API responde 451 con `codigo: region_no_disponible`: registro, entrar, pedidos, viajes, pagos,
 *     guardar tarjeta, Stripe Connect y recargas. Solo quedan abiertos los avisos firmados que llegan de
 *     servidores (Stripe, WhatsApp, Checkr), el reloj interno y las lecturas de salud.
 *  2. La dirección: una entrega, una recogida o un destino en Cuba (por el texto o por el punto en el
 *     mapa) no se aceptan, aunque la persona esté en otro país.
 *  3. La tarjeta: en el aviso de Stripe de un pago autorizado o cobrado se mira el país de la tarjeta y
 *     el de la dirección de facturación; si es un lugar bloqueado, el pago se anula o se devuelve y no
 *     se acredita nada.
 *
 * Simulador (para probarlo sin estar en Cuba): SOLO en el sitio de pruebas y en la vista previa de cada
 * rama. La cabecera `x-divoox-pais-simulado: CU` o la cookie `divoox_pais_simulado` (que pone
 * `/datos/geobloqueo/simular?pais=CU`) cambian el país de la conexión. En producción no existen: la
 * cabecera y la cookie se ignoran y `/datos/geobloqueo/simular` responde 404.
 *
 * Mirar no escribe en la base: el bloqueo no lee ni escribe nada (solo una línea en el registro).
 */

type Cf = { country?: unknown; regionCode?: unknown; region?: unknown };

/** ¿Este sitio acepta el simulador? Solo el sitio de pruebas y las vistas previas por rama. */
export function simuladorPermitido(url: string): boolean {
  return entornoDe(url) === 'pruebas';
}

function leerCookie(cabecera: string | undefined, nombre: string): string | null {
  for (const parte of String(cabecera ?? '').split(';')) {
    const [k, ...v] = parte.trim().split('=');
    if (k === nombre) return decodeURIComponent(v.join('='));
  }
  return null;
}

/** El lugar simulado de esta petición (solo en pruebas; en producción siempre null). */
export function lugarSimuladoDe(c: Context): LugarConexion | null {
  if (!simuladorPermitido(c.req.url)) return null;
  return lugarSimulado(
    c.req.header(CABECERA_PAIS_SIMULADO) ??
      leerCookie(c.req.header('cookie'), COOKIE_PAIS_SIMULADO),
  );
}

/** País y región reales de la conexión, según Cloudflare. */
export function lugarRealDe(c: Context): LugarConexion {
  const cf = (c.req.raw as { cf?: Cf }).cf;
  const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  return {
    pais: texto(cf?.country) ?? texto(c.req.header('cf-ipcountry')),
    regionCode: texto(cf?.regionCode) ?? texto(c.req.header('cf-region-code')),
    region: texto(cf?.region) ?? texto(c.req.header('cf-region')),
  };
}

/** El lugar con el que se decide: el simulado (si es pruebas y lo hay) o el real. */
export function lugarDeConexion(c: Context): LugarConexion & { simulado: boolean } {
  const sim = lugarSimuladoDe(c);
  return sim ? { ...sim, simulado: true } : { ...lugarRealDe(c), simulado: false };
}

/**
 * Lo único que sigue abierto desde un lugar bloqueado: avisos firmados que mandan servidores (nunca una
 * persona), el reloj interno, la salud y el propio simulador (para poder volver a EE. UU. en pruebas).
 */
const RUTAS_ABIERTAS = [
  '/datos/stripe/aviso',
  '/datos/whatsapp/aviso',
  '/datos/checkr/aviso',
  '/datos/reloj',
  '/datos/salud',
  '/datos/version',
  '/datos/estado-publico',
  '/datos/geobloqueo/',
];
const RUTAS_ABIERTAS_PREFIJO = ['/datos/interno/'];

export function rutaAbiertaDesdeTodo(ruta: string): boolean {
  return (
    RUTAS_ABIERTAS.some((r) =>
      r.endsWith('/') ? ruta.startsWith(r) : ruta === r || ruta.startsWith(`${r}/`),
    ) || RUTAS_ABIERTAS_PREFIJO.some((r) => ruta.startsWith(r))
  );
}

const escapar = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** La página que ve quien abre divoox.com desde un lugar bloqueado (sin archivos aparte: todo adentro). */
export function paginaRegionNoDisponible(idioma: 'es' | 'en'): string {
  const t = textosRegionNoDisponible(idioma);
  return `<!doctype html><html lang="${idioma}"><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapar(t.titulo)} · Divoox</title><style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#fff;color:#101010;font-family:Poppins,Montserrat,system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:520px;padding:40px 24px;text-align:center}
.marca{font-size:34px;font-weight:800;letter-spacing:-.5px;margin:0 0 32px}.marca span{color:#F20D20}
.tarjeta{border:1px solid #2a2a2a;border-radius:16px;padding:32px 24px;box-shadow:0 6px 24px rgba(0,0,0,.08)}
h1{font-size:24px;line-height:1.3;margin:0 0 12px}p{font-size:16px;line-height:1.55;color:#4a4f57;margin:0 0 12px}
.ayuda{font-size:14px;color:#666B73;margin-top:20px}.ayuda a{color:#C20A1A}
.codigo{font-size:12px;color:#666B73;margin-top:16px;letter-spacing:.5px}
</style></head><body><main data-testid="region-no-disponible"><p class="marca">Divoo<span>x</span></p><div class="tarjeta"><h1>${escapar(t.titulo)}</h1><p>${escapar(t.cuerpo)}</p><p class="ayuda">${escapar(t.ayuda).replace(CORREOS_SOPORTE.divoox, `<a href="mailto:${CORREOS_SOPORTE.divoox}">${CORREOS_SOPORTE.divoox}</a>`)}</p><p class="codigo">HTTP 451</p></div></main></body></html>`;
}

function idiomaDe(c: Context): 'es' | 'en' {
  const ruta = c.req.path;
  if (ruta === '/es' || ruta.startsWith('/es/')) return 'es';
  return idiomaDeLaPeticion((n) => c.req.header(n));
}

/** La respuesta del bloqueo: JSON 451 para la API, la página 451 para la web. Nunca se guarda en caché. */
export function responderRegionNoDisponible(c: Context, jurisdiccion: string) {
  const idioma = idiomaDe(c);
  const cabeceras = {
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow',
    'X-Divoox-Region': 'no-disponible',
  };
  if (c.req.path.startsWith('/datos/'))
    return c.json(
      {
        error: textosRegionNoDisponible(idioma).error,
        codigo: CODIGO_REGION_NO_DISPONIBLE,
        jurisdiccion,
      },
      ESTADO_REGION_NO_DISPONIBLE,
      cabeceras,
    );
  return c.html(paginaRegionNoDisponible(idioma), ESTADO_REGION_NO_DISPONIBLE, cabeceras);
}

export const geobloqueo: MiddlewareHandler<{ Bindings: Env }> = async (c, next) => {
  if (rutaAbiertaDesdeTodo(c.req.path)) return next();
  const lugar = lugarDeConexion(c);
  const jurisdiccion = jurisdiccionBloqueada(lugar);
  if (!jurisdiccion) return next();
  console.warn(
    `C-GEOBLOQUEO-SANCIONES: ${jurisdiccion}${lugar.simulado ? ' (simulado)' : ''} ${c.req.method} ${c.req.path}`,
  );
  return responderRegionNoDisponible(c, jurisdiccion);
};

/** `/datos/geobloqueo/*`: el estado de la conexión y el simulador del sitio de pruebas. */
export const geobloqueoRutas = new Hono<{ Bindings: Env }>();

geobloqueoRutas.get('/geobloqueo/estado', (c) => {
  const lugar = lugarDeConexion(c);
  const jurisdiccion = jurisdiccionBloqueada(lugar);
  return c.json(
    {
      pais: lugar.pais ?? null,
      region: lugar.regionCode ?? null,
      bloqueado: Boolean(jurisdiccion),
      jurisdiccion,
      simulado: lugar.simulado,
      simuladorDisponible: simuladorPermitido(c.req.url),
    },
    200,
    { 'Cache-Control': 'no-store' },
  );
});

/**
 * El simulador: `?pais=CU` (o `UA-43`) pone la cookie; `?pais=` la quita. `volver` lleva de vuelta a
 * una página del mismo sitio. En producción no existe (404).
 */
geobloqueoRutas.get('/geobloqueo/simular', (c) => {
  if (!simuladorPermitido(c.req.url))
    return c.json({ error: 'Esta dirección no existe.' }, 404, { 'Cache-Control': 'no-store' });
  const valor = c.req.query('pais') ?? '';
  const lugar = lugarSimulado(valor);
  if (valor && !lugar)
    return c.json({ error: 'País no válido. Usa dos letras, como CU o US.' }, 400);
  const cookie = lugar
    ? `${COOKIE_PAIS_SIMULADO}=${encodeURIComponent(valor.toUpperCase())}; Path=/; Max-Age=7200; Secure; SameSite=Lax`
    : `${COOKIE_PAIS_SIMULADO}=; Path=/; Max-Age=0; Secure; SameSite=Lax`;
  const volver = c.req.query('volver') ?? '';
  const cabeceras = { 'Set-Cookie': cookie, 'Cache-Control': 'no-store' };
  if (volver.startsWith('/') && !volver.startsWith('//'))
    return new Response(null, { status: 302, headers: { ...cabeceras, Location: volver } });
  return c.json(
    {
      simulado: lugar ? valor.toUpperCase() : null,
      bloqueado: lugar ? Boolean(jurisdiccionBloqueada(lugar)) : false,
    },
    200,
    cabeceras,
  );
});

/** El aviso para una dirección (entrega, recogida, destino) en un lugar bloqueado. */
export const DIRECCION_NO_PERMITIDA = TEXTO_SIN_SERVICIO_EN_LUGAR.es;

/**
 * C-GEOBLOQUEO-SANCIONES: una dirección escrita o un punto del mapa en un lugar bloqueado no se acepta
 * (451), aunque la persona esté en otro país.
 */
export function exigirDireccionPermitida(
  punto: { direccion?: string | null; lat?: unknown; lng?: unknown },
  campo = 'direccion',
): void {
  if (lugarBloqueado(punto)) throw errorLugarBloqueado(campo);
}

/**
 * C-LUGARES-SANCIONADOS: el mismo rechazo para lo que viaja en la consulta (`?lat=…&lng=…`,
 * `?direccion=…`): catálogo, populares, zonas, cobertura y toda ruta que reciba un punto. El cuerpo lo
 * mira `leerCuerpo` (validar.ts), que usan todas las rutas. El botón de emergencia nunca se rechaza.
 */
export const consultaSinLugarBloqueado: MiddlewareHandler<{ Bindings: Env }> = async (c, next) => {
  if (!rutaAbiertaDesdeTodo(c.req.path) && !esEmergencia(c.req.path)) {
    const q = Object.entries(c.req.query()).filter(([k]) => k !== 'pais' && k !== 'country');
    const campo = lugarBloqueadoEnDatos(Object.fromEntries(q));
    if (campo) throw errorLugarBloqueado(campo);
  }
  return next();
};

type MetodoPagoStripe = {
  card?: { country?: string | null } | null;
  billing_details?: { address?: { country?: string | null } | null } | null;
};

/**
 * C-GEOBLOQUEO-SANCIONES: ¿el medio de pago de este PaymentIntent es de un lugar bloqueado? Mira el país
 * de la tarjeta (lo da Stripe) y el de la dirección de facturación. Devuelve la jurisdicción o null.
 * Si Stripe no responde, no frena el pago (queda escrito): la conexión ya se revisó al pedir.
 */
export async function paisBloqueadoDelPago(
  stripe: Stripe,
  intento: Record<string, unknown>,
): Promise<string | null> {
  const id = typeof intento.payment_method === 'string' ? intento.payment_method : null;
  if (!id) return null;
  let metodo: MetodoPagoStripe;
  try {
    metodo = await stripe.get<MetodoPagoStripe>(`/payment_methods/${id}`);
  } catch (e) {
    console.error('C-GEOBLOQUEO-SANCIONES: no se pudo leer el medio de pago', id, e);
    return null;
  }
  return (
    jurisdiccionBloqueada({ pais: metodo.card?.country ?? null }) ??
    jurisdiccionBloqueada({ pais: metodo.billing_details?.address?.country ?? null })
  );
}

/**
 * Anula (si está solo autorizado) o devuelve (si ya se cobró) un pago con tarjeta o facturación de un
 * lugar bloqueado. Nada se acredita: quien llama corta el aviso aquí.
 */
export async function revertirPagoBloqueado(
  stripe: Stripe,
  intento: Record<string, unknown>,
  jurisdiccion: string,
): Promise<void> {
  const id = String(intento.id ?? '');
  console.warn(`C-GEOBLOQUEO-SANCIONES: pago ${id} con tarjeta o facturación de ${jurisdiccion}`);
  if (intento.status === 'requires_capture')
    await stripe.post(
      `/payment_intents/${id}/cancel`,
      { cancellation_reason: 'abandoned' },
      `geobloqueo-anular-${id}`,
    );
  else if (intento.status === 'succeeded')
    await stripe.post(
      '/refunds',
      { payment_intent: id, metadata: { motivo: 'geobloqueo' } },
      `geobloqueo-devolver-${id}`,
    );
}

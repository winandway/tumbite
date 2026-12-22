import { esHostVistaPrevia } from '@tumbite/compartido';
import type { Env } from './env';
import { EVENTOS_PRINCIPAL } from './rutas/stripeAvisos';
import { ErrorStripe, type Stripe, crearStripe } from './stripe';

/**
 * C-STRIPE-SIN-AVISO-POR-VISTA-PREVIA (22 dic 2026, Gerencia) — todos los países, solo vistas previas.
 *
 * Stripe de prueba admite 16 avisos (webhooks) por cuenta y cada vista previa creaba el suyo: con más de
 * 16 ramas abiertas, la siguiente no podía abrir, y la poda vivía en rojo. Ahora una vista previa no
 * tiene aviso: TRAE sus eventos de la API de Stripe (con su llave de PRUEBA, por HTTPS, así que son
 * auténticos), se queda solo con los suyos (los marcados con su nombre, ver `conMarcaVistaPrevia`) y se
 * los entrega a su PROPIO receptor `/datos/stripe/aviso`, firmados con un secreto que nunca sale de
 * ella. El receptor es el mismo de producción, con su firma y su idempotencia: no se cambia nada del
 * cobro. No queda ninguna puerta abierta en internet ni ningún secreto compartido entre vistas previas.
 *
 * Fuera de una vista previa con llave de prueba, esto no hace nada (producción sigue con su aviso).
 */

/** Cada cuánto, como mucho, una vista previa pregunta por eventos nuevos (cada pedido la despierta). */
export const ESPERA_EVENTOS_MS = 3_000;
/** Al empezar sin marca, los eventos de los últimos 15 minutos (la vista previa recién abierta). */
export const VENTANA_INICIAL_S = 15 * 60;
/** Margen hacia atrás en cada consulta: Stripe puede publicar un evento con un segundo de retraso. */
const MARGEN_S = 60;
const PAGINAS = 5;
const CLAVE_DESDE = 'stripe_eventos_desde';

type Evento = {
  id: string;
  type: string;
  created: number;
  livemode?: boolean;
  account?: string;
  data: { object: Record<string, unknown> };
};

/** Solo en una vista previa de verdad, con llave de PRUEBA y su secreto propio del receptor. */
export function traeEventosPorApi(
  host: string,
  env: Pick<Env, 'VISTA_PREVIA_BASE' | 'STRIPE_SECRET_KEY' | 'STRIPE_WEBHOOK_SECRET'>,
): boolean {
  return (
    esHostVistaPrevia(host) &&
    String(env.VISTA_PREVIA_BASE ?? '').startsWith('divoox-preview-') &&
    /^(sk|rk)_test_/.test(env.STRIPE_SECRET_KEY ?? '') &&
    String(env.STRIPE_WEBHOOK_SECRET ?? '').startsWith('whsec_')
  );
}

/** La marca `metadata.vista_previa` (CLAVE_MARCA_STRIPE) de un objeto de Stripe, si la tiene. */
const marcaDe = (o: unknown): string | null => {
  const m = o && typeof o === 'object' && 'metadata' in o ? o.metadata : null;
  const v = m && typeof m === 'object' && 'vista_previa' in m ? m.vista_previa : null;
  return typeof v === 'string' ? v : null;
};

/**
 * De qué vista previa es un evento. La marca va en el objeto o en lo que lo creó: un cargo, un reclamo
 * o un reembolso cuelgan de su intento de pago; una factura, de su suscripción. Sin marca: de nadie
 * (no se procesa: puede ser de otra vista previa o del sitio de pruebas compartido).
 */
export async function duenoDelEvento(
  evento: Pick<Evento, 'data' | 'account'>,
  stripe: Pick<Stripe, 'get'>,
  cache = new Map<string, string | null>(),
): Promise<string | null> {
  if (evento.account) return null; // avisos de cuentas conectadas: nunca son de una vista previa
  const obj = evento.data.object;
  const directa = marcaDe(obj);
  if (directa) return directa;
  const deFactura = marcaDe(
    (obj.parent as { subscription_details?: unknown } | undefined)?.subscription_details,
  );
  if (deFactura) return deFactura;
  const padres: [string, unknown][] = [
    ['/payment_intents/', obj.payment_intent],
    ['/subscriptions/', obj.subscription],
  ];
  for (const [ruta, id] of padres) {
    if (typeof id !== 'string' || !id) continue;
    const llave = `${ruta}${id}`;
    if (!cache.has(llave)) {
      // Solo un «no existe» cuenta como sin marca. Un corte de red o un error de Stripe se lanza: la
      // vuelta no avanza y el evento se repite en la siguiente (nunca se pierde por una duda).
      const padre = await stripe.get<Record<string, unknown>>(llave).catch((e: unknown) => {
        if (e instanceof ErrorStripe && e.estado === 404) return null;
        throw e;
      });
      cache.set(llave, marcaDe(padre));
    }
    const marca = cache.get(llave);
    if (marca) return marca;
  }
  return null;
}

/** La firma de Stripe (t=…,v1=HMAC-SHA256) hecha con el secreto propio de la vista previa. */
export async function firmarComoStripe(
  cuerpo: string,
  secreto: string,
  ahoraSeg = Math.floor(Date.now() / 1000),
): Promise<string> {
  const llave = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secreto),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const firma = await crypto.subtle.sign(
    'HMAC',
    llave,
    new TextEncoder().encode(`${ahoraSeg}.${cuerpo}`),
  );
  const hex = [...new Uint8Array(firma)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `t=${ahoraSeg},v1=${hex}`;
}

type Resultado = { leidos: number; entregados: number; ajenos: number; desde: number };

/**
 * Una vuelta: lee los eventos desde la última marca, entrega los de esta vista previa a su receptor
 * (`entregar`) y avanza la marca. Si el receptor no acepta uno (por ejemplo, 409 «en curso»), la marca
 * se queda antes de él y la vuelta siguiente lo repite (el receptor descarta lo ya hecho).
 */
export async function traerEventosStripe(
  env: Pick<Env, 'DB' | 'VISTA_PREVIA_BASE' | 'STRIPE_SECRET_KEY' | 'STRIPE_WEBHOOK_SECRET'>,
  entregar: (cuerpo: string, firma: string) => Promise<Response>,
  ahoraSeg = Math.floor(Date.now() / 1000),
): Promise<Resultado> {
  const propio = env.VISTA_PREVIA_BASE ?? '';
  const stripe = crearStripe(env.STRIPE_SECRET_KEY);
  const secreto = env.STRIPE_WEBHOOK_SECRET ?? '';
  const db = env.DB;
  if (!stripe || !propio || !secreto || !db)
    return { leidos: 0, entregados: 0, ajenos: 0, desde: 0 };
  const fila = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_DESDE)
    .first<{ valor: string }>();
  const desde = Number(fila?.valor) || ahoraSeg - VENTANA_INICIAL_S;

  const eventos: Evento[] = [];
  let despues: string | undefined;
  for (let p = 0; p < PAGINAS; p++) {
    const pagina = await stripe.get<{ data?: Evento[]; has_more?: boolean }>('/events', {
      'created[gte]': desde - MARGEN_S,
      limit: 100,
      types: [...EVENTOS_PRINCIPAL],
      starting_after: despues,
    });
    const datos = pagina.data ?? [];
    eventos.push(...datos);
    if (!pagina.has_more || !datos.length) break;
    despues = datos[datos.length - 1]?.id;
  }
  // Stripe los da del más nuevo al más viejo: se entregan en el orden en que pasaron.
  eventos.sort((a, b) => a.created - b.created);

  const cache = new Map<string, string | null>();
  let marca = desde;
  let entregados = 0;
  let ajenos = 0;
  for (const e of eventos) {
    if (e.livemode)
      throw new Error('PROHIBIDO: un evento de Stripe en modo real en una vista previa');
    let dueno: string | null;
    try {
      dueno = await duenoDelEvento(e, stripe, cache);
    } catch (error) {
      console.error(`vista previa: no se supo de quién es ${e.id}; se repite`, error);
      marca = Math.min(marca, e.created);
      break;
    }
    if (dueno !== propio) {
      ajenos++;
      marca = Math.max(marca, e.created);
      continue;
    }
    const cuerpo = JSON.stringify(e);
    const r = await entregar(cuerpo, await firmarComoStripe(cuerpo, secreto));
    if (!r.ok) {
      console.error(`vista previa: el aviso ${e.id} (${e.type}) no entró (${r.status}); se repite`);
      marca = Math.min(marca, e.created);
      break;
    }
    entregados++;
    marca = Math.max(marca, e.created);
  }
  if (marca !== desde)
    await db
      .prepare(
        'INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor',
      )
      .bind(CLAVE_DESDE, String(marca))
      .run();
  return { leidos: eventos.length, entregados, ajenos, desde: marca };
}

// C-SIN-PROMESA-COMPARTIDA: nada de promesas guardadas entre peticiones; solo una marca y una hora.
let ultimaVuelta = 0;
let enCurso = false;

/** Para el middleware: una vuelta como mucho cada ESPERA_EVENTOS_MS y nunca dos a la vez. */
export function tocaTraerEventos(ahoraMs = Date.now()): boolean {
  if (enCurso || ahoraMs - ultimaVuelta < ESPERA_EVENTOS_MS) return false;
  ultimaVuelta = ahoraMs;
  enCurso = true;
  return true;
}

/** La vuelta terminó (bien o mal): la siguiente ya puede empezar. */
export function vueltaTerminada(): void {
  enCurso = false;
}

/** Solo para pruebas. */
export function reiniciarEventosVistaPrevia(): void {
  ultimaVuelta = 0;
  enCurso = false;
}

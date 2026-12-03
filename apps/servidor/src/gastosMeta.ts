import type { Env } from './env';
import { baseMeta } from './whatsappFalta';

/**
 * C-GASTOS-META-OFICIAL (3 dic 2026, Gerencia: «que "Gastos" lea el WhatsApp directo de Meta, con
 * su categoría y país oficiales, y muestre al lado lo que anotó Divoox») — todos los países.
 *
 * Lee `pricing_analytics` de la cuenta de WhatsApp Business: lo que Meta cobró (y lo que dio gratis)
 * por día, categoría, tipo de precio y país. Es lo que va en la factura, incluso lo que salió del
 * sitio de pruebas (usa el mismo número) o desde el administrador de Meta. Solo lee: nada se escribe
 * en la base. Cada consulta se guarda 10 minutos en la memoria del servidor, para no pedirle a Meta
 * cada vez que alguien abre la pantalla.
 */

export type LineaMeta = {
  /** autenticacion, utilidad, marketing, servicio, autenticacion_internacional… */
  categoria: string;
  /** cobrado, o gratis_servicio / gratis_entrada / gratis (lo que Meta no cobró). */
  tipo: string;
  /** El país de quien lo recibió (ISO de dos letras). */
  pais: string;
  cantidad: number;
  usd: number;
};
export type SegunMeta =
  | { ok: true; usd: number; cobrados: number; gratis: number; lineas: LineaMeta[] }
  | { ok: false; motivo: string };

export const CACHE_META_MS = 10 * 60_000;
const cache = new Map<string, { cuando: number; valor: SegunMeta }>();
/** Solo para pruebas. */
export const olvidarCacheMeta = () => cache.clear();

const CATEGORIAS = new Map([
  ['AUTHENTICATION', 'autenticacion'],
  ['AUTHENTICATION_INTERNATIONAL', 'autenticacion_internacional'],
  ['UTILITY', 'utilidad'],
  ['MARKETING', 'marketing'],
  ['MARKETING_LITE', 'marketing'],
  ['SERVICE', 'servicio'],
]);
const TIPOS = new Map([
  ['REGULAR', 'cobrado'],
  ['FREE_CUSTOMER_SERVICE', 'gratis_servicio'],
  ['FREE_ENTRY_POINT', 'gratis_entrada'],
]);

type PuntoMeta = {
  start?: number;
  pricing_category?: string;
  pricing_type?: string;
  country?: string;
  volume?: number;
  cost?: number;
};

const redondear = (x: number) => Math.round(x * 10_000) / 10_000;

/** Lo que Meta cobró por WhatsApp entre dos instantes (días enteros en la zona de su cuenta). */
export async function whatsappSegunMeta(
  env: Env | undefined,
  desde: Date,
  hasta: Date,
  ahora = Date.now(),
): Promise<SegunMeta> {
  if (!env?.META_WHATSAPP_TOKEN || !env.META_WHATSAPP_WABA_ID)
    return { ok: false, motivo: 'sin_conexion' };
  const inicio = Math.floor(desde.getTime() / 1000);
  const fin = Math.floor(hasta.getTime() / 1000);
  const llave = `${inicio}-${fin}`;
  const guardado = cache.get(llave);
  if (guardado && ahora - guardado.cuando < CACHE_META_MS) return guardado.valor;
  const version = /^v\d+\.\d+$/.test(env.META_WHATSAPP_VERSION ?? '')
    ? env.META_WHATSAPP_VERSION!
    : 'v25.0';
  const campos = `pricing_analytics.start(${inicio}).end(${fin}).granularity(DAILY).dimensions(PRICING_CATEGORY,PRICING_TYPE,COUNTRY)`;
  let valor: SegunMeta;
  try {
    const res = await fetch(
      `${baseMeta(env)}/${version}/${encodeURIComponent(env.META_WHATSAPP_WABA_ID)}?fields=${encodeURIComponent(campos)}`,
      {
        headers: { authorization: `Bearer ${env.META_WHATSAPP_TOKEN}` },
        signal: AbortSignal.timeout(8_000),
      },
    );
    const j = (await res.json().catch(() => null)) as {
      pricing_analytics?: { data?: { data_points?: PuntoMeta[] }[] };
      error?: { message?: string; code?: number };
    } | null;
    if (!res.ok || !j || j.error) {
      valor = { ok: false, motivo: `meta ${j?.error?.code ?? res.status}`.slice(0, 80) };
    } else {
      const juntas = new Map<string, LineaMeta>();
      for (const p of j.pricing_analytics?.data?.[0]?.data_points ?? []) {
        const categoria =
          CATEGORIAS.get(String(p.pricing_category)) ??
          String(p.pricing_category ?? '').toLowerCase();
        const tipo =
          TIPOS.get(String(p.pricing_type)) ??
          (String(p.pricing_type ?? '').startsWith('FREE') ? 'gratis' : 'cobrado');
        const pais = String(p.country ?? '')
          .toUpperCase()
          .slice(0, 2);
        const k = `${categoria}|${tipo}|${pais}`;
        const l = juntas.get(k) ?? { categoria, tipo, pais, cantidad: 0, usd: 0 };
        l.cantidad += Number(p.volume ?? 0);
        l.usd += Number(p.cost ?? 0);
        juntas.set(k, l);
      }
      const lineas = [...juntas.values()]
        .filter((l) => l.cantidad > 0)
        .map((l) => ({ ...l, usd: redondear(l.usd) }))
        .sort((a, b) => b.usd - a.usd || b.cantidad - a.cantidad);
      valor = {
        ok: true,
        usd: redondear(lineas.reduce((s, l) => s + l.usd, 0)),
        cobrados: lineas.filter((l) => l.tipo === 'cobrado').reduce((s, l) => s + l.cantidad, 0),
        gratis: lineas.filter((l) => l.tipo !== 'cobrado').reduce((s, l) => s + l.cantidad, 0),
        lineas,
      };
    }
  } catch (e) {
    valor = { ok: false, motivo: String(e instanceof Error ? e.message : e).slice(0, 80) };
  }
  // Un error se guarda menos tiempo: se reintenta al minuto.
  cache.set(llave, { cuando: valor.ok ? ahora : ahora - CACHE_META_MS + 60_000, valor });
  return valor;
}

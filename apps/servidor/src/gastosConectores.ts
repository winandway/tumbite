import { z } from 'zod';
import type { Env } from './env';
import {
  type BaseGasto,
  PROVEEDORES,
  type ProveedorId,
  type TarifasGastos,
  periodos,
  smsPorDia,
} from './gastos';
import { type LineaMapa, consultasDeMapas, estimarMapas } from './gastosMapas';
import { whatsappSegunMeta } from './gastosMeta';
import { baseMeta } from './whatsappFalta';

/**
 * C-GASTOS-CONECTADOS (1 ene 2027, Richard: cobros sorpresa) — todos los países. Un conector de SOLO
 * LECTURA por proveedor: cuánto va este mes, cuánto saldo queda y qué se debe. Ninguno paga, recarga
 * ni cambia nada, y leer no escribe en la base (lo guarda el reloj, una fila por hora).
 *
 * Cada API se comprobó en su documentación oficial el 1 ene 2027 (docs/GASTOS-CONECTADOS.md).
 * Lo que falla nunca se muestra como cero: `mesUsd: null` y su motivo, sin el texto del proveedor
 * (puede traer el número de la cuenta).
 */
export type Lectura = {
  /** `esperando`: encendido y con permiso, pero el proveedor todavía no publicó el primer dato. */
  estado: 'ok' | 'esperando' | 'falta_permiso' | 'error';
  /** Lo dice el proveedor, lo cuenta Divoox o es una estimación con la tarifa oficial. */
  fuente: 'oficial' | 'contador' | 'estimacion';
  /** Gastado este mes. `null` = no se sabe (nunca cero). */
  mesUsd: number | null;
  /** Prepago: lo que queda. */
  saldoUsd?: number;
  /** Lo que ya se gastó y todavía no se cobró (o una factura abierta). */
  debeUsd?: number;
  proximo?: { fecha: string; usd: number | null };
  /** El proveedor dice que un pago no pasó. */
  pagoRechazado?: boolean;
  mapas?: LineaMapa[];
  /** Por día, cuando el proveedor se cuenta aquí (los demás salen de la resta entre lecturas). */
  porDia?: Record<string, number>;
  /** El mes no está completo: el proveedor solo ha publicado estos días (fechas inclusive). */
  parcial?: { desde: string; hasta: string };
  /** Cuentas del proveedor que contestaron sin ningún renglón: no están en `mesUsd`. */
  cuentasSinDato?: number;
  motivo?: string;
};

const TIEMPO_MS = 8_000;
const MINUTO = 60_000;
/** Cuánto vale una lectura en memoria. Cloudflare y Google publican su dato con horas de atraso. */
const VIGENCIA_MS = new Map<ProveedorId, number>([
  ['cloudflare', 60 * MINUTO],
  ['google_cloud', 60 * MINUTO],
]);
const VIGENCIA_NORMAL_MS = 10 * MINUTO;
const cache = new Map<ProveedorId, { cuando: number; lectura: Lectura }>();
/** Solo para pruebas. */
export const olvidarLecturas = () => cache.clear();

const redondear = (x: number) => Math.round(x * 10_000) / 10_000;
const falta = (motivo: string): Lectura => ({
  estado: 'falta_permiso',
  fuente: 'oficial',
  mesUsd: null,
  motivo,
});
const fallo = (motivo: string): Lectura => ({
  estado: 'error',
  fuente: 'oficial',
  mesUsd: null,
  motivo,
});
const esperando = (motivo: string): Lectura => ({
  estado: 'esperando',
  fuente: 'oficial',
  mesUsd: null,
  motivo,
});
const fechaDe = (unix: number) => new Date(unix * 1000).toISOString().slice(0, 10);

/** Pide y valida; 401 y 403 son «falta permiso», lo demás es un error con su código y nada más. */
async function pedir<T>(
  url: string,
  init: RequestInit,
  esquema: z.ZodType<T>,
): Promise<{ ok: true; datos: T } | { ok: false; lectura: Lectura }> {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(TIEMPO_MS) });
  if (r.status === 401 || r.status === 403)
    return { ok: false, lectura: falta(`codigo ${r.status}`) };
  if (!r.ok) return { ok: false, lectura: fallo(`codigo ${r.status}`) };
  const d = esquema.safeParse(await r.json().catch(() => null));
  return d.success
    ? { ok: true, datos: d.data }
    : { ok: false, lectura: fallo('respuesta ilegible') };
}

// ───────────── Con la llave que ya hay ─────────────

/** Lo gastado en IA este mes, de todos sus contadores (viven en la central: C-TOPES-IA-EN-LA-CENTRAL). */
async function iaDelMes(db: D1Database, mes: string): Promise<number> {
  const f = await db
    .prepare(
      `SELECT (SELECT COALESCE(SUM(microdolares), 0) FROM camila_gasto WHERE dia >= ?1)
            + (SELECT COALESCE(SUM(microdolares), 0) FROM verificacion_ia_gasto WHERE dia >= ?1)
            + (SELECT COALESCE(SUM(microdolares), 0) FROM catalogo_ia_gasto WHERE dia >= ?1)
            + (SELECT COALESCE(SUM(microdolares), 0) FROM casos_soporte_gasto WHERE dia >= ?1)
            + (SELECT COALESCE(SUM(microdolares), 0) FROM one_gasto WHERE dia >= ?1) AS m`,
    )
    .bind(`${mes}-01`)
    .first<{ m: number }>();
  return redondear(Number(f?.m ?? 0) / 1_000_000);
}

const SALDO_DEEPSEEK = z.object({
  balance_infos: z.array(z.object({ currency: z.string(), total_balance: z.string() })),
});

/** DeepSeek: el saldo lo dice su API (`GET /user/balance`); lo usado en el mes, nuestros contadores. */
async function deepseek(env: Env, central: D1Database, mes: string): Promise<Lectura> {
  const contado = { fuente: 'contador' as const, mesUsd: await iaDelMes(central, mes) };
  if (!env.DEEPSEEK_API_KEY) return { ...falta('sin llave'), ...contado };
  const r = await pedir(
    'https://api.deepseek.com/user/balance',
    { headers: { authorization: `Bearer ${env.DEEPSEEK_API_KEY}` } },
    SALDO_DEEPSEEK,
  );
  if (!r.ok) return { ...r.lectura, ...contado };
  const usd = r.datos.balance_infos.find((b) => b.currency === 'USD');
  const saldo = Number(usd?.total_balance ?? NaN);
  if (!Number.isFinite(saldo)) return { ...fallo('saldo en otra moneda'), ...contado };
  return { estado: 'ok', ...contado, saldoUsd: saldo };
}

const FACTURA_ELEVEN = z.object({
  amount_due_cents: z.number(),
  next_payment_attempt_unix: z.number(),
  payment_intent_statusses: z.array(z.string()).nullish(),
});
const SUSCRIPCION_ELEVEN = z.object({
  status: z.string(),
  billing_period: z.string().nullish(),
  currency: z.string().nullish(),
  current_overage: z.object({ amount: z.string() }).nullish(),
  next_invoice: FACTURA_ELEVEN.nullish(),
  open_invoices: z.array(FACTURA_ELEVEN),
});

/** ElevenLabs: el plan del mes, el próximo cobro y si quedó una factura sin pagar. */
async function elevenlabs(env: Env): Promise<Lectura> {
  if (!env.ELEVENLABS_API_KEY) return falta('sin llave');
  const r = await pedir(
    'https://api.elevenlabs.io/v1/user/subscription',
    { headers: { 'xi-api-key': env.ELEVENLABS_API_KEY } },
    SUSCRIPCION_ELEVEN,
  );
  if (!r.ok) return r.lectura;
  const s = r.datos;
  if (s.currency && s.currency !== 'usd') return fallo('otra moneda');
  const sig = s.next_invoice;
  const debe = s.open_invoices.reduce((t, f) => t + f.amount_due_cents, 0) / 100;
  const extra = Number(s.current_overage?.amount ?? 0) || 0;
  return {
    estado: 'ok',
    fuente: 'oficial',
    mesUsd:
      sig && s.billing_period === 'monthly_period'
        ? redondear(sig.amount_due_cents / 100 + extra)
        : null,
    ...(debe ? { debeUsd: debe } : {}),
    ...(sig && sig.next_payment_attempt_unix > 0
      ? {
          proximo: {
            fecha: fechaDe(sig.next_payment_attempt_unix),
            usd: sig.amount_due_cents / 100,
          },
        }
      : {}),
    pagoRechazado:
      s.status === 'past_due' ||
      s.open_invoices.some((f) => f.payment_intent_statusses?.includes('requires_payment_method')),
  };
}

const PLAN_EXPO = z.object({
  data: z.object({
    meActor: z.object({
      accounts: z.array(
        z.object({
          subscription: z
            .object({
              status: z.string(),
              price: z.number(),
              nextInvoice: z.string().nullish(),
              willCancel: z.boolean().nullish(),
            })
            .nullish(),
        }),
      ),
    }),
  }),
});
/**
 * Expo: el plan del mes, la próxima factura y si quedó sin pagar. Es la consulta que usa su propia
 * herramienta de compilar; no está en su documentación pública. Si cambia, dice «no contestó».
 */
async function expo(env: Env): Promise<Lectura> {
  if (!env.EXPO_FACTURACION_TOKEN) return falta('sin llave');
  const r = await pedir(
    'https://api.expo.dev/graphql',
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${env.EXPO_FACTURACION_TOKEN}`,
      },
      body: JSON.stringify({
        query: '{ meActor { accounts { subscription { status price nextInvoice willCancel } } } }',
      }),
    },
    PLAN_EXPO,
  );
  if (!r.ok) return r.lectura;
  const planes = r.datos.data.meActor.accounts
    .flatMap((a) => a.subscription ?? [])
    .filter((p) => !['canceled', 'incomplete_expired'].includes(p.status));
  if (!planes.length) return fallo('sin datos del mes');
  const vencidos = planes.filter((p) => ['past_due', 'unpaid'].includes(p.status));
  const total = (x: typeof planes) => redondear(x.reduce((s, p) => s + p.price, 0));
  const siguen = planes.filter((p) => p.nextInvoice && !p.willCancel);
  const fecha = siguen.map((p) => p.nextInvoice!.slice(0, 10)).sort()[0];
  return {
    estado: 'ok',
    fuente: 'oficial',
    mesUsd: total(planes),
    ...(vencidos.length ? { debeUsd: total(vencidos) } : {}),
    ...(fecha
      ? {
          proximo: {
            fecha,
            usd: total(siguen.filter((p) => p.nextInvoice!.slice(0, 10) === fecha)),
          },
        }
      : {}),
    pagoRechazado: vencidos.length > 0,
  };
}

// ───────────── Listos, esperando un permiso que solo da Richard ─────────────

const CUENTA_ANUNCIOS = z.object({
  balance: z.string(),
  currency: z.string(),
  account_status: z.number(),
  insights: z.object({ data: z.array(z.object({ spend: z.string() })) }).optional(),
});
/** 3 = pago pendiente (UNSETTLED), 9 = en periodo de gracia: Meta no pudo cobrar. */
const META_SIN_COBRAR = new Set([3, 9]);

/** Anuncios de Meta: lo gastado en el mes y lo que falta cobrar. Requiere `ads_read`. */
async function metaAds(env: Env): Promise<Lectura> {
  if (!env.META_ADS_TOKEN || !env.META_ADS_CUENTA) return falta('sin llave');
  const campos =
    'balance,amount_spent,currency,account_status,insights.date_preset(this_month){spend}';
  const r = await pedir(
    `${baseMeta(env)}/v25.0/act_${env.META_ADS_CUENTA}?fields=${encodeURIComponent(campos)}`,
    { headers: { authorization: `Bearer ${env.META_ADS_TOKEN}` } },
    CUENTA_ANUNCIOS,
  );
  if (!r.ok) return r.lectura;
  const c = r.datos;
  if (c.currency !== 'USD') return fallo('otra moneda');
  return {
    estado: 'ok',
    fuente: 'oficial',
    // `spend` viene en dólares; `balance`, en centavos. Sin filas = no hubo anuncios este mes.
    mesUsd: redondear((c.insights?.data ?? []).reduce((s, x) => s + Number(x.spend), 0)),
    debeUsd: Number(c.balance) / 100,
    pagoRechazado: META_SIN_COBRAR.has(c.account_status),
  };
}

const USO_CLOUDFLARE = z.object({
  result: z.array(z.object({ ContractedCost: z.number(), BillingCurrency: z.string() })),
});

/**
 * Cloudflare: lo cobrable por uso del periodo de factura actual, de cada cuenta. Requiere «Billing
 * Read». No trae los planes fijos (van en «Gastos fijos»).
 */
async function cloudflare(env: Env): Promise<Lectura> {
  const cuentas = (env.CLOUDFLARE_FACTURACION_CUENTAS ?? '').split(',').filter(Boolean);
  if (!env.CLOUDFLARE_FACTURACION_TOKEN || !cuentas.length) return falta('sin llave');
  let total = 0;
  let sinRenglones = 0;
  for (const cuenta of cuentas) {
    const r = await pedir(
      `https://api.cloudflare.com/client/v4/accounts/${cuenta}/billable-usage`,
      { headers: { authorization: `Bearer ${env.CLOUDFLARE_FACTURACION_TOKEN}` } },
      USO_CLOUDFLARE,
    );
    // Una cuenta que no contesta: no se muestra la suma de las otras como si fuera el total.
    if (!r.ok) return r.lectura;
    if (r.datos.result.some((x) => x.BillingCurrency !== 'USD')) return fallo('otra moneda');
    if (!r.datos.result.length) sinRenglones++;
    total += r.datos.result.reduce((s, x) => s + x.ContractedCost, 0);
  }
  // Una lista vacía no es un cero comprobado: el cero lo dicen sus renglones.
  if (sinRenglones === cuentas.length) return esperando('sin renglones');
  return {
    estado: 'ok',
    fuente: 'oficial',
    mesUsd: redondear(total),
    ...(sinRenglones ? { cuentasSinDato: sinRenglones } : {}),
  };
}

const CUENTA_FAL = z.object({
  credits: z.object({ current_balance: z.number(), currency: z.string() }),
});

/** fal: el saldo. Requiere una llave con `billing:usage:read`. El gasto sale de lo que baja el saldo. */
async function fal(env: Env): Promise<Lectura> {
  const llave = env.FAL_FACTURACION_KEY ?? env.FAL_KEY;
  if (!llave) return falta('sin llave');
  const r = await pedir(
    'https://api.fal.ai/v1/account/billing?expand=credits',
    { headers: { authorization: `Key ${llave}` } },
    CUENTA_FAL,
  );
  if (!r.ok) return r.lectura;
  if (r.datos.credits.currency !== 'USD') return fallo('otra moneda');
  return {
    estado: 'ok',
    fuente: 'oficial',
    mesUsd: null,
    saldoUsd: r.datos.credits.current_balance,
  };
}

const CUENTA_SERVICIO = z.object({
  client_email: z.string().min(5),
  private_key: z.string().min(100),
  project_id: z.string().regex(/^[a-z0-9-]{4,40}$/),
});
const base64url = (b: Uint8Array | string) => {
  const t = typeof b === 'string' ? b : Array.from(b, (x) => String.fromCharCode(x)).join('');
  return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

/** Un permiso de una hora, solo de lectura, firmado con la cuenta de servicio. */
async function permisoGoogle(cuenta: z.infer<typeof CUENTA_SERVICIO>, ahora: number) {
  const der = Uint8Array.from(
    atob(cuenta.private_key.replace(/-----[A-Z ]+-----/g, '').replace(/\s/g, '')),
    (c) => c.charCodeAt(0),
  );
  const llave = await crypto.subtle.importKey(
    'pkcs8',
    der,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const iat = Math.floor(ahora / 1000);
  const cuerpo = `${base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${base64url(
    JSON.stringify({
      iss: cuenta.client_email,
      scope: 'https://www.googleapis.com/auth/cloud-platform.read-only',
      aud: 'https://oauth2.googleapis.com/token',
      iat,
      exp: iat + 3600,
    }),
  )}`;
  const firma = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    llave,
    new TextEncoder().encode(cuerpo),
  );
  return pedir(
    'https://oauth2.googleapis.com/token',
    {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: `${cuerpo}.${base64url(new Uint8Array(firma))}`,
      }).toString(),
    },
    z.object({ access_token: z.string() }),
  );
}

const FILAS_BIGQUERY = z.object({
  jobComplete: z.literal(true),
  rows: z.array(z.object({ f: z.array(z.object({ v: z.string().nullable() })).min(4) })).optional(),
});

/**
 * Leer el gasto no puede ser otro gasto: una consulta que leería más de esto no corre ni cobra (queda
 * en «No contestó», con la estimación). Lo gratis es 1 TB al mes: harían falta 10.000 consultas así, y
 * cada servidor pregunta como mucho una vez por hora.
 */
const TOPE_BYTES_GOOGLE = 100_000_000;
/**
 * Costo neto del mes de factura. Los créditos (negativos) vienen en una lista DENTRO de cada renglón:
 * se suman ahí mismo. Abrirlos en el FROM repetiría el costo una vez por crédito. Las fechas dicen qué
 * días ha publicado Google, en su hora (la del Pacífico).
 */
export const consultaGoogle = (tabla: string) =>
  `SELECT CAST(SUM(cost) + SUM(IFNULL((SELECT SUM(c.amount) FROM UNNEST(credits) c), 0)) AS STRING) AS total,
    ANY_VALUE(currency) AS moneda,
    CAST(DATE(MIN(usage_start_time), 'America/Los_Angeles') AS STRING) AS desde,
    CAST(DATE(MAX(usage_start_time), 'America/Los_Angeles') AS STRING) AS hasta
  FROM ${tabla} WHERE invoice.month = @mes`;

/** El costo real de Google Cloud, de la exportación de facturación a BigQuery. */
async function googleReal(env: Env, mes: string, ahora: number): Promise<Lectura> {
  if (!env.GOOGLE_FACTURACION_CUENTA) return falta('sin llave');
  let json: unknown = null;
  try {
    json = JSON.parse(env.GOOGLE_FACTURACION_CUENTA);
  } catch {
    // Cae en «llave ilegible», abajo.
  }
  const cuenta = CUENTA_SERVICIO.safeParse(json);
  if (!cuenta.success) return fallo('llave ilegible');
  // La exportación ya está encendida y Google tarda horas o un día en crear la tabla. Con la tabla ya
  // anotada, que no exista sí es un fallo.
  if (!env.GOOGLE_FACTURACION_TABLA) return esperando('sin tabla todavía');
  const permiso = await permisoGoogle(cuenta.data, ahora);
  if (!permiso.ok) return permiso.lectura;
  const r = await pedir(
    `https://bigquery.googleapis.com/bigquery/v2/projects/${cuenta.data.project_id}/queries`,
    {
      method: 'POST',
      headers: {
        authorization: `Bearer ${permiso.datos.access_token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        // El nombre de la tabla no admite parámetro: `env.ts` solo deja letras, números, «_», «-» y «.».
        query: consultaGoogle(`\`${env.GOOGLE_FACTURACION_TABLA}\``),
        useLegacySql: false,
        timeoutMs: 6_000,
        maximumBytesBilled: String(TOPE_BYTES_GOOGLE),
        parameterMode: 'NAMED',
        queryParameters: [
          {
            name: 'mes',
            parameterType: { type: 'STRING' },
            parameterValue: { value: mes.replace('-', '') },
          },
        ],
      }),
    },
    FILAS_BIGQUERY,
  );
  if (!r.ok) return r.lectura;
  const [total, moneda, desde, hasta] = r.datos.rows?.[0]?.f ?? [];
  // Sin filas del mes todavía (atraso normal de Google): no es cero.
  if (total?.v == null) return esperando('sin datos del mes');
  if (moneda?.v !== 'USD') return fallo('otra moneda');
  return {
    estado: 'ok',
    fuente: 'oficial',
    mesUsd: redondear(Number(total.v)),
    // El mes en curso siempre va a medias: Google publica con horas o un día de atraso.
    ...(desde?.v && hasta?.v ? { parcial: { desde: desde.v, hasta: hasta.v } } : {}),
  };
}

/**
 * Google Cloud: lo real si hay permiso; si no, la estimación de mapas, dicha como estimación. Una
 * estimación de cero no dice nada de la factura: va como «no se sabe». `gastosControl.ts` cuida que
 * ninguna estimación tape la última factura leída.
 */
async function googleCloud(
  env: Env,
  bases: readonly D1Database[],
  mes: string,
  ahora: number,
): Promise<Lectura> {
  const mapas = estimarMapas(await consultasDeMapas(bases, mes));
  const real = await googleReal(env, mes, ahora).catch((e: unknown) => {
    console.error('gastos: Google Cloud', e);
    return fallo('sin respuesta');
  });
  return {
    ...real,
    ...(real.mesUsd === null ? { fuente: 'estimacion' as const, mesUsd: mapas.usd || null } : {}),
    mapas: mapas.lineas,
  };
}

// ───────────── La vuelta entera ─────────────

/**
 * Todas las lecturas. Cada proveedor por su cuenta: uno que falla no tumba a los demás. Lo de afuera
 * se guarda en memoria unos minutos, para no pedirlo cada vez que alguien abre la pantalla.
 * `smsDesde`: desde qué día hay que contar los SMS (lo anterior ya está guardado).
 */
export async function leerProveedores(
  env: Env,
  bases: readonly BaseGasto[],
  t: TarifasGastos,
  o: { ahora?: Date; smsDesde?: string } = {},
): Promise<Map<ProveedorId, { lectura: Lectura; leidoEn: string }>> {
  const ahora = o.ahora ?? new Date();
  const ms = ahora.getTime();
  const p = periodos(t, ahora);
  const mes = p.hoyFecha.slice(0, 7);
  const central = bases.find((b) => !b.celda)?.db;
  if (!central) throw new Error('gastos: falta la base central');
  const deEstados = bases.map((b) => {
    if (!b.db) throw new Error(`gastos: la base de ${b.celda} no está conectada`);
    return b.db;
  });
  const sms = smsPorDia(deEstados, t, o.smsDesde ?? `${mes}-01`, ahora);
  // Si fallan, cada lectura lo dice; aquí solo se evita un rechazo sin atender.
  sms.catch(() => undefined);
  const deSms = async (proveedor: 'smsmasivo' | 'twilio'): Promise<Lectura> => {
    const porDia = (await sms).get(proveedor) ?? {};
    return { estado: 'ok', fuente: 'contador', mesUsd: null, porDia };
  };
  const conectores: Record<ProveedorId, () => Promise<Lectura>> = {
    meta_ads: () => metaAds(env),
    whatsapp: async () => {
      const r = await whatsappSegunMeta(env, p.mes.desdeMeta, p.mes.finMeta, ms);
      if (r.ok) return { estado: 'ok', fuente: 'oficial', mesUsd: r.usd };
      return r.motivo === 'sin_conexion' ? falta('sin llave') : fallo(r.motivo);
    },
    google_cloud: () => googleCloud(env, deEstados, mes, ms),
    cloudflare: () => cloudflare(env),
    fal: () => fal(env),
    deepseek: () => deepseek(env, central, mes),
    elevenlabs: () => elevenlabs(env),
    expo: () => expo(env),
    smsmasivo: () => deSms('smsmasivo'),
    twilio: () => deSms('twilio'),
  };
  const pares = await Promise.all(
    PROVEEDORES.map(async (id) => {
      const esSms = id === 'smsmasivo' || id === 'twilio';
      const g = cache.get(id);
      const vigencia = VIGENCIA_MS.get(id) ?? VIGENCIA_NORMAL_MS;
      if (!esSms && g && ms - g.cuando < (g.lectura.estado === 'error' ? MINUTO : vigencia))
        return [id, { lectura: g.lectura, leidoEn: new Date(g.cuando).toISOString() }] as const;
      const conector = new Map(Object.entries(conectores)).get(id)!;
      const lectura = await conector().catch((e: unknown) => {
        console.error(`gastos: ${id} no contestó`, e);
        return fallo('sin respuesta');
      });
      if (!esSms) cache.set(id, { cuando: ms, lectura });
      return [id, { lectura, leidoEn: ahora.toISOString() }] as const;
    }),
  );
  return new Map(pares);
}

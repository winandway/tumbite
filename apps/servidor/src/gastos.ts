import { z } from 'zod';
import type { Env } from './env';
import { type SegunMeta, whatsappSegunMeta } from './gastosMeta';
import {
  type FilaMeta,
  SERVICIO_GRATIS_MES,
  TARIFAS_META_FUENTE,
  TARIFAS_META_USD,
  TARIFAS_META_VIGENTES_DESDE,
  mercadoMeta,
} from './gastosTarifasMeta';

/**
 * C-GASTOS-ENVIOS (2 dic 2026, Richard vía Gerencia) — todos los países. «Yo quiero ver cuánto estoy
 * gastando… No quiero restricciones con esto… solo para saber cuánto estoy gastando». Un CALCULADOR:
 * cuenta lo que ya se envió y lo multiplica por la tarifa vigente. NUNCA frena un envío ni pone topes.
 *
 * Cada envío se cuenta UNA vez y desde donde ya está guardado (el historial de comunicaciones,
 * C-HISTORIAL-COMUNICACIONES): códigos por WhatsApp y SMS en `sms_enviados`, avisos y recordatorios
 * por WhatsApp en `rezagados_mensajes`, respuestas de Camila y del equipo en `camila_mensajes`,
 * correos en `comunicaciones`, avisos al celular en `avisos_enviados` y la IA en `camila_gasto`.
 * Mirar no escribe nada. Las tarifas se editan en el panel y se guardan en `config` con su fecha.
 */

export const CLAVE_TARIFAS_GASTOS = 'gastos_tarifas';

/**
 * C-GASTOS-CONECTADOS (1 ene 2027, Richard: cobros sorpresa) — todos los países. Los proveedores que se
 * leen solos (`gastosConectores.ts`).
 */
export const PROVEEDORES = [
  'meta_ads',
  'whatsapp',
  'google_cloud',
  'cloudflare',
  'fal',
  'deepseek',
  'elevenlabs',
  'expo',
  'smsmasivo',
  'twilio',
] as const;
export type ProveedorId = (typeof PROVEEDORES)[number];

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const dolares = z.number().min(0).max(100_000);
/** Fechas enteras o de mes («2026-11-22», «22.11.2026», «2026-11»): no cuentan como números de tarjeta. */
const FECHAS =
  /\b(?:20\d{2}([.-])(?:0[1-9]|1[0-2])(?:\1(?:0[1-9]|[12]\d|3[01]))?|(?:0?[1-9]|[12]\d|3[01])([.-])(?:0?[1-9]|1[0-2])\2(?:20\d{2}))\b/g;
/** De una tarjeta solo se guardan los últimos cuatro: un número largo no entra en ningún texto. */
const sinTarjeta = (s: string) => !/\d{11}/.test(s.replace(FECHAS, 'x').replace(/[ .-]/g, ''));
const AVISO_TARJETA = 'De la tarjeta, solo los últimos cuatro números.';

const tarjetaCorta = z
  .string()
  .refine((s) => !s || s === 'PayPal' || /^\d{4}$/.test(s), AVISO_TARJETA);

/** Con qué se paga, hasta cuánto al mes y cómo salió el último pago: lo anota el equipo en el panel. */
const cobroCon = (tarjeta: z.ZodType<string | undefined>) => ({
  /** Los últimos cuatro o «PayPal», nunca más dígitos. */
  tarjeta: tarjeta.optional(),
  topeUsd: dolares.optional(),
  /** La próxima fecha de cobro; las siguientes se cuentan solas desde ella. */
  proximoCobro: fecha.optional(),
  ultimoPago: z
    .object({ estado: z.enum(['pagado', 'pendiente', 'rechazado']), fecha, usd: dolares })
    .optional(),
});

const fila = z.tuple([
  z.number().min(0).max(5),
  z.number().min(0).max(5),
  z.number().min(0).max(5),
  z.number().min(0).max(5).nullable(),
  z.number().min(0).max(5),
]);

const tarifasCon = (cobro: ReturnType<typeof cobroCon>, texto: (s: z.ZodString) => z.ZodString) =>
  z.object({
    /** Fecha en que se anotaron (o se cambiaron) estas tarifas. */
    actualizadas: z.string().max(10),
    whatsapp: z.object({
      vigentesDesde: z.string().max(10),
      fuente: z.string().max(300),
      servicioGratisMes: z.number().int().min(0).max(1_000_000),
      mercados: z.record(z.string().max(60), fila),
    }),
    /** SMS por proveedor y país (ISO de dos letras; «*» para cualquier otro), en dólares por mensaje. */
    sms: z.record(z.string().max(30), z.record(z.string().max(2), z.number().min(0).max(5))),
    correoUsd: z.number().min(0).max(5),
    pushUsd: z.number().min(0).max(5),
    /** Gastos fijos anotados a mano: por mes, por año o una sola vez. */
    fijos: z
      .array(
        z.object({
          id: z.string().max(40),
          nombre: texto(z.string().trim().min(1).max(80)),
          /** `null` = todavía no se sabe: se muestra «Falta», nunca cero. */
          usd: z.number().min(0).max(100_000).nullable(),
          cada: z.enum(['mes', 'anio', 'unico']),
          ...cobro,
        }),
      )
      .max(40),
    /** C-GASTOS-CONECTADOS: lo que se anota de cada proveedor conectado. */
    proveedores: z
      .partialRecord(
        z.enum(PROVEEDORES),
        z.object({ ...cobro, saldoMinimoUsd: dolares.optional() }),
      )
      .default({}),
    /** Desde cuándo corre el periodo de factura actual (YYYY-MM-DD). */
    inicioFactura: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    /**
     * C-GASTOS-META-OFICIAL (3 dic 2026): la zona horaria de la cuenta de Meta. Meta corta sus días y
     * su factura a la medianoche de ESA zona (la de Windoce LLC: Nueva York, 05:00 UTC en invierno);
     * los periodos y el cuadre se cortan igual, o la noche del último día queda fuera.
     */
    zonaHoraria: z.string().max(60).default('America/New_York'),
    /** Facturas reales, para cuadrar el cálculo contra lo cobrado. */
    facturas: z
      .array(
        z.object({
          id: z.string().max(40),
          proveedor: z.enum(['whatsapp', 'sms']),
          desde: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          hasta: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          usd: z.number().min(0).max(100_000),
          nota: texto(z.string().max(120)).default(''),
        }),
      )
      .max(40),
  });
/** Para GUARDAR: aquí corre el filtro de tarjetas. */
export const esquemaTarifas = tarifasCon(cobroCon(tarjetaCorta), (s) =>
  s.refine(sinTarjeta, AVISO_TARJETA),
);
/**
 * Para LEER lo guardado. El filtro no corre: una nota que hoy no entraría borraría de la vista TODAS las
 * tarifas, y el guardado siguiente las pisaría con las de fábrica. Una tarjeta mal anotada se omite.
 */
const esquemaGuardadas = tarifasCon(cobroCon(tarjetaCorta.optional().catch(undefined)), (s) => s);
export type TarifasGastos = z.infer<typeof esquemaTarifas>;

/** Las de fábrica: Meta y Twilio oficiales del 2 dic 2026, y los fijos que dio Richard. */
export const TARIFAS_DE_FABRICA: TarifasGastos = {
  actualizadas: '2026-12-02',
  whatsapp: {
    vigentesDesde: TARIFAS_META_VIGENTES_DESDE,
    fuente: TARIFAS_META_FUENTE,
    servicioGratisMes: SERVICIO_GRATIS_MES,
    mercados: TARIFAS_META_USD,
  },
  // Twilio: lista oficial (assets.cdn.prod.twilio.com/pricing-csv/SMSPricing.csv, 2 dic 2026); en
  // EE. UU. 0,0083 más la tarifa del operador (de 0,0035 a 0,005 por mensaje, unos 0,004).
  // SMS Masivo y LabsMobile: los números con que el equipo calcula su presupuesto (C-SMS-GASTO).
  sms: {
    twilio: { US: 0.0123, CA: 0.0123, VE: 0.2257, PE: 0.2476, CO: 0.0592, MX: 0.1819, '*': 0.09 },
    smsmasivo: { VE: 0.045, '*': 0.045 },
    labsmobile: { '*': 0.09 },
  },
  // El correo va incluido en el plan del sitio y los avisos al celular (Expo y web) no cobran por envío.
  correoUsd: 0,
  pushUsd: 0,
  fijos: [
    { id: 'metricool', nombre: 'Metricool', usd: 25, cada: 'mes' },
    { id: 'expo', nombre: 'Expo (plan Starter)', usd: 19, cada: 'mes' },
    { id: 'apple', nombre: 'Apple Developer', usd: 99, cada: 'anio' },
    { id: 'google-play', nombre: 'Google Play (registro)', usd: 25, cada: 'unico' },
    { id: 'twilio-numero', nombre: 'Twilio (número gratuito)', usd: 2.15, cada: 'mes' },
  ],
  proveedores: {},
  inicioFactura: '2026-12-02',
  zonaHoraria: 'America/New_York',
  facturas: [
    {
      id: 'whatsapp-2026-11',
      proveedor: 'whatsapp',
      desde: '2026-11-22',
      hasta: '2026-12-01',
      usd: 1.19,
      nota: 'Tarjeta terminada en 9811',
    },
  ],
};

export async function leerTarifasGastos(db: D1Database): Promise<TarifasGastos> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_TARIFAS_GASTOS)
    .first<{ valor: string }>()
    .catch(() => null);
  if (!f) return TARIFAS_DE_FABRICA;
  try {
    const r = esquemaGuardadas.safeParse(JSON.parse(f.valor));
    if (r.success) return r.data;
  } catch {
    // Ilegible: van las de fábrica (el panel lo dice y se pueden volver a guardar).
  }
  console.error('gastos: tarifas ilegibles, van las de fábrica');
  return TARIFAS_DE_FABRICA;
}

export async function guardarTarifasGastos(db: D1Database, t: TarifasGastos) {
  await db
    .prepare(
      'INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor',
    )
    .bind(CLAVE_TARIFAS_GASTOS, JSON.stringify(esquemaTarifas.parse(t)))
    .run();
}

// ─────────────────────────────── El cálculo ───────────────────────────────

export type CategoriaGasto =
  | 'autenticacion'
  | 'utilidad'
  | 'marketing'
  | 'servicio'
  | 'servicio_gratis'
  | 'recibido'
  | 'sms'
  | 'correo'
  | 'push'
  | 'ia';

/** Una línea del detalle: cuántos y cuánto, por canal, categoría y mercado o país. */
export type LineaGasto = {
  canal: 'whatsapp' | 'sms' | 'correo' | 'push' | 'ia';
  categoria: CategoriaGasto;
  /** Mercado de Meta (WhatsApp), «proveedor · país» (SMS) o vacío. */
  donde: string;
  cantidad: number;
  /** Sin confirmación de entrega todavía (WhatsApp): no se cobran hasta entregarse. */
  sinConfirmar: number;
  tarifaUsd: number;
  usd: number;
};

export type ResumenPeriodo = {
  desde: string;
  hasta: string;
  /** C-GASTOS-TODOS-LOS-ESTADOS: los estados encendidos cuya base no contestó (sus envíos no están). */
  faltan?: string[];
  totalUsd: number;
  porCanal: Record<LineaGasto['canal'], number>;
  fijosUsd: number;
  lineas: LineaGasto[];
};

const COLUMNA: Record<string, number> = {
  marketing: 0,
  utilidad: 1,
  autenticacion: 2,
  servicio: 4,
};

function tarifaWhatsapp(t: TarifasGastos, mercado: string, categoria: string): number {
  const mercados = new Map(Object.entries(t.whatsapp.mercados));
  const f: FilaMeta | undefined = mercados.get(mercado) ?? mercados.get('Other');
  const i = new Map(Object.entries(COLUMNA)).get(categoria);
  if (!f || i === undefined) return 0;
  return Number(f.at(i) ?? 0);
}

function tarifaSms(t: TarifasGastos, proveedor: string, pais: string): number {
  const p =
    new Map(Object.entries(t.sms)).get(proveedor) ?? new Map(Object.entries(t.sms)).get('twilio');
  if (!p) return 0;
  const m = new Map(Object.entries(p));
  return m.get(pais) ?? m.get('*') ?? 0;
}

const redondear = (x: number) => Math.round(x * 10_000) / 10_000;

/** El país (ISO) de un número en dígitos, para los SMS (los mercados de WhatsApp van aparte). */
const PAISES_SMS: [string, string][] = [
  ['58', 'VE'],
  ['57', 'CO'],
  ['51', 'PE'],
  ['52', 'MX'],
  ['1', 'US'],
];
function paisDeDigitos(d: string): string {
  return PAISES_SMS.find(([p]) => d.startsWith(p))?.[1] ?? '*';
}

/** El número de la fila, en dígitos: el guardado al enviar, o el de la cuenta. */
const SQL_TELEFONO = `COALESCE(NULLIF(s.prefijo_destino, ''), u.telefono_canonico, ct.telefono, u.telefono, '')`;

type Rango = { desde: string; hasta: string };

/**
 * C-GASTOS-TODOS-LOS-ESTADOS (18 dic 2026, Gerencia: «Gastos es dinero, y un número a medias engaña al
 * que lo lee»): lo que se envía a una cuenta queda en la base donde vive. «Gastos» lee la central y cada
 * estado encendido; la base que no contesta queda nombrada en `faltan`, nunca sumada como cero en
 * silencio. Los topes de IA viven siempre en la central (C-TOPES-IA-EN-LA-CENTRAL).
 */
export type BaseGasto = { celda: string | null; db: D1Database | undefined };

/**
 * Lo enviado en un rango [desde, hasta) con su costo. Solo lee. `desde` y `hasta` en
 * «YYYY-MM-DD HH:MM:SS» (UTC, como guarda la base).
 */
export async function gastosDelRango(
  db: D1Database | BaseGasto[],
  t: TarifasGastos,
  r: Rango,
): Promise<ResumenPeriodo> {
  const bases: BaseGasto[] = Array.isArray(db) ? db : [{ celda: null, db }];
  const central = bases.find((b) => !b.celda)?.db;
  if (!central) throw new Error('gastos: falta la base central');
  const faltan = new Set<string>();
  /** La misma consulta en cada base; la que no contesta se nombra (la central sí rompe). */
  const enCadaBase = async <T>(q: (d: D1Database) => Promise<T[] | undefined>): Promise<T[]> =>
    (
      await Promise.all(
        bases.map(async (b) => {
          if (!b.celda) return (await q(central)) ?? [];
          try {
            if (!b.db) throw new Error('base no conectada');
            return (await q(b.db)) ?? [];
          } catch (e) {
            console.error(`gastos: la base de ${b.celda} no contestó`, e);
            faltan.add(b.celda);
            return [];
          }
        }),
      )
    ).flat();
  const lineas = new Map<string, LineaGasto>();
  const sumar = (l: Omit<LineaGasto, 'usd'>) => {
    const k = `${l.canal}|${l.categoria}|${l.donde}`;
    const a = lineas.get(k);
    if (a) {
      a.cantidad += l.cantidad;
      a.sinConfirmar += l.sinConfirmar;
    } else lineas.set(k, { ...l, usd: 0 });
  };

  // 1. Códigos por WhatsApp (plantilla de autenticación) y SMS: una fila por envío.
  const envios = await enCadaBase(async (db) => {
    const { results } = await db
      .prepare(
        `SELECT s.proveedor, s.estado, s.entrega, ${SQL_TELEFONO} AS tel, COUNT(*) AS n
         FROM sms_enviados s
         LEFT JOIN usuarios u ON u.id = s.usuario_id
         LEFT JOIN codigos_telefono ct ON ct.usuario_id = s.usuario_id
        WHERE s.creado_en >= ?1 AND s.creado_en < ?2
        GROUP BY s.proveedor, s.estado, s.entrega, substr(${SQL_TELEFONO}, 1, 4)`,
      )
      .bind(r.desde, r.hasta)
      .all<{
        proveedor: string | null;
        estado: string;
        entrega: string | null;
        tel: string;
        n: number;
      }>();
    return results;
  });
  for (const e of envios) {
    const n = Number(e.n);
    const tel = String(e.tel ?? '').replace(/\D/g, '');
    if (String(e.proveedor ?? '').startsWith('whatsapp')) {
      if (e.estado !== 'enviado' || e.entrega === 'failed') continue;
      const entregado = e.entrega === 'delivered' || e.entrega === 'read';
      const mercado = mercadoMeta(tel);
      sumar({
        canal: 'whatsapp',
        categoria: 'autenticacion',
        donde: mercado,
        cantidad: entregado ? n : 0,
        sinConfirmar: entregado ? 0 : n,
        tarifaUsd: tarifaWhatsapp(t, mercado, 'autenticacion'),
      });
    } else if (e.estado === 'enviado') {
      const proveedor = String(e.proveedor ?? 'twilio');
      const pais = paisDeDigitos(tel);
      sumar({
        canal: 'sms',
        categoria: 'sms',
        donde: `${proveedor} · ${pais === '*' ? '—' : pais}`,
        cantidad: n,
        sinConfirmar: 0,
        tarifaUsd: tarifaSms(t, proveedor, pais),
      });
    }
  }

  // 2. Avisos y recordatorios por WhatsApp: plantillas de utilidad.
  const avisos = await enCadaBase(async (db) => {
    const { results } = await db
      .prepare(
        `SELECT m.estado, COALESCE(u.telefono_canonico, u.telefono, '') AS tel, COUNT(*) AS n
         FROM rezagados_mensajes m LEFT JOIN usuarios u ON u.id = m.usuario_id
        WHERE m.creado_en >= ?1 AND m.creado_en < ?2 AND m.canal IN ('whatsapp', 'whatsapp_aviso')
          AND m.estado IN ('enviado', 'entregado', 'leido')
        GROUP BY m.estado, substr(COALESCE(u.telefono_canonico, u.telefono, ''), 1, 4)`,
      )
      .bind(r.desde, r.hasta)
      .all<{ estado: string; tel: string; n: number }>();
    return results;
  });
  for (const a of avisos) {
    const n = Number(a.n);
    const mercado = mercadoMeta(a.tel);
    const entregado = a.estado !== 'enviado';
    sumar({
      canal: 'whatsapp',
      categoria: 'utilidad',
      donde: mercado,
      cantidad: entregado ? n : 0,
      sinConfirmar: entregado ? 0 : n,
      tarifaUsd: tarifaWhatsapp(t, mercado, 'utilidad'),
    });
  }

  // 3. Conversaciones por WhatsApp con Camila o el equipo: lo que escribe la persona no se cobra; las
  // respuestas son de servicio, gratis las primeras del mes por número y cobradas desde la siguiente.
  const inicioMes = `${r.desde.slice(0, 7)}-01 00:00:00`;
  const conversas = await enCadaBase(async (db) => {
    const { results } = await db
      .prepare(
        `SELECT m.autor, m.creado_en >= ?1 AS dentro, COALESCE(p.telefono, u.telefono_canonico, '') AS tel,
              COUNT(*) AS n
         FROM camila_mensajes m JOIN camila_personas p ON p.id = m.persona_id
         LEFT JOIN usuarios u ON u.id = p.usuario_id
        WHERE m.canal = 'whatsapp' AND m.creado_en >= ?3 AND m.creado_en < ?2
        GROUP BY m.autor, dentro, substr(COALESCE(p.telefono, u.telefono_canonico, ''), 1, 4)`,
      )
      .bind(r.desde, r.hasta, inicioMes < r.desde ? inicioMes : r.desde)
      .all<{ autor: string; dentro: number; tel: string; n: number }>();
    return results;
  });
  // Las respuestas del mes ANTES del rango ya gastaron parte de las gratis.
  let gratisUsadas = conversas
    .filter((c) => c.autor !== 'persona' && !Number(c.dentro))
    .reduce((s, c) => s + Number(c.n), 0);
  for (const c of conversas.filter((x) => Number(x.dentro))) {
    const n = Number(c.n);
    const mercado = mercadoMeta(c.tel);
    if (c.autor === 'persona') {
      sumar({
        canal: 'whatsapp',
        categoria: 'recibido',
        donde: mercado,
        cantidad: n,
        sinConfirmar: 0,
        tarifaUsd: 0,
      });
      continue;
    }
    const libres = Math.max(0, Math.min(n, t.whatsapp.servicioGratisMes - gratisUsadas));
    gratisUsadas += n;
    if (libres)
      sumar({
        canal: 'whatsapp',
        categoria: 'servicio_gratis',
        donde: mercado,
        cantidad: libres,
        sinConfirmar: 0,
        tarifaUsd: 0,
      });
    if (n - libres)
      sumar({
        canal: 'whatsapp',
        categoria: 'servicio',
        donde: mercado,
        cantidad: n - libres,
        sinConfirmar: 0,
        tarifaUsd: tarifaWhatsapp(t, mercado, 'servicio'),
      });
  }

  // 4. Correo y avisos al celular: se cuentan (su tarifa por envío es la anotada, hoy cero).
  const contar = async (sql: string) => {
    const filas = await enCadaBase(async (db) => [
      await db.prepare(sql).bind(r.desde, r.hasta).first<{ n: number }>(),
    ]);
    return { n: filas.reduce((s2, f) => s2 + Number(f?.n ?? 0), 0) };
  };
  const [correos, push, ia] = await Promise.all([
    contar(
      `SELECT COUNT(*) AS n FROM comunicaciones
        WHERE canal = 'correo' AND estado = 'enviado' AND creado_en >= ?1 AND creado_en < ?2`,
    ),
    contar('SELECT COUNT(*) AS n FROM avisos_enviados WHERE creado_en >= ?1 AND creado_en < ?2'),
    central
      .prepare(
        'SELECT COALESCE(SUM(microdolares), 0) AS m, COALESCE(SUM(llamadas), 0) AS n FROM camila_gasto WHERE dia >= ?1 AND dia < ?2',
      )
      .bind(r.desde.slice(0, 10), r.hasta.slice(0, 10))
      .first<{ m: number; n: number }>(),
  ]);
  if (Number(correos?.n ?? 0))
    sumar({
      canal: 'correo',
      categoria: 'correo',
      donde: '',
      cantidad: Number(correos?.n),
      sinConfirmar: 0,
      tarifaUsd: t.correoUsd,
    });
  if (Number(push?.n ?? 0))
    sumar({
      canal: 'push',
      categoria: 'push',
      donde: '',
      cantidad: Number(push?.n),
      sinConfirmar: 0,
      tarifaUsd: t.pushUsd,
    });

  const lista = [...lineas.values()].map((l) => ({
    ...l,
    usd: redondear(l.cantidad * l.tarifaUsd),
  }));
  // La IA de Camila: lo que ya mide su contador del día (sin tarifa por envío).
  const iaUsd = Number(ia?.m ?? 0) / 1_000_000;
  if (iaUsd || Number(ia?.n ?? 0))
    lista.push({
      canal: 'ia',
      categoria: 'ia',
      donde: '',
      cantidad: Number(ia?.n ?? 0),
      sinConfirmar: 0,
      tarifaUsd: 0,
      usd: redondear(iaUsd),
    });
  const porCanal = { whatsapp: 0, sms: 0, correo: 0, push: 0, ia: 0 };
  for (const l of lista) porCanal[l.canal] = redondear(porCanal[l.canal] + l.usd);
  const fijosUsd = fijosDelRango(t, r);
  const variable = Object.values(porCanal).reduce((s, x) => s + x, 0);
  return {
    desde: r.desde,
    hasta: r.hasta,
    ...(faltan.size ? { faltan: [...faltan].sort() } : {}),
    porCanal,
    fijosUsd,
    totalUsd: redondear(variable + fijosUsd),
    lineas: lista.sort((a, b) => b.usd - a.usd || b.cantidad - a.cantidad),
  };
}

/**
 * C-GASTOS-CONECTADOS: lo gastado en SMS por proveedor y día de la zona, desde `dia` (incluido). Si una
 * base no contesta, falla entera: una suma a medias nunca se muestra como el total.
 */
export async function smsPorDia(
  bases: readonly D1Database[],
  t: TarifasGastos,
  dia: string,
  ahora: Date,
): Promise<Map<string, Record<string, number>>> {
  // Por hora universal: así cada envío cae en el día de la zona también cuando cambia el horario.
  const filas = (
    await Promise.all(
      bases.map((db) =>
        db
          .prepare(
            `SELECT COALESCE(s.proveedor, 'twilio') AS proveedor, substr(s.creado_en, 1, 13) AS hora,
                    substr(${SQL_TELEFONO}, 1, 4) AS tel, COUNT(*) AS n
               FROM sms_enviados s
               LEFT JOIN usuarios u ON u.id = s.usuario_id
               LEFT JOIN codigos_telefono ct ON ct.usuario_id = s.usuario_id
              WHERE s.creado_en >= ?1 AND s.creado_en <= ?2 AND s.estado = 'enviado'
                AND COALESCE(s.proveedor, 'twilio') NOT LIKE 'whatsapp%'
              GROUP BY 1, 2, 3`,
          )
          .bind(sql(medianocheEnZona(dia, t.zonaHoraria)), sql(ahora))
          .all<{ proveedor: string; hora: string; tel: string; n: number }>(),
      ),
    )
  ).flatMap((r) => r.results);
  const total = new Map<string, Map<string, number>>();
  for (const f of filas) {
    const d = fechaEnZona(new Date(`${f.hora.replace(' ', 'T')}:00:00Z`), t.zonaHoraria);
    const usd = Number(f.n) * tarifaSms(t, f.proveedor, paisDeDigitos(f.tel.replace(/\D/g, '')));
    const dias = total.get(f.proveedor) ?? new Map<string, number>();
    dias.set(d, redondear((dias.get(d) ?? 0) + usd));
    total.set(f.proveedor, dias);
  }
  return new Map([...total].map(([p, dias]) => [p, Object.fromEntries(dias)]));
}

/** Lo que toca de los gastos fijos a ese rango (por días; lo de una sola vez no se reparte). */
export function fijosDelRango(t: TarifasGastos, r: Rango): number {
  const dias = Math.max(0, (Date.parse(`${r.hasta}Z`) - Date.parse(`${r.desde}Z`)) / 86_400_000);
  const total = t.fijos.reduce(
    (s, f) =>
      s +
      (f.cada === 'mes'
        ? ((f.usd ?? 0) * dias) / 30.4375
        : f.cada === 'anio'
          ? ((f.usd ?? 0) * dias) / 365
          : 0),
    0,
  );
  return redondear(total);
}

const sql = (d: Date) => d.toISOString().slice(0, 19).replace('T', ' ');

/** Cuánto le suma la zona a la hora universal en ese instante (en milisegundos). */
function desfaseMs(zona: string, instante: Date): number {
  const partes = new Map(
    new Intl.DateTimeFormat('en-US', {
      timeZone: zona,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(instante)
      .map((p) => [p.type, Number(p.value)] as const),
  );
  const n = (k: Intl.DateTimeFormatPartTypes) => partes.get(k) ?? 0;
  const comoUtc = Date.UTC(
    n('year'),
    n('month') - 1,
    n('day'),
    n('hour'),
    n('minute'),
    n('second'),
  );
  return comoUtc - Math.floor(instante.getTime() / 1000) * 1000;
}

/** La medianoche de una fecha («2026-11-22») en esa zona, como instante universal. */
export function medianocheEnZona(fecha: string, zona: string): Date {
  const ingenua = Date.parse(`${fecha.slice(0, 10)}T00:00:00Z`);
  let t = ingenua - desfaseMs(zona, new Date(ingenua));
  // Si en esas horas cambia el horario de verano, se corrige con el desfase de ese instante.
  t = ingenua - desfaseMs(zona, new Date(t));
  return new Date(t);
}

/** La fecha («YYYY-MM-DD») que es en esa zona en ese instante. */
export function fechaEnZona(instante: Date, zona: string): string {
  return new Date(instante.getTime() + desfaseMs(zona, instante)).toISOString().slice(0, 10);
}

export const masDias = (fecha: string, n: number) =>
  new Date(Date.parse(`${fecha}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/**
 * Hoy, esta semana (desde el lunes), este mes y el periodo de factura, hasta ahora, cortados a la
 * medianoche de la zona de la cuenta de Meta (C-GASTOS-META-OFICIAL). `finMeta` es la medianoche
 * siguiente: Meta cuenta por días enteros.
 */
export function periodos(t: TarifasGastos, ahora = new Date()) {
  const zona = t.zonaHoraria;
  const hoy = fechaEnZona(ahora, zona);
  const diaSemana = new Date(`${hoy}T00:00:00Z`).getUTCDay();
  const lunes = masDias(hoy, -((diaSemana + 6) % 7));
  const mes = `${hoy.slice(0, 7)}-01`;
  const hasta = sql(new Date(ahora.getTime() + 1000));
  const finMeta = medianocheEnZona(masDias(hoy, 1), zona);
  const rango = (desde: string) => ({
    desde: sql(medianocheEnZona(desde, zona)),
    hasta,
    desdeMeta: medianocheEnZona(desde, zona),
    finMeta,
  });
  return {
    /** La fecha de hoy en esa zona (C-GASTOS-CONECTADOS). */
    hoyFecha: hoy,
    hoy: rango(hoy),
    semana: rango(lunes),
    mes: rango(mes),
    factura: rango(t.inicioFactura),
  };
}

/** Cada factura real contra lo que calcula el sistema para ese mismo rango (días completos). */
export async function cuadres(db: D1Database | BaseGasto[], t: TarifasGastos, env?: Env) {
  return Promise.all(
    t.facturas.map(async (f) => {
      // Días enteros en la zona de la cuenta de Meta: así corta su factura (C-GASTOS-META-OFICIAL).
      const desde = medianocheEnZona(f.desde, t.zonaHoraria);
      const hasta = medianocheEnZona(masDias(f.hasta, 1), t.zonaHoraria);
      const [r, segunMeta] = await Promise.all([
        gastosDelRango(db, t, { desde: sql(desde), hasta: sql(hasta) }),
        f.proveedor === 'whatsapp'
          ? whatsappSegunMeta(env, desde, hasta)
          : Promise.resolve<SegunMeta | null>(null),
      ]);
      const calculado = r.porCanal[f.proveedor];
      const sinConfirmar = r.lineas
        .filter((l) => l.canal === f.proveedor)
        .reduce((s, l) => s + l.sinConfirmar, 0);
      return {
        ...f,
        calculadoUsd: calculado,
        diferenciaUsd: redondear(f.usd - calculado),
        mensajes: r.lineas
          .filter((l) => l.canal === f.proveedor)
          .reduce((s, l) => s + l.cantidad, 0),
        sinConfirmar,
        lineas: r.lineas.filter((l) => l.canal === f.proveedor),
        // C-GASTOS-META-OFICIAL: lo que Meta dice que cobró en esos mismos días.
        segunMeta,
      };
    }),
  );
}

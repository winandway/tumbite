import { contarEnTodas } from './topesGlobales';
import { exigirAutorizado } from './destinosDePruebas';
import type { Env } from './env';

/**
 * C-SMS-VENEZUELA (22 nov 2026, Venezuela): los SMS a celulares de Venezuela (+58) salen por SMS Masivo
 * Venezuela, un proveedor local, unas cinco veces más barato que Twilio para ese país. Una solicitud =
 * un destinatario. Nace APAGADO: solo manda con SMSMASIVO_ENCENDIDO=si Y su llave; sin eso todo sigue
 * como antes (Twilio, y a Venezuela solo el pánico).
 *
 * Qué NO tocar: el tope diario (C-NUBE-PRESUPUESTO aplicado al dinero), la dirección fija del proveedor
 * (solo se cambia a localhost para el simulador) y la llave, que vive solo en la variable del servidor.
 */
const SMSMASIVO_REAL = 'https://smsmasivovenezuela.com';
export const PROVEEDOR_SMSMASIVO = 'smsmasivo';
export const PREFIJO_VENEZUELA = '+58';
/** Tope de fábrica: 150 SMS al día (unos 6,75 USD al precio básico). Se cambia con SMSMASIVO_TOPE_DIA. */
export const TOPE_SMSMASIVO_DIA = 150;
const TIEMPO_MS = 10_000;
/** Si el proveedor pide esperar (429), se espera como mucho esto y se reintenta UNA vez. */
const ESPERA_MAXIMA_MS = 2_000;

export let ultimoErrorSmsMasivo: { cuando: string; motivo: string } | null = null;
/** Solo para pruebas. */
export function olvidarErrorSmsMasivo() {
  ultimoErrorSmsMasivo = null;
}
export function anotarErrorSmsMasivo(motivo: string) {
  ultimoErrorSmsMasivo = { cuando: new Date().toISOString(), motivo };
}

export const smsMasivoConfigurado = (env: Env) => Boolean(env.SMSMASIVO_API_KEY);
/** Encendido de verdad: la llave y el interruptor. Uno solo no basta. */
export const smsMasivoEncendido = (env: Env) =>
  smsMasivoConfigurado(env) && env.SMSMASIVO_ENCENDIDO === 'si';
/** ¿Este número sale por el proveedor de Venezuela? */
export const vaPorSmsMasivo = (env: Env, para: string) =>
  smsMasivoEncendido(env) && para.startsWith(PREFIJO_VENEZUELA);

export function topeSmsMasivo(env: Env): number {
  const n = Number(env.SMSMASIVO_TOPE_DIA);
  return Number.isInteger(n) && n >= 0 && n <= 5000 ? n : TOPE_SMSMASIVO_DIA;
}

function base(env: Env) {
  const u = env.SMSMASIVO_API_URL;
  if (!u) return SMSMASIVO_REAL;
  try {
    const o = new URL(u);
    return o.hostname === 'localhost' || o.hostname === '127.0.0.1' ? o.origin : SMSMASIVO_REAL;
  } catch {
    return SMSMASIVO_REAL;
  }
}

type Respuesta = {
  requestId?: string;
  id?: string;
  status?: string;
  errorCode?: string;
  code?: string | number;
  error?: string | { code?: string | number; message?: string; details?: unknown };
  errors?: unknown;
  message?: string;
  msg?: string;
  detail?: string;
  reason?: string;
  description?: string;
  data?: Respuesta;
};

/**
 * C-CODIGO-LLEGA (6 dic 2026): el motivo de un fallo sin números de teléfono, códigos ni llaves, para
 * guardarlo en `sms_enviados.entrega_error` (antes se perdía y la fila quedaba «error» sin causa).
 */
export function motivoSeguro(texto: string, max = 300): string {
  return texto
    .replace(/bearer\s+\S+/gi, 'Bearer [llave]')
    .replace(/\+?\d[\d\s().-]{4,}\d/g, '[número]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/** Lo que dicen los errores en lista (`errors: [{ message }]` o `errors: { campo: [..] }`). */
function deErrores(e: unknown): string {
  if (!e) return '';
  if (typeof e === 'string') return e;
  if (Array.isArray(e))
    return e
      .map((x) =>
        typeof x === 'string'
          ? x
          : typeof x === 'object' && x
            ? String(
                (x as { message?: unknown; msg?: unknown; code?: unknown }).message ??
                  (x as { msg?: unknown }).msg ??
                  (x as { code?: unknown }).code ??
                  JSON.stringify(x),
              )
            : String(x),
      )
      .join('; ');
  if (typeof e === 'object') return JSON.stringify(e);
  return String(e);
}
const ESTADOS_FALLIDOS: ReadonlySet<string> = new Set([
  'FAILED',
  'REJECTED',
  'ERROR',
  'UNDELIVERED',
]);

function leer(r: Respuesta | null, crudo = '') {
  const d = r?.data && typeof r.data === 'object' ? { ...r, ...r.data } : (r ?? {});
  // C-CODIGO-LLEGA: antes solo se miraba el código del error; el mensaje, la lista de errores y el
  // detalle se perdían (23 de 44 fallos de la semana quedaron sin causa). Ahora se junta todo lo que diga.
  const partes = [
    d.errorCode,
    typeof d.error === 'object' && d.error
      ? [d.error.code, d.error.message, deErrores(d.error.details)].filter(Boolean).join(' ')
      : d.error,
    deErrores(d.errors),
    d.message,
    d.msg,
    d.detail,
    d.reason,
    d.description,
    d.code,
  ]
    .map((x) => (x === undefined || x === null ? '' : String(x).trim()))
    .filter(Boolean);
  const motivo = [...new Set(partes)].join(' · ') || (r ? '' : crudo);
  return {
    requestId: String(d.requestId ?? d.id ?? ''),
    estado: String(d.status ?? '').toUpperCase(),
    motivo: motivoSeguro(motivo),
  };
}

/** Lee la respuesta una sola vez: JSON si se puede; si no, el texto (una página de error, por ejemplo). */
async function respuestaDe(res: Response) {
  const crudo = await res.text().catch(() => '');
  let json: Respuesta | null;
  try {
    json = crudo ? (JSON.parse(crudo) as Respuesta) : null;
  } catch {
    json = null;
  }
  return leer(json && typeof json === 'object' ? json : null, motivoSeguro(crudo, 200));
}

/** Cuántos SMS salieron por este proveedor en las últimas 24 horas (cuentan también los fallidos). */
export async function smsMasivoDeHoy(db: D1Database, env?: Env): Promise<number> {
  // C-TOPES-DE-ENVIO-GLOBALES: el cupo del día es uno para todos los estados.
  return contarEnTodas(
    env,
    db,
    "SELECT COUNT(*) AS n FROM sms_enviados WHERE proveedor = ? AND creado_en >= datetime('now', '-1 day')",
    PROVEEDOR_SMSMASIVO,
  );
}

/**
 * ¿Se puede contar con este proveedor AHORA para algo que la persona necesita para seguir (su código)?
 * Encendido, con cupo del día y sin que su último envío (en la última media hora) haya fallado. Si no,
 * no se le exige el código a nadie: nadie queda trancado por créditos agotados o por el tope.
 */
export async function smsMasivoDisponible(env: Env, db: D1Database): Promise<boolean> {
  if (!smsMasivoEncendido(env)) return false;
  try {
    if ((await smsMasivoDeHoy(db, env)) >= topeSmsMasivo(env)) return false;
    const ultimo = await db
      .prepare(
        "SELECT estado FROM sms_enviados WHERE proveedor = ? AND creado_en >= datetime('now', '-30 minutes') ORDER BY creado_en DESC, rowid DESC LIMIT 1",
      )
      .bind(PROVEEDOR_SMSMASIVO)
      .first<{ estado: string }>();
    return ultimo?.estado !== 'error';
  } catch (e) {
    console.error('sms venezuela: no se pudo comprobar si está disponible', String(e));
    return false;
  }
}

/**
 * Manda UN SMS. «referencia» es nuestro id del envío: va como Idempotency-Key (el proveedor no cobra dos
 * veces el mismo) y como «reference». Devuelve el requestId del proveedor o lanza con el motivo.
 */
export async function enviarPorSmsMasivo(
  env: Env,
  para: string,
  texto: string,
  referencia: string,
  esperar: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<string> {
  if (!smsMasivoEncendido(env)) throw new Error('SMS Masivo Venezuela está apagado');
  await exigirAutorizado(env, 'numero', para);
  const pedir = () =>
    fetch(`${base(env)}/api/v1/messages`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${env.SMSMASIVO_API_KEY}`,
        'content-type': 'application/json',
        'idempotency-key': referencia,
      },
      body: JSON.stringify({ channel: 'SMS', to: para, message: texto, reference: referencia }),
      signal: AbortSignal.timeout(TIEMPO_MS),
    });
  let res = await pedir();
  if (res.status === 429) {
    const pide = Number(res.headers.get('retry-after') ?? '');
    const ms = Number.isFinite(pide) && pide > 0 ? pide * 1000 : ESPERA_MAXIMA_MS;
    if (ms > ESPERA_MAXIMA_MS)
      throw new Error(`SMS Masivo Venezuela pide esperar ${Math.round(ms / 1000)} s (429)`);
    await esperar(ms);
    res = await pedir();
  }
  const r = await respuestaDe(res);
  if (!res.ok)
    throw new Error(
      `SMS Masivo Venezuela respondió ${res.status}${r.motivo ? `: ${r.motivo}` : ' sin decir por qué'}`,
    );
  if (ESTADOS_FALLIDOS.has(r.estado))
    throw new Error(`SMS Masivo Venezuela: ${r.estado}${r.motivo ? ` / ${r.motivo}` : ''}`);
  if (!r.requestId)
    throw new Error(
      `SMS Masivo Venezuela no devolvió el número de solicitud${r.motivo ? `: ${r.motivo}` : ''}`,
    );
  return r.requestId;
}

/** El estado de un envío ya hecho, tal como lo dice el proveedor (ENTREGADO, FALLIDO…). Solo lee. */
export async function estadoEnSmsMasivo(
  env: Env,
  requestId: string,
): Promise<{ estado: string; motivo: string }> {
  if (!smsMasivoConfigurado(env)) throw new Error('SMS Masivo Venezuela no tiene llave');
  const res = await fetch(`${base(env)}/api/v1/messages/${encodeURIComponent(requestId)}`, {
    headers: { authorization: `Bearer ${env.SMSMASIVO_API_KEY}` },
    signal: AbortSignal.timeout(TIEMPO_MS),
  });
  const r = await respuestaDe(res);
  if (!res.ok)
    throw new Error(
      `SMS Masivo Venezuela respondió ${res.status}${r.motivo ? `: ${r.motivo}` : ''}`,
    );
  return { estado: r.estado || 'DESCONOCIDO', motivo: r.motivo };
}

/**
 * La pieza del canario. «pendiente» = apagado o sin llave (lo normal hoy); «tope» = se alcanzó el
 * máximo del día y los SMS a Venezuela dejaron de salir; «error» = el último envío falló.
 */
export async function saludSmsMasivo(
  env: Env,
  db: D1Database | undefined,
): Promise<'ok' | 'error' | 'pendiente' | 'tope'> {
  if (!smsMasivoEncendido(env)) return 'pendiente';
  if (db && (await smsMasivoDeHoy(db, env)) >= topeSmsMasivo(env)) return 'tope';
  return ultimoErrorSmsMasivo ? 'error' : 'ok';
}

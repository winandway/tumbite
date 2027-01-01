import { correoCanonico } from '@tumbite/compartido';
import type { Env } from './env';

/**
 * C-WHATSAPP-ENCUENTRA-SU-ESTADO (1 ene 2027, antes de mudar Carabobo) — Venezuela. El WhatsApp entra por
 * una sola puerta, sin sesión, a la central. Con su estado encendido, la cuenta de quien escribe, su
 * conversación y sus viajes viven en la base del estado: en la central solo queda un reflejo. Aquí se mira
 * el directorio (una lectura por número) y cada mensaje se atiende en SU base. Quien no tiene cuenta, o con
 * los estados apagados: la central, como hoy. El correo de soporte, igual (C-CORREO-ENCUENTRA-SU-ESTADO).
 */
async function entornoDe(env: Env, numeros: string[]): Promise<Map<string, Env>> {
  const r = new Map<string, Env>();
  if (!env.CELDAS_ENCENDIDAS || env.CELDA || !env.DB || !numeros.length) return r;
  const sql = 'SELECT celda, telefono AS v FROM directorio_cuentas WHERE telefono = ?';
  const results: { celda: string; v: string }[] = [];
  for (const v of numeros)
    results.push(
      ...(await env.DB.prepare(sql).bind(v).all<{ celda: string; v: string }>()).results,
    );
  for (const f of results) {
    const e = await entornoDelEstado(env, f.celda, 'whatsapp');
    if (e) r.set(f.v, e);
  }
  return r;
}

/** El entorno de un estado, o nada (y queda escrito) si su base no está conectada. */
async function entornoDelEstado(env: Env, celda: string, canal: string): Promise<Env | null> {
  const { celdasEncendidas, conBasesConReintento, envDeCelda, tieneCelda } =
    await import('./celdas');
  if (!tieneCelda(celda) || !celdasEncendidas(env).has(celda)) return null;
  const e = envDeCelda(env, celda);
  if (!('error' in e)) return conBasesConReintento(e.env);
  // Nunca callado: sin su base se atiende en la central, donde es una desconocida.
  console.error(`${canal}: la base de ${celda} no está conectada; se atiende en la central`);
  return null;
}

const GMAIL = /@(gmail|googlemail)\.com$/;

/** El estado de un correo, por el directorio, también con los alias que Camila ya reconoce. */
async function celdaDelCorreo(db: D1Database, de: string): Promise<string | null> {
  const correo = de.trim().toLowerCase();
  const canonico = correoCanonico(correo);
  const porCorreo = (sql: string, ...v: string[]) =>
    db
      .prepare(`SELECT celda FROM directorio_cuentas WHERE ${sql} LIMIT 1`)
      .bind(...v)
      .first<string>('celda');
  return (
    (await porCorreo('correo = ? COLLATE NOCASE', correo)) ??
    (canonico === correo ? null : await porCorreo('correo = ? COLLATE NOCASE', canonico)) ??
    (GMAIL.test(correo)
      ? await porCorreo(
          "lower(substr(correo, instr(correo, '@'))) IN ('@gmail.com', '@googlemail.com') AND replace(lower(substr(correo, 1, instr(correo, '@') - 1)), '.', '') || '@gmail.com' = ?",
          canonico,
        )
      : null)
  );
}

/**
 * C-REMITENTE-ESPERA-EL-CORTE (1 ene 2027, hallazgo del dueño de Camila) — Venezuela. Mientras un estado se
 * muda o está en pausa, nadie escribe en su base: tampoco un WhatsApp o un correo suyo, que entran sin
 * sesión. Con un error no se pierde nada: Meta repite el aviso y el correo se desvía al buzón del equipo.
 * Solo se llama con algún estado detenido: los demás días no lee nada.
 */
export async function remitenteDetenido(
  req: Request,
  env: Env,
  detenidos: ReadonlySet<string>,
): Promise<boolean> {
  const ruta = new URL(req.url).pathname;
  const esCorreo = ruta === '/datos/gerente/camila/correo';
  if (!env.DB || req.method !== 'POST' || (!esCorreo && ruta !== '/datos/whatsapp/aviso'))
    return false;
  const d = (await req
    .clone()
    .json()
    .catch(() => null)) as ({ de?: unknown } & AvisoMeta) | null;
  // Una cuenta que todavía no pasó vive en la central: su estado lo dice su ciudad.
  const { celdaDeZonaConCatalogo } = await import('./celdas');
  const enLaCentral = async (donde: string, valor: string) => {
    const zona = await env
      .DB!.prepare(
        `SELECT zona_id FROM usuarios WHERE ${donde} = ? AND clave_hash <> '!reflejo' AND rol <> 'admin' LIMIT 1`,
      )
      .bind(valor)
      .first<string>('zona_id');
    return zona ? await celdaDeZonaConCatalogo(env, zona) : null;
  };
  if (esCorreo) {
    if (typeof d?.de !== 'string') return false;
    const celda =
      (await celdaDelCorreo(env.DB, d.de)) ??
      (await enLaCentral('correo_canonico', correoCanonico(d.de)));
    return Boolean(celda && detenidos.has(celda));
  }
  for (const numero of numerosDe(d ?? {})) {
    const celda =
      (await env.DB.prepare('SELECT celda FROM directorio_cuentas WHERE telefono = ? LIMIT 1')
        .bind(numero)
        .first<string>('celda')) ?? (await enLaCentral('telefono', numero));
    if (celda && detenidos.has(celda)) return true;
  }
  return false;
}

/**
 * C-CORREO-ENCUENTRA-SU-ESTADO (1 ene 2027, orden de Richard) — Venezuela. El correo de soporte se atiende
 * en la base donde vive la cuenta de quien escribe. Lo dice el directorio, también con los alias que
 * Camila ya reconoce («+algo», y los puntos de Gmail). La respuesta al hilo de un candidato a Gerente
 * («support+g…») se queda en la base donde está esa ficha.
 */
export async function entornoDelCorreo(env: Env, d: { de: string; para?: string }): Promise<Env> {
  if (!env.CELDAS_ENCENDIDAS || env.CELDA || !env.DB) return env;
  const celda = await celdaDelCorreo(env.DB, d.de);
  const suyo = celda ? await entornoDelEstado(env, celda, 'correo') : null;
  const candidato = suyo && /\+g([0-9a-f]{20})@/i.exec(d.para ?? '')?.[1]?.toLowerCase();
  if (!suyo?.DB || !candidato) return suyo ?? env;
  const ahi = await suyo.DB.prepare(
    'SELECT 1 AS si FROM postulaciones_gerente_mensajes WHERE hilo = ? LIMIT 1',
  )
    .bind(candidato)
    .first();
  return ahi ? suyo : env;
}

type ConNumero = { from?: string; recipient_id?: string };
type Valor = { messages?: ConNumero[]; statuses?: ConNumero[] } & Record<string, unknown>;
export type AvisoMeta = {
  entry?: { changes?: { field?: string; value?: Valor }[] }[];
};

const numeroDe = (m: ConNumero) => `+${(m.from ?? m.recipient_id ?? '').replace(/\D/g, '')}`;

const numerosDe = (aviso: AvisoMeta) => [
  ...new Set(
    (aviso.entry ?? [])
      .flatMap((e) => e.changes ?? [])
      .flatMap((c) => [...(c.value?.messages ?? []), ...(c.value?.statuses ?? [])].map(numeroDe)),
  ),
];

/** El aviso de Meta partido por base: cada mensaje y cada estado de entrega, en la de su número. */
export async function repartirAviso(
  env: Env,
  aviso: AvisoMeta,
): Promise<{ env: Env; aviso: AvisoMeta }[]> {
  const numeros = numerosDe(aviso);
  const suyos = await entornoDe(env, numeros);
  if (!suyos.size) return [{ env, aviso }];
  const entornos = [...new Map([...suyos.values()].map((e) => [e.CELDA, e])).values()];
  const para = (cual: Env | null): AvisoMeta => {
    const mio = (m: ConNumero) => (suyos.get(numeroDe(m))?.CELDA ?? null) === (cual?.CELDA ?? null);
    return {
      entry: (aviso.entry ?? []).map((e) => ({
        ...e,
        // Lo que no es de una persona (una plantilla, la calidad del número) se queda en la central.
        changes: (e.changes ?? [])
          .filter((c) => !cual || c.value?.messages || c.value?.statuses)
          .map((c) => ({
            ...c,
            value: c.value && {
              ...c.value,
              ...(c.value.messages ? { messages: c.value.messages.filter(mio) } : {}),
              ...(c.value.statuses ? { statuses: c.value.statuses.filter(mio) } : {}),
            },
          })),
      })),
    };
  };
  return [{ env, aviso: para(null) }, ...entornos.map((e) => ({ env: e, aviso: para(e) }))];
}

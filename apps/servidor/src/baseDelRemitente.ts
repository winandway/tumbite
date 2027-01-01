import type { Env } from './env';

/**
 * C-CAMILA-ENCUENTRA-SU-ESTADO (1 ene 2027, antes de mudar Carabobo) — Venezuela. El WhatsApp y el correo
 * de soporte entran por una sola puerta, sin sesión, a la central. Con su estado encendido, la cuenta de
 * quien escribe, su conversación y sus viajes viven en la base del estado: en la central solo queda un
 * reflejo y Camila la habría tratado como a una desconocida. Aquí se mira el directorio (una lectura) y
 * cada mensaje se atiende en SU base. Quien no tiene cuenta, o con los estados apagados: la central, como hoy.
 */
async function entornoDe(
  env: Env,
  donde: 'correo' | 'telefono',
  valores: string[],
): Promise<Map<string, Env>> {
  const r = new Map<string, Env>();
  if (!env.CELDAS_ENCENDIDAS || env.CELDA || !env.DB || !valores.length) return r;
  const { celdasEncendidas, conBasesConReintento, envDeCelda, tieneCelda } =
    await import('./celdas');
  const encendidas = celdasEncendidas(env);
  const sql =
    donde === 'correo'
      ? 'SELECT celda, correo AS v FROM directorio_cuentas WHERE correo = ? COLLATE NOCASE'
      : 'SELECT celda, telefono AS v FROM directorio_cuentas WHERE telefono = ?';
  const results: { celda: string; v: string }[] = [];
  for (const v of valores)
    results.push(
      ...(await env.DB.prepare(sql).bind(v).all<{ celda: string; v: string }>()).results,
    );
  for (const f of results) {
    if (!tieneCelda(f.celda) || !encendidas.has(f.celda)) continue;
    const e = envDeCelda(env, f.celda);
    if (!('error' in e)) r.set(f.v.toLowerCase(), conBasesConReintento(e.env));
  }
  return r;
}

export async function entornoDelCorreo(env: Env, de: string): Promise<Env> {
  const correo = de.trim().toLowerCase();
  return (await entornoDe(env, 'correo', [correo])).get(correo) ?? env;
}

type ConNumero = { from?: string; recipient_id?: string };
type Valor = { messages?: ConNumero[]; statuses?: ConNumero[] } & Record<string, unknown>;
export type AvisoMeta = {
  entry?: { changes?: { field?: string; value?: Valor }[] }[];
};

const numeroDe = (m: ConNumero) => `+${(m.from ?? m.recipient_id ?? '').replace(/\D/g, '')}`;

/** El aviso de Meta partido por base: cada mensaje y cada estado de entrega, en la de su número. */
export async function repartirAviso(
  env: Env,
  aviso: AvisoMeta,
): Promise<{ env: Env; aviso: AvisoMeta }[]> {
  const cambios = (aviso.entry ?? []).flatMap((e) => e.changes ?? []);
  const numeros = [
    ...new Set(
      cambios.flatMap((c) =>
        [...(c.value?.messages ?? []), ...(c.value?.statuses ?? [])].map(numeroDe),
      ),
    ),
  ];
  const suyos = await entornoDe(env, 'telefono', numeros);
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

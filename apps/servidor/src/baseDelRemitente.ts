import type { Env } from './env';

/**
 * C-WHATSAPP-ENCUENTRA-SU-ESTADO (1 ene 2027, antes de mudar Carabobo) — Venezuela. El WhatsApp entra por
 * una sola puerta, sin sesión, a la central. Con su estado encendido, la cuenta de quien escribe, su
 * conversación y sus viajes viven en la base del estado: en la central solo queda un reflejo. Aquí se mira
 * el directorio (una lectura por número) y cada mensaje se atiende en SU base. Quien no tiene cuenta, o con
 * los estados apagados: la central, como hoy. El correo de soporte espera el sí del dueño de Camila
 * (docs/DESPUES-DE-LA-1.0.md).
 */
async function entornoDe(env: Env, numeros: string[]): Promise<Map<string, Env>> {
  const r = new Map<string, Env>();
  if (!env.CELDAS_ENCENDIDAS || env.CELDA || !env.DB || !numeros.length) return r;
  const { celdasEncendidas, conBasesConReintento, envDeCelda, tieneCelda } =
    await import('./celdas');
  const encendidas = celdasEncendidas(env);
  const sql = 'SELECT celda, telefono AS v FROM directorio_cuentas WHERE telefono = ?';
  const results: { celda: string; v: string }[] = [];
  for (const v of numeros)
    results.push(
      ...(await env.DB.prepare(sql).bind(v).all<{ celda: string; v: string }>()).results,
    );
  for (const f of results) {
    if (!tieneCelda(f.celda) || !encendidas.has(f.celda)) continue;
    const e = envDeCelda(env, f.celda);
    if ('error' in e) {
      // Nunca callado: sin su base se atiende en la central, donde es una desconocida.
      console.error(`whatsapp: la base de ${f.celda} no está conectada; se atiende en la central`);
      continue;
    }
    r.set(f.v, conBasesConReintento(e.env));
  }
  return r;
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

import type { Celda } from './celdas';
import type { Env } from './env';

/**
 * C-PAGO-ENCUENTRA-SU-ESTADO (1 ene 2027, antes de mudar Carabobo) — todos los países. Stripe avisa a una
 * sola dirección, sin sesión: el aviso entraba siempre a la central. Con su estado encendido, la recarga,
 * el pedido o el viaje pagado viven en la base del estado, y el pago cobrado se quedaba sin acreditar.
 * Aquí se busca qué estado tiene esa fila; si ninguno la tiene, atiende la central, como siempre.
 *
 * La firma la comprueba la ruta: aquí solo se LEE para elegir la base. Si un estado no contesta se lanza
 * el error: responder «recibido» desde la base equivocada perdería el dinero; con un error, Stripe repite.
 */
export const RUTA_AVISO_PAGO = '/datos/stripe/aviso';

/** Dónde puede estar lo que nombra un aviso (tabla, columna, llave de la tabla). */
const DONDE: readonly (readonly [string, string, string])[] = [
  ['recargas', 'id', 'id'],
  ['recargas', 'referencia', 'id'],
  ['recargas_empresa', 'id', 'id'],
  ['recargas_empresa', 'stripe_pi', 'id'],
  ['pedidos', 'id', 'id'],
  ['pedidos', 'stripe_pago', 'id'],
  ['pedidos', 'stripe_sesion', 'id'],
  ['operaciones', 'id', 'id'],
  ['cobros_viaje', 'stripe_pago', 'operacion_id'],
  ['propinas_extra', 'stripe_pago', 'pedido_id'],
  ['disputas', 'id', 'id'],
  ['disputas', 'stripe_pago', 'id'],
  ['tarjetas_regalo', 'id', 'id'],
  ['tarjetas_regalo', 'stripe_pago', 'id'],
  ['suscripciones_plus', 'stripe_suscripcion', 'usuario_id'],
  ['retiros', 'id', 'id'],
  ['retiros', 'stripe_transferencia', 'id'],
  ['cuentas_stripe', 'stripe_cuenta', 'usuario_id'],
];

const ES_ID = /^[\w:.-]{6,255}$/;

/** Los ids que nombra un aviso: el del objeto, su pago, su cuenta y los de su `metadata`. */
export function idsDelAviso(cuerpo: string): string[] {
  let evento: unknown;
  try {
    evento = JSON.parse(cuerpo);
  } catch {
    return [];
  }
  const e = evento as { account?: unknown; data?: { object?: Record<string, unknown> } } | null;
  const o = e?.data?.object ?? {};
  const meta = o.metadata && typeof o.metadata === 'object' ? Object.values(o.metadata) : [];
  const grupo = typeof o.transfer_group === 'string' ? o.transfer_group.split(/[:_]/) : [];
  return [
    ...new Set(
      [
        ...meta,
        ...grupo,
        o.id,
        o.payment_intent,
        o.subscription,
        o.charge,
        o.transfer_group,
        e?.account,
      ].filter((v): v is string => typeof v === 'string' && ES_ID.test(v)),
    ),
  ].slice(0, 40);
}

export async function celdaDelAvisoDePago(req: Request, env: Env): Promise<Celda | null> {
  if (req.method !== 'POST' || new URL(req.url).pathname !== RUTA_AVISO_PAGO) return null;
  if (!req.headers.get('stripe-signature')) return null;
  const ids = idsDelAviso(await req.clone().text());
  if (!ids.length) return null;
  const { baseDeCelda, listaEncendidas } = await import('./celdas');
  const lista = JSON.stringify(ids);
  for (const c of listaEncendidas(env)) {
    const db = baseDeCelda(env, c);
    if (!db) throw new Error(`celdas: la base de ${c} no está conectada`);
    const r = await db.batch(
      DONDE.map(([t, col, llave]) =>
        db
          .prepare(
            // Una copia de lo que vive en otra base (un reflejo) no cuenta.
            `SELECT 1 AS si FROM "${t}" WHERE "${col}" IN (SELECT value FROM json_each(?))
               AND NOT EXISTS (SELECT 1 FROM filas_reflejo r WHERE r.tabla = '${t}' AND r.llave = "${t}"."${llave}")
             LIMIT 1`,
          )
          .bind(lista),
      ),
    );
    if (r.some((x) => x.results.length)) return c;
  }
  return null;
}

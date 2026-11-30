/**
 * C-REVISION-AISLADA (30 nov 2026, expediente de Apple): el restaurante de revisión de las tiendas
 * («Divoox Review Kitchen», marca `revision_sin_senal = 1`) no se vende a clientes reales.
 * - Sin cuenta (explorar el menú) y con una cuenta de revisión: se ve, como hasta ahora (el revisor
 *   de la app de clientes explora sin cuenta y pide con la cuenta de revisión).
 * - Con una cuenta normal: no sale en el listado y su pedido se rechaza ANTES de cobrar.
 * Si la app se publica sola, ningún cliente real paga un pedido que ninguna cocina va a preparar.
 * Es un trato distinto por cuenta: se declara en las notas para Apple y Google.
 */
import type { Ctx } from './sesion';
import { esRevisor } from './rutas/operacion';

export const MENSAJE_SOLO_REVISION =
  'Este restaurante es solo para la revisión de las tiendas de apps y no recibe pedidos.';

/** ¿La persona de esta petición puede ver y pedir al restaurante de revisión? */
export async function veRestauranteDeRevision(c: Ctx): Promise<boolean> {
  const u = c.get('usuario');
  if (!u) return true;
  return esRevisor(c, u.correo);
}

export const esDeRevision = (f: { revision_sin_senal?: unknown }) =>
  Number(f.revision_sin_senal ?? 0) === 1;

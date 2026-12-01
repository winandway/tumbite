/**
 * C-REVISION-AISLADA (30 nov 2026, expediente de Apple): el restaurante de revisión de las tiendas
 * («Divoox Review Kitchen», marca `revision_sin_senal = 1`) no se vende a clientes reales.
 * - Sin cuenta (explorar el menú) y con una cuenta de revisión: se ve, como hasta ahora (el revisor
 *   de la app de clientes explora sin cuenta y pide con la cuenta de revisión).
 * - Con una cuenta normal: no sale en el listado y su pedido se rechaza ANTES de cobrar.
 * Si la app se publica sola, ningún cliente real paga un pedido que ninguna cocina va a preparar.
 * Es un trato distinto por cuenta: se declara en las notas para Apple y Google.
 */
import { type Ctx, base } from './sesion';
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

/**
 * C-REVISION-NO-COBRA (1 dic 2026): ¿este comercio es de la revisión de las tiendas? Lo es si lleva la
 * marca `revision_sin_senal` («Divoox Review Kitchen») o si su DUEÑO es una cuenta de revisión
 * («Divoox Review Market» y cualquier comercio que se arme para una tienda), aunque nadie le haya puesto
 * la marca: un cliente real no paga en ninguno de los dos. Una consulta, y solo si no lleva la marca.
 */
export async function esComercioDeRevision(
  c: Ctx,
  rest: { revision_sin_senal?: unknown; dueno_id?: unknown },
): Promise<boolean> {
  if (esDeRevision(rest)) return true;
  if (!rest.dueno_id) return false;
  const dueno = await base(c)
    .prepare('SELECT correo FROM usuarios WHERE id = ?')
    .bind(String(rest.dueno_id))
    .first<{ correo: string }>();
  if (!dueno) return false;
  const correo = dueno.correo.toLowerCase();
  const porVariable = (c.env.CORREOS_REVISOR ?? '')
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean)
    .includes(correo);
  if (porVariable) return true;
  return Boolean(
    await base(c).prepare('SELECT 1 FROM revisores WHERE lower(correo) = ?').bind(correo).first(),
  );
}

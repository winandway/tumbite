/**
 * C-REVISOR-SIN-TRATO-ESPECIAL (11 dic 2026, plan de Apple aprobado por Richard; reemplaza a
 * C-REVISION-AISLADA): el comercio de revisión de las tiendas («Divoox Review Kitchen», marca
 * `revision_sin_senal = 1`, o cualquier comercio cuyo dueño es una cuenta de revisión) no se vende a
 * NADIE. La regla es la misma para todas las cuentas: antes lo veían y le pedían solo las cuentas de
 * revisión y los visitantes sin sesión, y eso era un trato distinto por cuenta (guía 5.6 de Apple).
 * Ahora no sale en el listado ni en la búsqueda para nadie y su pedido se rechaza ANTES de cobrar para
 * todos. Es una exclusión interna de dinero: ningún cliente paga un pedido que ninguna cocina prepara.
 */
import { type Ctx, base } from './sesion';

export const MENSAJE_SOLO_REVISION = 'Este comercio no está recibiendo pedidos.';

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

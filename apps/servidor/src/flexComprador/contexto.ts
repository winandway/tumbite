import { telefonoInternacional } from '@tumbite/compartido';
import { ErrorDatos } from '../validar';

/**
 * C-FLEX-COMPRADOR: quién es quién en un paquete de Flex. El COMPRADOR es la cuenta de Divoox a la
 * que quedó vinculado el envío (`envios.destinatario_usuario_id`); su CONDUCTOR es el de la ruta
 * activa donde va el paquete. Solo ellos dos se escriben y se llaman, y solo mientras el paquete va
 * en camino (ruta aceptada, en carga o en la calle y la parada sin resolver), como Amazon y Mercado
 * Libre, que abren el contacto con el repartidor solo en la entrega del día [OBS].
 */
export const RUTAS_CON_CONTACTO = ['aceptada', 'en_carga', 'en_curso'] as const;
const PARADAS_ABIERTAS = ['pendiente', 'llegada'];

export type Contexto = {
  envioId: string;
  empresa: string;
  pais: string;
  compradorId: string | null;
  rutaId: string | null;
  paradaId: string | null;
  rutaEstado: string | null;
  conductorId: string | null;
  /** Se pueden escribir y llamar ahora. */
  abierto: boolean;
};

/** El envío con su ruta más reciente (la que no está en borrador ni cancelada). Solo lee. */
export async function contextoDeEnvio(db: D1Database, envioId: string): Promise<Contexto | null> {
  const f = await db
    .prepare(
      `SELECT e.id, e.destinatario_usuario_id AS comprador, m.nombre AS empresa, m.pais,
              rp.id AS parada, rp.estado AS parada_estado, r.id AS ruta, r.estado AS ruta_estado,
              r.conductor_id
         FROM envios e JOIN empresas m ON m.id = e.empresa_id
         LEFT JOIN ruta_paradas rp ON rp.id = (
           SELECT rp2.id FROM ruta_paradas rp2 JOIN rutas_flex r2 ON r2.id = rp2.ruta_id
            WHERE rp2.envio_id = e.id AND r2.estado NOT IN ('borrador', 'cancelada')
            ORDER BY rp2.creado_en DESC LIMIT 1)
         LEFT JOIN rutas_flex r ON r.id = rp.ruta_id
        WHERE e.id = ?`,
    )
    .bind(envioId)
    .first<{
      id: string;
      comprador: string | null;
      empresa: string;
      pais: string;
      parada: string | null;
      parada_estado: string | null;
      ruta: string | null;
      ruta_estado: string | null;
      conductor_id: string | null;
    }>();
  if (!f) return null;
  const abierto =
    Boolean(f.comprador && f.conductor_id && f.ruta) &&
    (RUTAS_CON_CONTACTO as readonly string[]).includes(String(f.ruta_estado)) &&
    PARADAS_ABIERTAS.includes(String(f.parada_estado));
  return {
    envioId: f.id,
    empresa: f.empresa,
    pais: f.pais,
    compradorId: f.comprador,
    rutaId: f.ruta,
    paradaId: f.parada,
    rutaEstado: f.ruta_estado,
    conductorId: f.conductor_id,
    abierto,
  };
}

const noExiste = () => new ErrorDatos('Ese paquete no existe.', undefined, 404);

/** El envío, solo para su comprador (a los demás, «no existe»). */
export async function delComprador(db: D1Database, envioId: string, yo: string) {
  const ctx = await contextoDeEnvio(db, envioId);
  if (!ctx || ctx.compradorId !== yo) throw noExiste();
  return ctx;
}

/** La parada de una ruta, solo para su conductor (a los demás, «no existe»). */
export async function delConductor(db: D1Database, paradaId: string, yo: string) {
  const p = await db
    .prepare(
      'SELECT rp.envio_id FROM ruta_paradas rp JOIN rutas_flex r ON r.id = rp.ruta_id WHERE rp.id = ? AND r.conductor_id = ?',
    )
    .bind(paradaId, yo)
    .first<{ envio_id: string }>();
  const ctx = p ? await contextoDeEnvio(db, p.envio_id) : null;
  // Si el paquete pasó a otra ruta, la parada vieja ya no es de este conductor.
  if (!ctx || ctx.paradaId !== paradaId || ctx.conductorId !== yo) throw noExiste();
  return ctx;
}

/** Quién soy en este paquete. */
export const rolEn = (ctx: Contexto, yo: string): 'comprador' | 'conductor' =>
  ctx.compradorId === yo ? 'comprador' : 'conductor';

/** El otro (a quien le llega el mensaje o la llamada). */
export const elOtro = (ctx: Contexto, yo: string) =>
  ctx.compradorId === yo ? ctx.conductorId : ctx.compradorId;

/**
 * C-FLEX-COMPRADOR · «aparece solo»: los envíos de los últimos 60 días que esperan dueño y son de
 * esta persona. Por correo, o por celular SOLO si esa persona ya lo confirmó con su código
 * (`telefono_verificado_en`) y es la única cuenta activa con ese número: un paquete nunca le aparece
 * a quien solo escribió un número que no es suyo. Escribe solo cuando vincula algo.
 */
export async function vincularPaquetesDe(db: D1Database, usuarioId: string): Promise<number> {
  const yo = await db
    .prepare(
      `SELECT telefono, correo, telefono_verificado_en AS verificado FROM usuarios
        WHERE id = ? AND rol = 'cliente' AND activo = 1`,
    )
    .bind(usuarioId)
    .first<{ telefono: string | null; correo: string; verificado: string | null }>();
  if (!yo) return 0;
  const digitos = yo.verificado ? (yo.telefono ?? '').replace(/\D/g, '') : '';
  const correo = yo.correo.trim().toLowerCase();
  const { results } = await db
    .prepare(
      `SELECT e.id, e.destinatario_telefono AS tel, lower(e.destinatario_correo) AS correo, m.pais
         FROM envios e JOIN empresas m ON m.id = e.empresa_id
        WHERE e.destinatario_usuario_id IS NULL AND e.creado_en > datetime('now', '-60 days')
          AND ((?1 != '' AND lower(e.destinatario_correo) = ?1)
               OR (length(?2) >= 7 AND e.destinatario_telefono LIKE '%' || substr(?2, -7)))
        LIMIT 50`,
    )
    .bind(correo, digitos)
    .all<{ id: string; tel: string; correo: string; pais: string }>();
  let vinculados = 0;
  for (const e of results) {
    let suyo = correo !== '' && e.correo === correo;
    if (!suyo && digitos) {
      const tel = telefonoInternacional(e.tel, e.pais);
      if (tel && telefonoInternacional(yo.telefono ?? '', e.pais) === tel) {
        // El número es de UNA sola cuenta activa (si lo comparten varias, no se adivina).
        const otras = await db
          .prepare(
            `SELECT COUNT(*) AS n FROM usuarios WHERE rol = 'cliente' AND activo = 1 AND id != ?
               AND telefono IS NOT NULL AND telefono LIKE ?`,
          )
          .bind(usuarioId, `%${tel.slice(-7)}`)
          .first<{ n: number }>();
        suyo = Number(otras?.n ?? 0) === 0;
      }
    }
    if (!suyo) continue;
    const r = await db
      .prepare(
        "UPDATE envios SET destinatario_usuario_id = ?, actualizado_en = datetime('now') WHERE id = ? AND destinatario_usuario_id IS NULL",
      )
      .bind(usuarioId, e.id)
      .run();
    vinculados += r.meta.changes ?? 0;
  }
  return vinculados;
}

import { telefonoE164 } from './sms';

/**
 * C-ZONA-SIN-PANICO-SIN-CONDUCTORES (6 dic 2026, apertura de Valencia, Richard por Gerencia) — todos los
 * países, encendido por zona.
 *
 * Una zona marcada con `config.zona_exige_panico:<zona>` = '1' NO recibe conductores mientras no tenga su
 * contacto de pánico con un celular válido (`zonas.responsable_telefono`, el mismo que recibe el SMS de
 * pánico, C-PANICO-ZONA). Mientras tanto, quien se registra o dice que vive allí queda EN ESPERA de su
 * ciudad (C-REGISTRO-TODO-EL-PAIS): la cuenta se crea siempre, sin zona prestada, sin ID y sin viajes.
 * Los clientes y los negocios sí reciben la zona: la regla es solo para conductores.
 *
 * Al poner el celular, la zona recibe conductores sola: no hay otra llave que olvidar ni que saltar. Las
 * zonas sin la marca siguen como siempre (Miami, Novi y las de Bolívar no cambian).
 *
 * Sirve para abrir una zona por guion antes de tener a su Gerente: todo queda listo y probado, y los
 * conductores entran el día que su Gerente y su contacto de pánico existen.
 */
export const PREFIJO_EXIGE_PANICO = 'zona_exige_panico:';

/** Clave de config con la que una zona exige contacto de pánico para recibir conductores. */
export const claveExigePanico = (zonaId: string) => `${PREFIJO_EXIGE_PANICO}${zonaId}`;

/** ¿Esta zona recibe conductores ahora? Una lectura. Sin la marca, siempre sí. */
export async function zonaRecibeConductores(db: D1Database, zonaId: string): Promise<boolean> {
  const f = await db
    .prepare(
      `SELECT z.responsable_telefono AS telefono,
              (SELECT c.valor FROM config c WHERE c.clave = ?1) AS exige
         FROM zonas z WHERE z.id = ?2`,
    )
    .bind(claveExigePanico(zonaId), zonaId)
    .first<{ telefono: string | null; exige: string | null }>();
  if (!f) return true;
  if (String(f.exige ?? '').trim() !== '1') return true;
  return telefonoE164(f.telefono) !== null;
}

export const MENSAJE_ZONA_SIN_CONDUCTORES =
  'Esta ciudad todavía no recibe conductores. Te avisamos apenas abra.';

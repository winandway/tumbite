import { z } from 'zod';
import type { Ctx } from './sesion';

/**
 * C-EMERGENCIA-SIN-FRENO (27 dic 2026) — todos los países. «Fue sin querer» nunca apaga un «Necesito
 * ayuda»: con mala señal, la app reintenta y las respuestas pueden llegar en otro orden. El caso sigue
 * abierto y en rojo, y lo que dijo la persona queda anotado para que el equipo decida.
 */

const esquema = z.object({
  respuesta: z.enum(['bien', 'ayuda', 'sin_respuesta']),
  /**
   * Cuándo tocó, con el reloj de SU teléfono (milisegundos). Solo ordena las respuestas de un mismo caso.
   * Las apps de antes no lo mandan; si viene mal o es absurda (`horaCreible`), no se usa.
   */
  tocadoEn: z.number().int().positive().optional().catch(undefined),
});

const DIA_MS = 86_400_000;
const ADELANTO_MS = 5 * 60_000;
/** Un teléfono con el reloj mal puesto (futuro, o más de un día atrás) no ordena nada: gana la ayuda. */
export const horaCreible = (tocadoEn: number | undefined, ahora = Date.now()) =>
  tocadoEn !== undefined && tocadoEn >= ahora - DIA_MS && tocadoEn <= ahora + ADELANTO_MS
    ? tocadoEn
    : undefined;

/** Nunca rechaza: lo que no se entiende cuenta como «sin respuesta», que sube el caso a rojo. */
export async function leerRespuestaPanico(c: Pick<Ctx, 'req'>): Promise<z.infer<typeof esquema>> {
  const cuerpo: unknown = await c.req.json().catch(() => null);
  const r = esquema.safeParse(cuerpo);
  return r.success ? r.data : { respuesta: 'sin_respuesta' };
}

const claveAyuda = (id: string) => `panico:${id}:tocado_ayuda`;
export const claveBienDespues = (id: string) => `panico:${id}:bien_despues`;

/** El caso (tabla `emergencias_viaje`, sin alias) ya pidió ayuda y después dijo «Fue sin querer». */
export const SQL_BIEN_DESPUES = `EXISTS (SELECT 1 FROM flex_avisos b WHERE b.clave = 'panico:' || emergencias_viaje.id || ':bien_despues')`;

/** «Necesito ayuda»: guarda cuándo la tocó (la más reciente) y olvida un «sin querer» anterior. */
export async function anotarAyudaTocada(db: D1Database, id: string, hora?: number) {
  const tocadoEn = horaCreible(hora);
  await db
    .batch([
      db.prepare('DELETE FROM flex_avisos WHERE clave = ?').bind(claveBienDespues(id)),
      ...(tocadoEn
        ? [
            db
              .prepare(
                `INSERT INTO flex_avisos (clave, usuario_id, tipo, ruta_id)
                 SELECT ?1, actor_id, 'panico_tocado', ?3 FROM emergencias_viaje WHERE id = ?2
                 ON CONFLICT(clave) DO UPDATE SET ruta_id = excluded.ruta_id
                  WHERE CAST(excluded.ruta_id AS INTEGER) > CAST(flex_avisos.ruta_id AS INTEGER)`,
              )
              .bind(claveAyuda(id), id, String(tocadoEn)),
          ]
        : []),
    ])
    .catch((e: unknown) => console.error('pánico: cuándo tocó «Necesito ayuda»', e));
}

/**
 * «Fue sin querer». Sin una ayuda pedida deja el caso en verde, como siempre. Con ella (la condición va en
 * la misma escritura, así dos respuestas a la vez no se pisan) el caso no cambia: si se sabe que se tocó
 * antes que la ayuda, se ignora; si fue después o no se sabe, queda anotado.
 */
export async function anotarBien(db: D1Database, id: string, hora?: number): Promise<void> {
  const r = await db
    .prepare(
      `UPDATE emergencias_viaje SET respuesta = 'bien', respondida_en = datetime('now')
        WHERE id = ? AND respuesta IS NOT 'ayuda'`,
    )
    .bind(id)
    .run();
  if (r.meta.changes) return;
  await db
    .prepare(
      `INSERT INTO flex_avisos (clave, usuario_id, tipo)
       SELECT ?1, actor_id, 'panico_bien_despues' FROM emergencias_viaje
        WHERE id = ?2 AND NOT EXISTS (
          SELECT 1 FROM flex_avisos a WHERE a.clave = ?3 AND CAST(a.ruta_id AS INTEGER) > ?4)
       ON CONFLICT(clave) DO NOTHING`,
    )
    .bind(claveBienDespues(id), id, claveAyuda(id), horaCreible(hora) ?? Number.MAX_SAFE_INTEGER)
    .run()
    .catch((e: unknown) => console.error('pánico: anotar «sin querer» después de la ayuda', e));
}

/** ¿Dijo «Fue sin querer» después de pedir ayuda? Con eso el equipo sí puede cerrar por ese motivo. */
export async function dijoBienDespues(db: D1Database, id: string): Promise<boolean> {
  const f = await db
    .prepare('SELECT 1 AS si FROM flex_avisos WHERE clave = ?')
    .bind(claveBienDespues(id))
    .first();
  return Boolean(f);
}

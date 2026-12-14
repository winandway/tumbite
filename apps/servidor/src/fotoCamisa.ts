import type { Env } from './env';
import { notificar } from './notificaciones';
import { graciaDe } from './plazoPapeles';
import { type Imagen, type SinCamisa, comprobarFoto, permisoIaVigente } from './verificacionIa';

/**
 * C-FOTO-CON-CAMISA (13 dic 2026, Richard: «no hay una advertencia… que diga que esa imagen es la que
 * va a ver el cliente… que descubra que la persona no tiene camisa y le haga repetir la foto») — todos
 * los países.
 *
 * - La foto de la cara del asistente y la del cambio de foto de perfil pasan por la MISMA lectura que
 *   ya revisa la cara (`comprobarFoto`), que ahora también dice si la persona salió sin camisa.
 * - Sin camisa con seguridad: no se acepta y se le pide repetirla, amable. Con duda: la mira una persona
 *   con la marca «posible sin camisa».
 * - Las fotos ya aprobadas se leen una vez (de a LOTE_CAMISA por hora, con el tope de gasto del día). A
 *   quien salió sin camisa se le pide cambiarla con el mismo mensaje amable, SIN quitarle el trabajo:
 *   queda «pendiente de cambio» hasta que su foto de perfil cambie.
 */
export const LOTE_CAMISA = 25;

/** El mensaje amable para quien ya trabaja con una foto sin camisa. */
export const avisoCambiarFotoSinCamisa = (i: 'es' | 'en') =>
  i === 'en'
    ? {
        titulo: 'Let’s update your profile photo',
        cuerpo:
          'Looks like you’re not wearing a shirt in your profile photo. Your riders see this photo on every trip: open your profile, tap “Change my photo” and take one wearing a shirt 🙂 You can keep working in the meantime.',
      }
    : {
        titulo: 'Actualicemos tu foto de perfil',
        cuerpo:
          'Parece que en tu foto de perfil no tienes camisa puesta. Esta foto la ven tus pasajeros en cada viaje: abre tu perfil, toca «Cambiar mi foto» y tómate una con franela 🙂 Mientras tanto puedes seguir trabajando.',
      };

/** Lee una foto de cara y deja su resultado escrito (una fila). `null` si no hubo lectura. */
export async function leerCamisa(
  env: Env,
  db: D1Database,
  d: { usuarioId: string; clave: string; imagen: Imagen; ingles: boolean },
): Promise<{ sinCamisa: SinCamisa; aviso: string } | null> {
  const g = await graciaDe(db, d.usuarioId);
  const ia = await comprobarFoto(env, db, {
    paso: 'cara',
    pais: g.pais,
    ingles: d.ingles,
    imagen: d.imagen,
    intentos: 0,
  });
  if (!ia.lectura) return null;
  const sinCamisa = ia.sinCamisa ?? 'no';
  await anotarCamisa(db, d.usuarioId, d.clave, sinCamisa, ia.lectura.confianzaTorso);
  return { sinCamisa, aviso: ia.aviso };
}

export async function anotarCamisa(
  db: D1Database,
  usuarioId: string,
  clave: string,
  resultado: SinCamisa | 'sin_ia',
  confianza: number | null,
) {
  await db
    .prepare(
      `INSERT INTO fotos_camisa (clave, usuario_id, resultado, confianza) VALUES (?, ?, ?, ?)
       ON CONFLICT(clave) DO UPDATE SET resultado = excluded.resultado, confianza = excluded.confianza,
         leida_en = datetime('now')`,
    )
    .bind(clave, usuarioId, resultado, confianza === null ? null : Math.round(confianza))
    .run();
}

/** Lo que se sabe de la foto de perfil vigente de un conductor (una lectura por índice). */
export async function camisaDelPerfil(
  db: D1Database,
  usuarioId: string,
): Promise<{ sinCamisa: 'si' | 'duda'; pedidaEn: string | null } | null> {
  const f = await db
    .prepare(
      `SELECT f.resultado, f.pedida_en AS pedidaEn FROM kyc k
         JOIN fotos_camisa f ON f.clave = k.selfie
        WHERE k.usuario_id = ? AND f.resultado IN ('si', 'duda')`,
    )
    .bind(usuarioId)
    .first<{ resultado: 'si' | 'duda'; pedidaEn: string | null }>();
  return f ? { sinCamisa: f.resultado, pedidaEn: f.pedidaEn } : null;
}

/**
 * La vuelta de cada hora: las fotos de perfil ya aprobadas que todavía no se leyeron para la camisa.
 * Escribe una fila por foto leída y, a quien salió sin camisa, le pide cambiarla (un aviso, una vez).
 * Sin permiso de lectura queda `sin_ia` (no se vuelve a mirar). Se apaga sola: con todo leído, una
 * lectura y cero escrituras.
 */
export async function revisarCamisaAprobadas(
  env: Env,
  db: D1Database,
): Promise<{ leidas: number; sinCamisa: number; pedidas: number }> {
  const { results } = await db
    .prepare(
      `SELECT k.usuario_id AS id, k.selfie AS clave, u.idioma FROM kyc k
         JOIN usuarios u ON u.id = k.usuario_id
        WHERE k.estado = 'aprobado' AND k.selfie IS NOT NULL AND u.rol = 'repartidor'
          AND NOT EXISTS (SELECT 1 FROM fotos_camisa f WHERE f.clave = k.selfie)
        ORDER BY k.revisado_en DESC LIMIT ${LOTE_CAMISA}`,
    )
    .all<{ id: string; clave: string; idioma: string | null }>();
  const r = { leidas: 0, sinCamisa: 0, pedidas: 0 };
  for (const f of results) {
    if (!(await permisoIaVigente(db, f.id))) {
      await anotarCamisa(db, f.id, f.clave, 'sin_ia', null);
      continue;
    }
    const obj = await env.BUCKET?.get(f.clave);
    if (!obj) {
      await anotarCamisa(db, f.id, f.clave, 'sin_ia', null);
      continue;
    }
    const imagen = {
      bytes: new Uint8Array(await obj.arrayBuffer()),
      mime: obj.httpMetadata?.contentType ?? 'image/jpeg',
    };
    const leida = await leerCamisa(env, db, {
      usuarioId: f.id,
      clave: f.clave,
      imagen,
      ingles: f.idioma === 'en',
    });
    // Sin lectura (tope del día, proveedor): se corta la vuelta y se intenta la hora que viene.
    if (!leida) break;
    r.leidas++;
    if (leida.sinCamisa !== 'si') continue;
    r.sinCamisa++;
    if (await pedirCambioDeFoto(env, db, f.id, f.clave)) r.pedidas++;
  }
  return r;
}

/** Le pide, amable y una sola vez, cambiar la foto sin camisa. Nunca le quita el trabajo. */
export async function pedirCambioDeFoto(
  env: Env,
  db: D1Database,
  usuarioId: string,
  clave: string,
): Promise<boolean> {
  const marca = await db
    .prepare(
      "UPDATE fotos_camisa SET pedida_en = datetime('now') WHERE clave = ? AND pedida_en IS NULL",
    )
    .bind(clave)
    .run();
  if (!Number(marca.meta?.changes ?? 0)) return false;
  await notificar(env, db, { id: usuarioId, app: 'repartidor' }, (i) => ({
    ...avisoCambiarFotoSinCamisa(i),
    datos: { tipo: 'cambiar_foto' },
  })).catch((e: unknown) => console.error('foto con camisa: aviso', String(e)));
  return true;
}

import { anotarAperturaArchivo } from './aperturaArchivo';
import type { Env } from './env';
import { bajarMediaWhatsapp } from './whatsappMedia';

const FORMATOS = new Map([
  ['image', ['image/jpeg', 'image/png', 'image/webp']],
  ['audio', ['audio/ogg', 'audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/webm']],
  ['video', ['video/mp4', 'video/webm', 'video/3gpp']],
  ['document', ['application/pdf']],
]);

/**
 * La foto, el audio, el video o el PDF que una persona mandó por WhatsApp a soporte, bajado de Meta solo cuando
 * alguien del equipo lo abre. Lo usan el panel del Gerente y el superadmin; quien llama ya comprobó que esa
 * conversación es de su alcance.
 * C-QUIEN-ABRIO-ARCHIVO: si el archivo se entrega, queda anotado quién lo abrió, cuándo y de qué mensaje es (nunca
 * el archivo). Si no se puede anotar, no se entrega.
 */
export async function abrirMedioSoporte(
  env: Env,
  db: D1Database,
  personaId: string,
  mensajeId: string,
  /** La cuenta del equipo, o `gerente:<id>` / `operaciones:<id>`, y el permiso con que entró. */
  quien: { id: string; permiso: string },
): Promise<Response> {
  const privado = { 'Cache-Control': 'private, no-store' };
  const error = (texto: string, status: number) =>
    Response.json({ error: texto }, { status, headers: privado });
  const f = await db
    .prepare(
      `SELECT w.media_id,w.tipo FROM soporte_medios_wa w JOIN camila_mensajes m ON m.id=w.mensaje_id
    WHERE m.persona_id=? AND m.id=? AND m.autor='persona' AND m.canal='whatsapp'`,
    )
    .bind(personaId, mensajeId)
    .first<{ media_id: string; tipo: string }>();
  if (!f) return error('Archivo no encontrado.', 404);
  let archivo;
  try {
    archivo = await bajarMediaWhatsapp(env, f.media_id, 'soporte');
  } catch (e) {
    // C-DESCARGA-SIN-REDIRECCION: con el tipo de fallo (nunca su detalle): seis días de un fallo nuestro
    // (TypeError) parecieron una caída de WhatsApp.
    console.error(
      'soporte: descarga temporalmente interrumpida en WhatsApp',
      e instanceof Error ? e.name : 'desconocido',
    );
    return error('Intenta de nuevo en unos minutos.', 503);
  }
  if (!archivo) return error('Archivo no disponible.', 410);
  const mime = archivo.mime.toLowerCase().split(';')[0]?.trim() ?? '';
  if (!FORMATOS.get(f.tipo)?.includes(mime)) return error('Formato no compatible.', 415);
  await anotarAperturaArchivo(db, quien, `mensaje:${mensajeId}`);
  return new Response(new Uint8Array(archivo.bytes), {
    headers: {
      ...privado,
      'Content-Type': mime,
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition':
        mime === 'application/pdf' ? 'attachment; filename="documento.pdf"' : 'inline',
    },
  });
}

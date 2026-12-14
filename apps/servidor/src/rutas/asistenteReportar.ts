import { Hono } from 'hono';
import { z } from 'zod';
import { correosEquipo } from '../avisosEquipo';
import { nuevoId } from '../cripto';
import { enviarCorreo } from '../correo';
import type { Env } from '../env';
import { limiteIntentos } from '../seguridad';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';

/**
 * C-ASISTENTE-BUSQUEDA · «Reportar esta respuesta» (14 dic 2026). Cada mensaje que Camila le escribe
 * al pasajero mientras busca conductor se puede reportar (regla de las tiendas para textos que redacta
 * un modelo). Se guarda el mensaje tal como se vio y si lo redactó la plantilla o el modelo; el equipo
 * recibe un correo por tanda, como los demás reportes.
 */
export const asistenteReportar = new Hono<{ Bindings: Env; Variables: Variables }>();

export const MOTIVOS_REPORTE_ASISTENTE = ['incorrecto', 'ofensivo', 'otro'] as const;

asistenteReportar.post('/viajes/asistente/reportar', limiteIntentos(10, 60_000), async (c) => {
  const u = exigir(c, 'cliente');
  const d = await leerCuerpo(
    c,
    z.object({
      id: z.string().regex(/^[\w-]{1,64}:\d{1,6}$/),
      motivo: z.enum(MOTIVOS_REPORTE_ASISTENTE),
      nota: z.string().trim().max(500).default(''),
    }),
  );
  const [operacionId, v] = d.id.split(':');
  const db = base(c);
  const f = await db
    .prepare(
      `SELECT a.mensaje, a.fuente FROM asistente_busqueda a JOIN operaciones o ON o.id = a.operacion_id
        WHERE a.operacion_id = ? AND o.cliente_id = ?`,
    )
    .bind(operacionId, u.id)
    .first<{ mensaje: string; fuente: string }>();
  if (!f) throw new ErrorDatos('No encontramos ese mensaje.', undefined, 404);
  const r = await db
    .prepare(
      `INSERT OR IGNORE INTO asistente_busqueda_reportes (id, operacion_id, version, cliente_id, mensaje, fuente, motivo, nota)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      nuevoId(),
      operacionId,
      Number(v),
      u.id,
      f.mensaje.slice(0, 1000),
      f.fuente,
      d.motivo,
      d.nota,
    )
    .run();
  if (r.meta.changes) {
    const tanda = await db
      .prepare(
        "SELECT COUNT(*) AS n FROM asistente_busqueda_reportes WHERE creado_en > datetime('now', '-15 minutes')",
      )
      .first<{ n: number }>();
    if (Number(tanda?.n ?? 0) <= 1)
      await Promise.allSettled(
        (await correosEquipo(c.env, 'pedidos')).map((para) =>
          enviarCorreo(c.env, {
            de: 'avisos',
            para,
            asunto: `Reporte nuevo: ${d.motivo} (mensaje de búsqueda de un viaje)`,
            texto: `Un pasajero reportó (${d.motivo}) un mensaje que recibió mientras su viaje buscaba conductor: «${f.mensaje.slice(0, 300)}». Redactado por: ${f.fuente === 'ia' ? 'el modelo' : 'la plantilla fija'}.`,
            idioma: 'es',
          }),
        ),
      );
  }
  return c.json({ ok: true }, 201);
});

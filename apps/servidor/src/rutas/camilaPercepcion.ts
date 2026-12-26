import { alcanceEsTotal } from '@tumbite/compartido';
import { Hono } from 'hono';
import { z } from 'zod';
import { accesoDe } from '../accesoInterno';
import {
  corregirTranscripcion,
  resumenEscucha,
  ultimosAudios,
} from '../camila/percepcion/contadores';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';

/**
 * C-CAMILA-ESCUCHA (26 dic 2026) — todos los países. Lo que el panel de Gerencia lee de la percepción de
 * Camila: los contadores de audios (recibidos, descargados, transcritos, errores por causa), la
 * evidencia de cada número y la corrección de una transcripción. Solo el equipo interno.
 */
export const camilaPercepcion = new Hono<{ Bindings: Env; Variables: Variables }>();

/** Los audios y lo que dijo cada persona son de toda la empresa: los ve alguien con alcance total. */
function exigirTotal(c: Parameters<typeof accesoDe>[0]) {
  const yo = exigir(c, 'admin');
  const a = accesoDe(c);
  if (a && !alcanceEsTotal(a.alcance))
    throw new ErrorDatos(
      'Esto es de toda la empresa: lo cambia alguien con alcance total.',
      'permiso',
      403,
    );
  return yo;
}

camilaPercepcion.get('/admin/camila/percepcion', async (c) => {
  exigirTotal(c);
  const dias = Number(c.req.query('dias') ?? 30);
  return c.json(await resumenEscucha(c.env, base(c), Number.isFinite(dias) ? dias : 30));
});

camilaPercepcion.get('/admin/camila/percepcion/audios', async (c) => {
  exigirTotal(c);
  const estado = c.req.query('estado') ?? '';
  return c.json({
    audios: await ultimosAudios(base(c), /^[a-z_]{3,20}$/.test(estado) ? estado : null),
  });
});

camilaPercepcion.post('/admin/camila/percepcion/audios/:id/correccion', async (c) => {
  const yo = exigirTotal(c);
  const { texto } = await leerCuerpo(
    c,
    z.object({
      texto: z.string().trim().min(2, { error: 'Escribe lo que dijo la persona.' }).max(2000),
    }),
  );
  if (!(await corregirTranscripcion(base(c), c.req.param('id'), texto, yo.id)))
    throw new ErrorDatos('No encontramos ese audio.', undefined, 404);
  return c.json({ ok: true });
});

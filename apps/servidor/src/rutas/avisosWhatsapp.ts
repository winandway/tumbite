import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { alcanceEsTotal } from '@tumbite/compartido';
import type { Env } from '../env';
import { accesoDe } from '../accesoInterno';
import {
  AJUSTES_AVISOS_DE_FABRICA,
  esquemaAjustesAvisos,
  fotoDeAviso,
  guardarAjustesAvisos,
  leerAjustesAvisos,
  tableroAvisos,
} from '../avisosWhatsapp';
import { type Variables, base, exigir } from '../sesion';
import { limiteIntentos } from '../seguridad';
import { ErrorDatos, leerCuerpo } from '../validar';
import { PLANTILLAS_AVISOS } from '../whatsappPlantillasAvisos';

/**
 * C-WHATSAPP-PEDIDOS (30 nov 2026): la foto de un aviso (la baja Meta al mandarlo) y, para el equipo,
 * el interruptor por servicio y por ciudad, los topes y el tablero (enviados, entregados, leídos y
 * fallidos, con el estado en Meta de cada plantilla).
 */
export const avisosWhatsappRutas = new Hono<{ Bindings: Env; Variables: Variables }>();
type Ctx = Context<{ Bindings: Env; Variables: Variables }>;

/** La foto de arriba del aviso: un enlace imposible de adivinar que vive unos días. */
avisosWhatsappRutas.get('/publico/whatsapp/foto/:id', limiteIntentos(120, 60_000), async (c) => {
  const obj = await fotoDeAviso(c.env, base(c), c.req.param('id'));
  if (!obj) return c.json({ error: 'Esa foto ya no está disponible.' }, 404);
  return new Response(obj.body, {
    headers: {
      'content-type': obj.httpMetadata?.contentType ?? 'image/jpeg',
      'cache-control': 'private, max-age=600',
    },
  });
});

function exigirAlcanceTotal(c: Ctx) {
  const a = accesoDe(c);
  if (a && !alcanceEsTotal(a.alcance))
    throw new ErrorDatos(
      'Esto es de toda la empresa: lo hace alguien con alcance total.',
      'permiso',
      403,
    );
}

avisosWhatsappRutas.get('/admin/camila/whatsapp-avisos', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const { leerPlantillasEstado } = await import('../whatsappFalta');
  const estados = await leerPlantillasEstado(db);
  const { results: zonas } = await db
    .prepare('SELECT id, nombre, pais FROM zonas WHERE activa = 1 ORDER BY pais, nombre LIMIT 300')
    .all<{ id: string; nombre: string; pais: string }>();
  return c.json({
    ajustes: await leerAjustesAvisos(db),
    fabrica: AJUSTES_AVISOS_DE_FABRICA,
    tablero: await tableroAvisos(db),
    plantillas: PLANTILLAS_AVISOS.map((p) => ({
      nombre: p.nombre,
      idioma: p.idioma,
      servicio: p.servicio,
      imagen: Boolean(p.imagen),
      cuerpo: p.cuerpo,
      estado: new Map(Object.entries(estados)).get(`${p.nombre}:${p.idioma}`) ?? null,
    })),
    zonas,
  });
});

avisosWhatsappRutas.put('/admin/camila/whatsapp-avisos', async (c) => {
  const yo = exigir(c, 'admin');
  exigirAlcanceTotal(c);
  const db = base(c);
  const d = await leerCuerpo(c, esquemaAjustesAvisos);
  const antes = await leerAjustesAvisos(db);
  await guardarAjustesAvisos(db, d);
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(
      yo.id,
      'whatsapp_avisos_ajustes',
      'config:whatsapp_avisos',
      JSON.stringify(antes),
      JSON.stringify(d),
    )
    .run();
  return c.json({ ajustes: d });
});

// ───────── 0.5b-2: el llamado a conectarse (ajustes y resultados para el equipo; el conductor elige)

avisosWhatsappRutas.get('/admin/camila/llamado-conectarse', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const l = await import('../llamadoConectarse');
  return c.json({
    ajustes: await l.leerAjustesLlamado(db),
    fabrica: l.AJUSTES_LLAMADO_DE_FABRICA,
    resumen: await l.resumenLlamados(db),
  });
});

avisosWhatsappRutas.put('/admin/camila/llamado-conectarse', async (c) => {
  const yo = exigir(c, 'admin');
  exigirAlcanceTotal(c);
  const db = base(c);
  const l = await import('../llamadoConectarse');
  const d = await leerCuerpo(c, l.esquemaAjustesLlamado);
  const antes = await l.leerAjustesLlamado(db);
  await l.guardarAjustesLlamado(db, d);
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(
      yo.id,
      'llamado_conectarse_ajustes',
      'config:llamado_conectarse',
      JSON.stringify(antes),
      JSON.stringify(d),
    )
    .run();
  return c.json({ ajustes: d });
});

avisosWhatsappRutas.get('/repartidor/llamados', async (c) => {
  const u = exigir(c, 'repartidor');
  const { recibeLlamados } = await import('../llamadoConectarse');
  return c.json({ recibir: await recibeLlamados(base(c), u.id) });
});

avisosWhatsappRutas.put('/repartidor/llamados', async (c) => {
  const u = exigir(c, 'repartidor');
  const d = await leerCuerpo(c, z.object({ recibir: z.boolean() }));
  const { guardarRecibeLlamados } = await import('../llamadoConectarse');
  await guardarRecibeLlamados(base(c), u.id, d.recibir);
  return c.json({ recibir: d.recibir });
});

import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { alcanceEsTotal } from '@tumbite/compartido';
import type { Env } from '../env';
import { accesoDe, tienePermiso } from '../accesoInterno';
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
import {
  TOPE_RECIBO_WHATSAPP_SUGERIDO,
  esquemaAjustesReciboWhatsapp,
  guardarAjustesReciboWhatsapp,
  leerAjustesReciboWhatsapp,
  paisAdmiteReciboWhatsapp,
  recibosWhatsappHoy,
} from '../recibo/reciboWhatsapp';
import { AVISO, PLANTILLAS_AVISOS } from '../whatsappPlantillasAvisos';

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

// ───────── C-RECIBO-VIAJE, paso 2: el recibo de viaje por WhatsApp, con interruptor y tope por país

avisosWhatsappRutas.get('/admin/camila/whatsapp-recibo', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const { leerPlantillasEstado } = await import('../whatsappFalta');
  const [ajustes, estados, zonas] = await Promise.all([
    leerAjustesReciboWhatsapp(db),
    leerPlantillasEstado(db),
    db
      .prepare('SELECT DISTINCT pais FROM zonas WHERE activa = 1 ORDER BY pais')
      .all<{ pais: string }>(),
  ]);
  const guardados = new Map(Object.entries(ajustes.paises));
  const paises = [...new Set([...zonas.results.map((z) => z.pais), ...guardados.keys()])].sort();
  const acceso = accesoDe(c);
  return c.json({
    // Lo mismo que exige el PUT: la pantalla no enseña controles que después fallan.
    puedeCambiar:
      tienePermiso(c, 'tickets.configurar') && (!acceso || alcanceEsTotal(acceso.alcance)),
    paises: await Promise.all(
      paises.map(async (pais) => ({
        pais,
        admite: paisAdmiteReciboWhatsapp(pais),
        encendido: guardados.get(pais)?.encendido ?? false,
        topeDiario: guardados.get(pais)?.topeDiario ?? TOPE_RECIBO_WHATSAPP_SUGERIDO,
        hoy: await recibosWhatsappHoy(c.env, db, pais),
      })),
    ),
    plantillas: PLANTILLAS_AVISOS.filter((p) => p.nombre === AVISO.reciboViaje).map((p) => ({
      nombre: p.nombre,
      idioma: p.idioma,
      cuerpo: p.cuerpo,
      estado: new Map(Object.entries(estados)).get(`${p.nombre}:${p.idioma}`) ?? null,
    })),
  });
});

avisosWhatsappRutas.put('/admin/camila/whatsapp-recibo', async (c) => {
  const yo = exigir(c, 'admin');
  exigirAlcanceTotal(c);
  const db = base(c);
  const d = await leerCuerpo(c, esquemaAjustesReciboWhatsapp);
  if (Object.entries(d.paises).some(([p, a]) => a.encendido && !paisAdmiteReciboWhatsapp(p)))
    throw new ErrorDatos(
      'En ese país el recibo ya sale siempre por correo: por WhatsApp se queda apagado.',
      undefined,
      409,
    );
  const antes = await leerAjustesReciboWhatsapp(db);
  await guardarAjustesReciboWhatsapp(db, d);
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(
      yo.id,
      'recibo_whatsapp_ajustes',
      'config:recibo_whatsapp',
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

// ───────── 0.5b-3: bonos por meta (el equipo los arma; el conductor ve su avance)

avisosWhatsappRutas.get('/admin/saldo-regalos/metas', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const { listarMetas, TOPES_METAS } = await import('../metasBono');
  const { results: zonas } = await db
    .prepare(
      'SELECT id, nombre, pais, moneda FROM zonas WHERE activa = 1 ORDER BY pais, nombre LIMIT 300',
    )
    .all<{ id: string; nombre: string; pais: string; moneda: string }>();
  return c.json({ metas: await listarMetas(db), topes: TOPES_METAS, zonas });
});

avisosWhatsappRutas.post('/admin/saldo-regalos/metas', async (c) => {
  const yo = exigir(c, 'admin');
  exigirAlcanceTotal(c);
  const db = base(c);
  const { crearMeta, esquemaMeta } = await import('../metasBono');
  const d = await leerCuerpo(c, esquemaMeta);
  const id = await crearMeta(db, d, yo.id);
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(yo.id, 'meta_bono_crear', `meta_bono:${id}`, '{}', JSON.stringify(d))
    .run();
  return c.json({ id }, 201);
});

avisosWhatsappRutas.post('/admin/saldo-regalos/metas/:id/activa', async (c) => {
  const yo = exigir(c, 'admin');
  exigirAlcanceTotal(c);
  const db = base(c);
  const d = await leerCuerpo(c, z.object({ activa: z.boolean() }));
  const { activarMeta } = await import('../metasBono');
  await activarMeta(db, c.req.param('id'), d.activa);
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(yo.id, 'meta_bono_activa', `meta_bono:${c.req.param('id')}`, '{}', JSON.stringify(d))
    .run();
  return c.json({ ok: true });
});

avisosWhatsappRutas.get('/repartidor/metas', async (c) => {
  const u = exigir(c, 'repartidor');
  const { misMetas } = await import('../metasBono');
  return c.json({ metas: await misMetas(base(c), u.id) });
});

import { Hono } from 'hono';
import { z } from 'zod';
import {
  PERMISOS_GERENTE_CONSTRUIDOS,
  PERMISO_COMERCIOS,
  PERMISO_REGISTROS,
  PERMISO_REGISTROS_CONTACTO,
  PERMISO_SOPORTE,
} from '@tumbite/compartido';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { leerCuerpo } from '../validar';
import { limiteIntentos } from '../seguridad';
import { exigirAgente } from './agentes';
import {
  exigirPermisoGerente,
  listarGerencia,
  ponerPermisoGerente,
  ponerPermisoMasivo,
  tienePermisoGerente,
} from '../permisosGerente';
import { leerRegistrosCiudad } from '../registrosCiudad';
import { leerComerciosCiudad } from '../comerciosCiudad';
import { bajarMediaWhatsapp } from '../whatsappMedia';
import {
  personaDeSusCiudades,
  bandejaGerente,
  hiloGerente,
  resolverGerente,
  responderGerente,
} from '../soporteGerente';
import { delegacionDe, delegarPermiso, ponerBloqueoDelegar } from '../delegacionGerente';

/**
 * C-PALANCAS-GERENTE (12 dic 2026, Richard por Gerencia) — todos los países.
 *
 * - Panel del gerente: `GET /agent/signups`, los registros de SUS ciudades. Lleva la puerta única
 *   `exigirPermisoGerente`; la ciudad sale del gerente en la base, nunca de la petición.
 * - Superadministrador: ver a todos los gerentes con sus palancas, mover una, o moverla para toda una
 *   ciudad o un papel. Solo él (`dinero.configurar`, toda la empresa), con bitácora.
 */
export const permisosGerenteRutas = new Hono<{ Bindings: Env; Variables: Variables }>();

permisosGerenteRutas.get('/agent/city-monitor', limiteIntentos(30, 60000), async (c) => {
  const a = await exigirAgente(c);
  const db = base(c);
  const mapa = c.req.query('vista') === 'mapa';
  await exigirPermisoGerente(db, a, mapa ? 'flota.mapa' : 'viajes.activos');
  c.header('Cache-Control', 'private, no-store');
  if (
    !a.operador ||
    !(await db
      .prepare('SELECT 1 FROM agentes WHERE id=? AND zona_id=?')
      .bind(a.id, a.zona_id)
      .first())
  )
    return c.json({ error: 'zona_ajena' }, 403);
  if (mapa) {
    const { results } = await db
      .prepare(
        `SELECT round(r.lat,3) AS lat,round(r.lng,3) AS lng FROM repartidores r JOIN usuarios u ON u.id=r.usuario_id
 WHERE r.zona_id=? AND r.conectado=1 AND u.activo=1 AND u.es_prueba=0
 AND r.lat BETWEEN -90 AND 90 AND r.lng BETWEEN -180 AND 180 AND (r.lat<>0 OR r.lng<>0)
 AND datetime(r.ubicacion_en) BETWEEN datetime('now','-60 seconds') AND datetime('now') LIMIT 1001`,
      )
      .bind(a.zona_id)
      .all();
    return c.json({
      zona: a.zona_id,
      puntos: results.slice(0, 1000),
      limitado: results.length > 1000,
    });
  }
  const totales = await db
    .prepare(
      `SELECT count(*) AS total, count(CASE WHEN o.estado_general='en_curso' THEN 1 END) AS curso FROM operaciones o JOIN viajes v ON v.operacion_id=o.id WHERE o.zona_id=? AND o.estado_general IN ('asignada','en_curso')`,
    )
    .bind(a.zona_id)
    .first();
  return c.json({ zona: a.zona_id, ...totales });
});
permisosGerenteRutas.get('/agent/signups', limiteIntentos(60, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const db = base(c);
  const { alcance } = await exigirPermisoGerente(db, a, PERMISO_REGISTROS);
  const contacto = await tienePermisoGerente(db, a, PERMISO_REGISTROS_CONTACTO);
  return c.json(await leerRegistrosCiudad(db, a, { alcance, conContacto: contacto.activo }));
});

/**
 * C-COMERCIOS-DEL-GERENTE (25 dic 2026) — los comercios de SUS ciudades y en qué va cada uno, para
 * que ayude a cargar la carta a los que ya se aprobaron. Puerta única; el teléfono solo viaja si
 * además tiene el permiso de ver el contacto.
 */
permisosGerenteRutas.get('/agent/city-businesses', limiteIntentos(60, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const db = base(c);
  const { alcance } = await exigirPermisoGerente(db, a, PERMISO_COMERCIOS);
  const contacto = await tienePermisoGerente(db, a, PERMISO_REGISTROS_CONTACTO);
  c.header('Cache-Control', 'private, no-store');
  return c.json(await leerComerciosCiudad(db, a, { alcance, conContacto: contacto.activo }));
});

/**
 * C-SOPORTE-GERENTE (13 dic 2026) — la bandeja de soporte del gerente: lo de SUS ciudades que Camila
 * dejó para una persona. Todas con la puerta única; las ciudades salen del gerente en la base.
 */
permisosGerenteRutas.get('/agent/support', limiteIntentos(120, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const db = base(c);
  await exigirPermisoGerente(db, a, PERMISO_SOPORTE);
  c.header('Cache-Control', 'no-store');
  return c.json(await bandejaGerente(db, a));
});

permisosGerenteRutas.get('/agent/support/:persona', limiteIntentos(120, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const db = base(c);
  await exigirPermisoGerente(db, a, PERMISO_SOPORTE);
  c.header('Cache-Control', 'no-store');
  return c.json(await hiloGerente(db, a, c.req.param('persona')));
});

const formatosSoporte = new Map([
  ['image', ['image/jpeg', 'image/png', 'image/webp']],
  ['audio', ['audio/ogg', 'audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/webm']],
  ['video', ['video/mp4', 'video/webm', 'video/3gpp']],
  ['document', ['application/pdf']],
]);

permisosGerenteRutas.get(
  '/agent/support/:persona/media/:mensaje',
  limiteIntentos(30, 60000),
  async (c) => {
    const a = await exigirAgente(c);
    const db = base(c);
    await exigirPermisoGerente(db, a, PERMISO_SOPORTE);
    const p = await personaDeSusCiudades(db, a, c.req.param('persona'));
    c.header('Cache-Control', 'private, no-store');
    const f = await db
      .prepare(
        `SELECT w.media_id,w.tipo FROM soporte_medios_wa w JOIN camila_mensajes m ON m.id=w.mensaje_id
    WHERE m.persona_id=? AND m.id=? AND m.autor='persona' AND m.canal='whatsapp'`,
      )
      .bind(p.id, c.req.param('mensaje'))
      .first<{ media_id: string; tipo: string }>();
    if (!f) return c.json({ error: 'Archivo no encontrado.' }, 404);
    let archivo;
    try {
      archivo = await bajarMediaWhatsapp(c.env, f.media_id, 'soporte');
    } catch {
      console.error('soporte: descarga temporalmente interrumpida en WhatsApp');
      return c.json({ error: 'Intenta de nuevo en unos minutos.' }, 503);
    }
    if (!archivo) return c.json({ error: 'Archivo no disponible.' }, 410);
    const mime = archivo.mime.toLowerCase().split(';')[0]?.trim() ?? '';
    if (!formatosSoporte.get(f.tipo)?.includes(mime))
      return c.json({ error: 'Formato no compatible.' }, 415);
    c.header('Content-Type', mime);
    c.header('X-Content-Type-Options', 'nosniff');
    c.header(
      'Content-Disposition',
      mime === 'application/pdf' ? 'attachment; filename="documento.pdf"' : 'inline',
    );
    return c.body(new Uint8Array(archivo.bytes));
  },
);

permisosGerenteRutas.post(
  '/agent/support/:persona/reply',
  limiteIntentos(30, 60_000),
  async (c) => {
    const a = await exigirAgente(c);
    const db = base(c);
    await exigirPermisoGerente(db, a, PERMISO_SOPORTE);
    const d = await leerCuerpo(
      c,
      z.object({
        texto: z.string().trim().min(1, { error: 'Escribe la respuesta.' }).max(3000),
      }),
    );
    return c.json(await responderGerente(c.env, db, a, c.req.param('persona'), d.texto));
  },
);

permisosGerenteRutas.post(
  '/agent/support/:persona/solve',
  limiteIntentos(30, 60_000),
  async (c) => {
    const a = await exigirAgente(c);
    const db = base(c);
    await exigirPermisoGerente(db, a, PERMISO_SOPORTE);
    return c.json(await resolverGerente(db, a, c.req.param('persona')));
  },
);

/**
 * C-DELEGAR-GERENTE (13 dic 2026) — el Gerente de Zona da o quita a su equipo de operaciones las
 * herramientas que él tiene. Solo él (no su equipo); la persona tiene que ser de su equipo.
 */
permisosGerenteRutas.get('/agent/team-permissions', async (c) => {
  const a = await exigirAgente(c);
  c.header('Cache-Control', 'no-store');
  return c.json(await delegacionDe(base(c), a));
});

permisosGerenteRutas.put(
  '/agent/team-permissions/:operador',
  limiteIntentos(30, 60_000),
  async (c) => {
    const a = await exigirAgente(c);
    const d = await leerCuerpo(
      c,
      z.object({ permiso: z.string().min(1).max(60), activo: z.boolean() }),
    );
    return c.json(await delegarPermiso(base(c), a, c.req.param('operador'), d.permiso, d.activo));
  },
);

permisosGerenteRutas.get('/admin/permisos-gerentes', async (c) => {
  exigir(c, 'admin');
  return c.json({
    permisos: PERMISOS_GERENTE_CONSTRUIDOS,
    ciudades: await listarGerencia(base(c)),
  });
});

const papel = z.enum(['gerente', 'operaciones']);

permisosGerenteRutas.put('/admin/permisos-gerentes', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      tipo: papel,
      id: z.string().min(1).max(80),
      permiso: z.string().min(1).max(60),
      activo: z.boolean(),
      alcance: z.enum(['zonas', 'pais']).optional(),
    }),
  );
  return c.json(await ponerPermisoGerente(base(c), u.id, d));
});

permisosGerenteRutas.put('/admin/permisos-gerentes/todos', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      permiso: z.string().min(1).max(60),
      activo: z.boolean(),
      zonaId: z.string().min(1).max(40).optional(),
      papel: papel.optional(),
    }),
  );
  return c.json(await ponerPermisoMasivo(base(c), u.id, d));
});

/** C-DELEGAR-GERENTE: Divoox bloquea (o permite) que un gerente pase una herramienta a su equipo. */
permisosGerenteRutas.put('/admin/permisos-gerentes/bloqueo', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      agenteId: z.string().min(1).max(80),
      permiso: z.string().min(1).max(60),
      bloqueado: z.boolean(),
    }),
  );
  return c.json(await ponerBloqueoDelegar(base(c), u.id, d));
});

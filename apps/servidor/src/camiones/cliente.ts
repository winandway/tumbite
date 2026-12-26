import { Hono } from 'hono';
import { z } from 'zod';
import {
  type CargaPublicada,
  type ConfigCamiones,
  LARGO_LUGAR,
  LARGO_MENSAJE,
  LARGO_QUE_LLEVA,
  PAISES_CAMIONES,
  type RespuestaDeCamion,
  cargaVigente,
  esDia,
  primerNombre,
} from '@tumbite/compartido';
import { nuevoId } from '../cripto';
import type { Env } from '../env';
import { bloqueo, bloqueoEntre } from '../rutas/moderacion';
import { limiteIntentos } from '../seguridad';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { avisarA, avisarCarga } from './avisos';
import {
  type FilaAcuerdo,
  type Idioma,
  SQL_ACUERDO,
  SQL_ACUERDO_A_LA_VISTA,
  abiertoEn,
  acuerdoDelHilo,
  acuerdoPorId,
  acuerdoPublico,
  camionDelConductor,
  camionPorId,
  camionesDeLaZona,
  camionesPorIds,
  exigirAbierto,
  idiomaDe,
  leerConfig,
  relojDe,
  sqlMensajeALaVista,
  sqlSinBloqueo,
  zonaDe,
} from './comun';
import {
  type FilaCarga,
  bloquearEnHilo,
  cargaPorId,
  escribirEnHilo,
  exigirSinCelular,
  hayHilo,
  leerHilo,
} from './trato';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, orden de Richard por Gerencia) — Venezuela, visible desde
 * cualquier país. Lo que hace el cliente: ver los camiones de una ciudad, publicar su carga una vez,
 * leer los precios que le contestan, hablar por el chat, aceptar el acuerdo, seguir la franja y
 * calificar. No hay cobros: el flete se lo pagan entre ellos.
 */
export const camionesCliente = new Hono<{ Bindings: Env; Variables: Variables }>();

const sinCache = (c: { header: (n: string, v: string) => void }) =>
  c.header('cache-control', 'private, no-store');

// ---------------------------------------------------------------- directorio

/** Las ciudades donde hay Camiones. Sirve desde cualquier país: el cliente escoge la ciudad. */
camionesCliente.get('/camiones/ciudades', async (c) => {
  const db = base(c);
  const u = c.get('usuario');
  const marcas = PAISES_CAMIONES.map(() => '?').join(', ');
  const { results } = await db
    .prepare(
      `SELECT z.id, z.nombre, z.pais FROM zonas z
        WHERE z.activa = 1 AND z.pais IN (${marcas})
          AND (EXISTS (SELECT 1 FROM servicios_zona sz WHERE sz.zona_id = z.id AND sz.servicio_id = 'camiones' AND sz.estado = 'disponible')
            OR EXISTS (SELECT 1 FROM servicios_prueba sx WHERE sx.zona_id = z.id AND sx.servicio_id = 'camiones'))
        ORDER BY z.nombre LIMIT 60`,
    )
    .bind(...PAISES_CAMIONES)
    .all<{ id: string; nombre: string; pais: string }>();
  const abiertas: typeof results = [];
  for (const zona of results) if (await abiertoEn(db, zona.id, u?.id ?? null)) abiertas.push(zona);
  sinCache(c);
  return c.json({ ciudades: abiertas });
});

camionesCliente.get('/camiones', async (c) => {
  const db = base(c);
  const u = c.get('usuario');
  const zonaId = String(c.req.query('zona') ?? '').slice(0, 64);
  const zona = zonaId ? await zonaDe(db, zonaId) : null;
  sinCache(c);
  if (!zona || !(await abiertoEn(db, zona.id, u?.id ?? null)))
    return c.json({ zona: null, abierto: false, camiones: [] });
  const cfg = await leerConfig(db);
  return c.json({
    zona: { id: zona.id, nombre: zona.nombre },
    abierto: true,
    camiones: await camionesDeLaZona(db, zona.id, cfg, idiomaDe(c), u?.id ?? null),
  });
});

/** La foto del aviso de un camión: pública, la publicó su conductor para que la vean. */
camionesCliente.get('/camiones/:id/foto', async (c) => {
  const f = await base(c)
    .prepare(
      `SELECT foto FROM camiones_fichas f WHERE f.vehiculo_id = ? AND f.visible = 1
          AND NOT EXISTS (SELECT 1 FROM contenido_oculto o WHERE o.tipo = 'ficha_camion' AND o.ref = f.vehiculo_id)`,
    )
    .bind(c.req.param('id'))
    .first<{ foto: string }>();
  const archivo = f?.foto && c.env.BUCKET ? await c.env.BUCKET.get(f.foto) : null;
  if (!archivo) throw new ErrorDatos('Esa foto ya no está disponible.', undefined, 404);
  return new Response(archivo.body, {
    headers: {
      'content-type': archivo.httpMetadata?.contentType ?? 'image/jpeg',
      'cache-control': 'public, max-age=86400',
    },
  });
});

camionesCliente.get('/camiones/:id', async (c) => {
  const db = base(c);
  const u = c.get('usuario');
  const cfg = await leerConfig(db);
  const r = await camionPorId(db, c.req.param('id'), cfg, idiomaDe(c), u?.id ?? null);
  if (!r || !(await abiertoEn(db, r.camion.zonaId, u?.id ?? null)))
    throw new ErrorDatos('Ese camión ya no está disponible.', undefined, 404);
  sinCache(c);
  return c.json({ camion: r.camion });
});

// ---------------------------------------------------------------- publicar la carga

const coord = (tope: number) => z.number().finite().min(-tope).max(tope).optional();
const CuerpoCarga = z
  .object({
    zonaId: z.string().trim().min(1).max(64),
    queLleva: z.string().trim().min(3, 'Cuéntanos qué vas a llevar.').max(LARGO_QUE_LLEVA),
    recoger: z.string().trim().min(3, 'Escribe dónde se recoge la carga.').max(LARGO_LUGAR),
    entregar: z.string().trim().min(3, 'Escribe dónde se entrega la carga.').max(LARGO_LUGAR),
    dia: z.string().trim().max(10),
    recogerLat: coord(90),
    recogerLng: coord(180),
    entregarLat: coord(90),
    entregarLng: coord(180),
    zonaEntregaId: z.string().trim().max(64).optional(),
    /** Peso aproximado en kilos: con él, solo se avisa a los camiones que pueden llevarla. */
    pesoKg: z.number().int().min(1).max(60_000).optional(),
    /** Solo cuando el cliente abrió un camión y tocó «Avisarle que lo necesito». */
    camionId: z.string().trim().max(64).optional(),
  })
  .strict();

const sigueVigente = (f: FilaCarga, cfg: ConfigCamiones, hoy: string) =>
  cargaVigente(
    { dia: f.dia, creadaMs: Date.parse(`${f.creado_en.replace(' ', 'T')}Z`) },
    Date.now(),
    hoy,
    cfg,
  );

function cargaPublica(f: FilaCarga & { ciudad: string }, cfg: ConfigCamiones, hoy: string) {
  const vigente = sigueVigente(f, cfg, hoy);
  const carga: CargaPublicada = {
    id: f.id,
    queLleva: f.que_lleva,
    recoger: f.recoger,
    entregar: f.entregar,
    dia: f.dia,
    estado: f.estado === 'abierta' && !vigente ? 'vencida' : f.estado,
    ciudad: f.ciudad,
    zonaId: f.zona_id,
    camionId: f.camion_id,
    avisados: f.avisados,
    pesoKg: f.peso_kg,
    creadaEn: f.creado_en,
  };
  return carga;
}

camionesCliente.post('/camiones/cargas', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const d = await leerCuerpo(c, CuerpoCarga);
  const zona = await zonaDe(db, d.zonaId);
  if (!zona) throw new ErrorDatos('Elige la ciudad donde se recoge la carga.', 'zonaId', 422);
  await exigirAbierto(db, zona.id, u.id);
  const { hoy } = relojDe(zona.zonaHoraria);
  if (!esDia(d.dia) || d.dia < hoy)
    throw new ErrorDatos('Elige el día del viaje: hoy o más adelante.', 'dia', 422);
  exigirSinCelular({ queLleva: d.queLleva, recoger: d.recoger, entregar: d.entregar });
  const cfg = await leerConfig(db);
  const hechas = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM camiones_cargas WHERE cliente_id = ? AND creado_en > datetime('now', '-1 day')",
    )
    .bind(u.id)
    .first<{ n: number }>();
  if (Number(hechas?.n ?? 0) >= cfg.cargasPorClienteDia)
    throw new ErrorDatos(
      'Ya publicaste varias cargas hoy. Revisa las respuestas que te llegaron.',
      undefined,
      429,
    );
  let camionId: string | null = null;
  if (d.camionId) {
    const r = await camionPorId(db, d.camionId, cfg, idiomaDe(c), u.id);
    if (!r || r.camion.zonaId !== zona.id)
      throw new ErrorDatos('Ese camión ya no está disponible.', 'camionId', 404);
    if (r.conductorId === u.id)
      throw new ErrorDatos('Ese camión es tuyo. Elige otro.', 'camionId', 422);
    if (
      d.pesoKg &&
      !(await camionDelConductor(db, r.conductorId, cfg, 'es', r.camion.id, d.pesoKg))
    )
      throw new ErrorDatos(
        'Ese camión no puede con ese peso. Elige uno más grande o publica tu carga para todos.',
        'pesoKg',
        422,
      );
    camionId = r.camion.id;
  }
  const id = nuevoId();
  await db
    .prepare(
      `INSERT INTO camiones_cargas (id, cliente_id, zona_id, que_lleva, recoger, recoger_lat, recoger_lng,
         entregar, entregar_lat, entregar_lng, zona_entrega_id, dia, camion_id, peso_kg)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      u.id,
      zona.id,
      d.queLleva,
      d.recoger,
      d.recogerLat ?? null,
      d.recogerLng ?? null,
      d.entregar,
      d.entregarLat ?? null,
      d.entregarLng ?? null,
      d.zonaEntregaId || null,
      d.dia,
      camionId,
      d.pesoKg ?? null,
    )
    .run();
  // La carga ya quedó publicada: los avisos no la frenan.
  const salio = await avisarCarga(c.env, db, cfg, zona, {
    id,
    clienteId: u.id,
    queLleva: d.queLleva,
    recoger: d.recoger,
    entregar: d.entregar,
    dia: d.dia,
    pesoKg: d.pesoKg ?? null,
    camionId,
  }).catch((e: unknown) => {
    console.error('camiones: avisar la carga', String(e));
    return { avisados: 0, sms: 0 };
  });
  return c.json({ id, avisados: salio.avisados }, 201);
});

camionesCliente.get('/camiones/cargas/mias', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const cfg = await leerConfig(db);
  const { results } = await db
    .prepare(
      `SELECT g.*, z.nombre AS ciudad, z.zona_horaria AS zonaHoraria,
              (SELECT COUNT(*) FROM camiones_respuestas r WHERE r.carga_id = g.id AND r.estado = 'enviada'
                  AND ${sqlSinBloqueo('g.cliente_id', 'r.conductor_id')}) AS respuestas,
              (SELECT COUNT(*) FROM camiones_mensajes m WHERE m.carga_id = g.id AND m.de = 'conductor' AND m.leido_en IS NULL
                  AND ${sqlMensajeALaVista('m')} AND ${sqlSinBloqueo('g.cliente_id', 'm.conductor_id')}) AS sinLeer
         FROM camiones_cargas g JOIN zonas z ON z.id = g.zona_id
        WHERE g.cliente_id = ? ORDER BY g.creado_en DESC, g.rowid DESC LIMIT 30`,
    )
    .bind(u.id)
    .all<
      FilaCarga & { ciudad: string; zonaHoraria: string; respuestas: number; sinLeer: number }
    >();
  sinCache(c);
  return c.json({
    cargas: results.map((f) => ({
      ...cargaPublica(f, cfg, relojDe(f.zonaHoraria).hoy),
      respuestas: Number(f.respuestas),
      sinLeer: Number(f.sinLeer),
    })),
  });
});

async function cargaDelCliente(db: D1Database, id: string, clienteId: string) {
  const g = await cargaPorId(db, id);
  if (!g || g.cliente_id !== clienteId)
    throw new ErrorDatos('No encontramos esa carga.', undefined, 404);
  return g;
}

camionesCliente.get('/camiones/cargas/:id', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const idioma: Idioma = idiomaDe(c);
  const g = await cargaDelCliente(db, c.req.param('id'), u.id);
  const [cfg, zona] = await Promise.all([leerConfig(db), zonaDe(db, g.zona_id)]);
  const { results } = await db
    .prepare(
      `SELECT r.conductor_id AS conductorId, r.vehiculo_id AS vehiculoId, r.precio, r.moneda, r.actualizado_en AS enviadaEn,
              (SELECT COUNT(*) FROM camiones_mensajes m WHERE m.carga_id = r.carga_id AND m.conductor_id = r.conductor_id
                  AND m.de = 'conductor' AND m.leido_en IS NULL AND ${sqlMensajeALaVista('m')}) AS sinLeer
         FROM camiones_respuestas r
        WHERE r.carga_id = ?1 AND r.estado = 'enviada' AND ${sqlSinBloqueo('r.conductor_id', '?2')}
        ORDER BY r.precio, r.actualizado_en LIMIT 60`,
    )
    .bind(g.id, u.id)
    .all<{
      conductorId: string;
      vehiculoId: string;
      precio: number;
      moneda: string;
      enviadaEn: string;
      sinLeer: number;
    }>();
  const camiones = await camionesPorIds(
    db,
    results.map((r) => r.vehiculoId),
    cfg,
    idioma,
  );
  const respuestas: RespuestaDeCamion[] = [];
  for (const r of results) {
    const camion = camiones.get(r.vehiculoId);
    if (!camion) continue;
    respuestas.push({
      conductorId: r.conductorId,
      conductor: camion.conductor,
      camion,
      precio: r.precio,
      moneda: r.moneda,
      enviadaEn: r.enviadaEn,
      sinLeer: Number(r.sinLeer),
    });
  }
  // El camión al que le avisó (aunque todavía no conteste), para que pueda abrir el chat con él.
  const avisado = g.camion_id ? await camionPorId(db, g.camion_id, cfg, idioma, u.id) : null;
  const acuerdo = await db
    .prepare(
      `${SQL_ACUERDO} WHERE a.carga_id = ? AND a.estado IN ('propuesto', 'cambio_pedido', 'aceptado')
         AND ${SQL_ACUERDO_A_LA_VISTA}
       ORDER BY (a.estado = 'aceptado') DESC, a.creado_en DESC LIMIT 1`,
    )
    .bind(g.id)
    .first<FilaAcuerdo>();
  sinCache(c);
  return c.json({
    carga: cargaPublica(
      { ...g, ciudad: zona?.nombre ?? '' },
      cfg,
      relojDe(zona?.zonaHoraria ?? 'UTC').hoy,
    ),
    respuestas,
    avisado: avisado ? { conductorId: avisado.conductorId, camion: avisado.camion } : null,
    acuerdo: acuerdo ? acuerdoPublico(acuerdo, idioma) : null,
  });
});

/** Cerrar la carga: ya no la ven los camiones. Las respuestas que llegaron se conservan. */
camionesCliente.post('/camiones/cargas/:id/cerrar', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const g = await cargaDelCliente(db, c.req.param('id'), u.id);
  if (g.estado === 'contratada')
    throw new ErrorDatos('Esa carga ya tiene un camión contratado.', undefined, 409);
  await db
    .prepare(
      "UPDATE camiones_cargas SET estado = 'cerrada', actualizado_en = datetime('now') WHERE id = ? AND estado = 'abierta'",
    )
    .bind(g.id)
    .run();
  return c.json({ ok: true });
});

// ---------------------------------------------------------------- chat

async function hiloDelCliente(db: D1Database, cargaId: string, conductorId: string, yo: string) {
  const g = await cargaDelCliente(db, cargaId, yo);
  if (!(await hayHilo(db, g, conductorId)))
    throw new ErrorDatos('Ese camión todavía no te ha contestado.', undefined, 404);
  return g;
}

camionesCliente.get('/camiones/cargas/:id/chat/:conductor', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const conductorId = c.req.param('conductor');
  const g = await hiloDelCliente(db, c.req.param('id'), conductorId, u.id);
  const [mensajes, acuerdo, bloqueaste] = await Promise.all([
    leerHilo(db, g, conductorId, 'cliente'),
    acuerdoDelHilo(db, g.id, conductorId),
    // Quien bloqueó lo ve en su chat; el bloqueado nunca se entera.
    bloqueo(db, u.id, conductorId),
  ]);
  sinCache(c);
  return c.json({
    bloqueaste,
    mensajes,
    acuerdo: acuerdo ? acuerdoPublico(acuerdo, idiomaDe(c)) : null,
  });
});

const CuerpoMensaje = z.object({ texto: z.string().max(LARGO_MENSAJE * 2) }).strict();

camionesCliente.post('/camiones/cargas/:id/chat/:conductor', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const conductorId = c.req.param('conductor');
  const { texto } = await leerCuerpo(c, CuerpoMensaje);
  const g = await hiloDelCliente(db, c.req.param('id'), conductorId, u.id);
  const mensaje = await escribirEnHilo(db, await leerConfig(db), g, conductorId, 'cliente', texto);
  // Si el conductor lo bloqueó, no recibe el aviso (y quien escribe no se entera).
  if (!(await bloqueo(db, conductorId, u.id)))
    await avisarA(
      c.env,
      db,
      { id: conductorId, app: 'repartidor' },
      { titulo: `${primerNombre(u.nombre)} te escribió`, cuerpo: mensaje.texto },
      { titulo: `${primerNombre(u.nombre)} sent you a message`, cuerpo: mensaje.texto },
      { tipo: 'camiones_mensaje', cargaId: g.id },
    );
  return c.json({ mensaje }, 201);
});

/** Bloquear al conductor de este hilo: el mismo bloqueo de la cuenta («Personas bloqueadas»). */
camionesCliente.post(
  '/camiones/cargas/:id/chat/:conductor/bloquear',
  limiteIntentos(30, 60_000),
  async (c) => {
    const u = exigir(c);
    const db = base(c);
    const conductorId = c.req.param('conductor');
    await hiloDelCliente(db, c.req.param('id'), conductorId, u.id);
    await bloquearEnHilo(db, u.id, conductorId);
    return c.json({ ok: true }, 201);
  },
);

// ---------------------------------------------------------------- acuerdo

async function acuerdoDelCliente(db: D1Database, id: string, clienteId: string) {
  const a = await acuerdoPorId(db, id);
  if (!a || a.cliente_id !== clienteId)
    throw new ErrorDatos('No encontramos ese acuerdo.', undefined, 404);
  return a;
}

/** Con un bloqueo entre los dos, una propuesta ya no se acepta ni se negocia. */
async function exigirPropuestaSinBloqueo(db: D1Database, a: FilaAcuerdo) {
  if (await bloqueoEntre(db, a.cliente_id, a.conductor_id))
    throw new ErrorDatos(
      'Ese acuerdo ya no está vigente. Pídele uno nuevo al conductor.',
      undefined,
      409,
    );
}

/**
 * El cliente acepta la tarjeta: desde aquí queda contratado y corre la franja. Un solo acuerdo por
 * carga (lo garantiza la base): dos toques a la vez no contratan dos camiones.
 */
camionesCliente.post('/camiones/acuerdos/:id/aceptar', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const a = await acuerdoDelCliente(db, c.req.param('id'), u.id);
  if (a.estado === 'aceptado') return c.json({ acuerdo: acuerdoPublico(a, idiomaDe(c)) });
  if (a.estado !== 'propuesto')
    throw new ErrorDatos(
      'Ese acuerdo ya no está vigente. Pídele uno nuevo al conductor.',
      undefined,
      409,
    );
  await exigirPropuestaSinBloqueo(db, a);
  // Con la ciudad apagada, la carga vencida o el día del acuerdo ya pasado no se contrata nada nuevo.
  await exigirAbierto(db, a.zona_id, u.id);
  const [g, zona, cfg] = await Promise.all([
    cargaPorId(db, a.carga_id),
    zonaDe(db, a.zona_id),
    leerConfig(db),
  ]);
  const { hoy } = relojDe(zona?.zonaHoraria ?? 'UTC');
  // (Si la carga ya no está abierta es porque contrató a otro o la cerró: lo dice el paso de abajo.)
  if (!g || (g.estado === 'abierta' && !sigueVigente(g, cfg, hoy)))
    throw new ErrorDatos(
      'Esa carga ya venció. Publícala otra vez con el día nuevo.',
      undefined,
      409,
    );
  if (a.dia < hoy)
    throw new ErrorDatos(
      'Ese acuerdo ya no está vigente. Pídele uno nuevo al conductor.',
      undefined,
      409,
    );
  let aceptado = false;
  try {
    const r = await db
      .prepare(
        `UPDATE camiones_acuerdos SET estado = 'aceptado', paso = 'contratado', aceptado_en = datetime('now'),
                actualizado_en = datetime('now')
          WHERE id = ? AND estado = 'propuesto'
            AND EXISTS (SELECT 1 FROM camiones_cargas g WHERE g.id = camiones_acuerdos.carga_id AND g.estado = 'abierta')`,
      )
      .bind(a.id)
      .run();
    aceptado = Number(r.meta.changes) > 0;
  } catch (e) {
    // El índice único: esa carga ya tiene otro acuerdo aceptado.
    console.error('camiones: aceptar acuerdo', String(e));
  }
  if (!aceptado) throw new ErrorDatos('Esa carga ya tiene un camión contratado.', undefined, 409);
  await db.batch([
    db
      .prepare(
        "UPDATE camiones_cargas SET estado = 'contratada', actualizado_en = datetime('now') WHERE id = ?",
      )
      .bind(a.carga_id),
    db
      .prepare(
        `UPDATE camiones_acuerdos SET estado = 'retirado', actualizado_en = datetime('now')
          WHERE carga_id = ? AND id != ? AND estado IN ('propuesto', 'cambio_pedido')`,
      )
      .bind(a.carga_id, a.id),
  ]);
  await avisarA(
    c.env,
    db,
    { id: a.conductor_id, app: 'repartidor' },
    {
      titulo: 'Acuerdo aceptado: quedaste contratado',
      cuerpo: `${primerNombre(u.nombre)} aceptó tu acuerdo. ${a.recoger} a ${a.entregar}, ${a.dia}.`,
    },
    {
      titulo: 'Deal accepted: you are booked',
      cuerpo: `${primerNombre(u.nombre)} accepted your deal. ${a.recoger} to ${a.entregar}, ${a.dia}.`,
    },
    { tipo: 'camiones_acuerdo', cargaId: a.carga_id, acuerdoId: a.id },
  );
  const nuevo = await acuerdoPorId(db, a.id);
  return c.json({ acuerdo: nuevo ? acuerdoPublico(nuevo, idiomaDe(c)) : null });
});

const CuerpoCambio = z
  .object({
    precio: z.number().int().positive().max(100_000_000).optional(),
    nota: z.string().trim().max(200).default(''),
  })
  .strict();

/** El cliente pide un cambio (su precio o una nota): el conductor decide si manda otra tarjeta. */
camionesCliente.post('/camiones/acuerdos/:id/pedir-cambio', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const d = await leerCuerpo(c, CuerpoCambio);
  const a = await acuerdoDelCliente(db, c.req.param('id'), u.id);
  if (!d.precio && !d.nota)
    throw new ErrorDatos('Dile al conductor qué quieres cambiar.', 'nota', 422);
  exigirSinCelular({ nota: d.nota });
  await exigirPropuestaSinBloqueo(db, a);
  const r = await db
    .prepare(
      `UPDATE camiones_acuerdos SET estado = 'cambio_pedido', cambio_precio = ?, cambio_nota = ?,
              actualizado_en = datetime('now') WHERE id = ? AND estado = 'propuesto'`,
    )
    .bind(d.precio ?? null, d.nota, a.id)
    .run();
  if (Number(r.meta.changes) === 0)
    throw new ErrorDatos(
      'Ese acuerdo ya no está vigente. Pídele uno nuevo al conductor.',
      undefined,
      409,
    );
  await avisarA(
    c.env,
    db,
    { id: a.conductor_id, app: 'repartidor' },
    {
      titulo: `${primerNombre(u.nombre)} pidió un cambio en el acuerdo`,
      cuerpo: d.nota || 'Ábrelo para ver el precio que te propone.',
    },
    {
      titulo: `${primerNombre(u.nombre)} asked for a change to the deal`,
      cuerpo: d.nota || 'Open it to see the price they suggest.',
    },
    { tipo: 'camiones_acuerdo', cargaId: a.carga_id, acuerdoId: a.id },
  );
  return c.json({ ok: true });
});

/** Por qué ese flete ya no se puede cancelar. */
function noSeCancela(a: FilaAcuerdo | null) {
  if (a?.paso === 'entregado' || a?.paso === 'pagado')
    return new ErrorDatos('Ese flete ya se entregó.', undefined, 409);
  if (a?.estado === 'aceptado' && a.paso !== 'contratado')
    return new ErrorDatos(
      'La carga ya se recogió. Escríbenos por el chat de soporte y lo resolvemos contigo.',
      undefined,
      409,
    );
  return new ErrorDatos('Ese flete ya no está activo.', undefined, 409);
}

const SQL_CANCELABLE = {
  personas:
    "(estado IN ('propuesto', 'cambio_pedido') OR (estado = 'aceptado' AND paso = 'contratado'))",
  equipo:
    "(estado IN ('propuesto', 'cambio_pedido') OR (estado = 'aceptado' AND paso NOT IN ('entregado', 'pagado')))",
};

/**
 * Cancelar. Antes de recoger no tiene costo y la carga vuelve a quedar abierta con las demás
 * respuestas: el cliente no empieza de cero. Con la carga ya recogida solo lo cancela el equipo, y la
 * carga queda cerrada (ya está en un camión). Entregado o pagado, no lo cancela nadie. La condición va
 * en la misma sentencia que escribe: si el flete avanzó mientras tanto, no se cancela.
 * Devuelve `false` si ya estaba cancelado (un segundo toque no avisa otra vez).
 */
export async function cancelarAcuerdo(
  db: D1Database,
  a: FilaAcuerdo,
  quien: 'cliente' | 'conductor' | 'equipo',
  motivo: string,
): Promise<boolean> {
  if (a.estado === 'cancelado' || a.estado === 'retirado') return false;
  const [r] = await db.batch([
    db
      .prepare(
        `UPDATE camiones_acuerdos SET estado = 'cancelado', cancelado_por = ?, cancelado_motivo = ?,
                cancelado_en = datetime('now'), actualizado_en = datetime('now')
          WHERE id = ? AND ${quien === 'equipo' ? SQL_CANCELABLE.equipo : SQL_CANCELABLE.personas}`,
      )
      .bind(quien, motivo, a.id),
    // La carga sigue a su acuerdo cancelado, y solo si no hay otro camión contratado en ella.
    db
      .prepare(
        `UPDATE camiones_cargas SET actualizado_en = datetime('now'),
                estado = CASE WHEN (SELECT paso FROM camiones_acuerdos WHERE id = ?2) = 'contratado'
                              THEN 'abierta' ELSE 'cerrada' END
          WHERE id = ?1 AND estado = 'contratada'
            AND EXISTS (SELECT 1 FROM camiones_acuerdos WHERE id = ?2 AND estado = 'cancelado' AND paso IS NOT NULL)
            AND NOT EXISTS (SELECT 1 FROM camiones_acuerdos WHERE carga_id = ?1 AND estado = 'aceptado')`,
      )
      .bind(a.carga_id, a.id),
  ]);
  if (Number(r?.meta.changes ?? 0) === 0) throw noSeCancela(await acuerdoPorId(db, a.id));
  return true;
}

const CuerpoMotivo = z.object({ motivo: z.string().trim().max(200).default('') }).strict();

/** El motivo es opcional: cancelar sin escribir nada también vale. */
export async function leerMotivo(c: { req: { json: () => Promise<unknown> } }): Promise<string> {
  const crudo = await c.req.json().catch(() => ({}));
  const d = CuerpoMotivo.safeParse(crudo);
  return d.success ? d.data.motivo : '';
}

camionesCliente.post('/camiones/acuerdos/:id/cancelar', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const motivo = await leerMotivo(c);
  const a = await acuerdoDelCliente(db, c.req.param('id'), u.id);
  if (!(await cancelarAcuerdo(db, a, 'cliente', motivo))) return c.json({ ok: true });
  await avisarA(
    c.env,
    db,
    { id: a.conductor_id, app: 'repartidor' },
    {
      titulo: 'El cliente canceló el flete',
      cuerpo: `${a.recoger} a ${a.entregar}, ${a.dia}. No se te cobró nada.`,
    },
    {
      titulo: 'The customer cancelled the haul',
      cuerpo: `${a.recoger} to ${a.entregar}, ${a.dia}. You were not charged anything.`,
    },
    { tipo: 'camiones_acuerdo', cargaId: a.carga_id, acuerdoId: a.id },
  );
  return c.json({ ok: true });
});

/** «Ya pagué»: se lo avisa al conductor, que es quien confirma que recibió el pago. */
camionesCliente.post('/camiones/acuerdos/:id/pague', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const a = await acuerdoDelCliente(db, c.req.param('id'), u.id);
  if (a.estado !== 'aceptado' || (a.paso !== 'entregado' && a.paso !== 'pagado'))
    throw new ErrorDatos('Podrás avisar tu pago cuando la carga esté entregada.', undefined, 409);
  if (!a.pago_avisado_en && a.paso === 'entregado') {
    await db
      .prepare(
        "UPDATE camiones_acuerdos SET pago_avisado_en = datetime('now'), actualizado_en = datetime('now') WHERE id = ?",
      )
      .bind(a.id)
      .run();
    await avisarA(
      c.env,
      db,
      { id: a.conductor_id, app: 'repartidor' },
      {
        titulo: `${primerNombre(u.nombre)} dice que ya te pagó`,
        cuerpo: 'Revisa tu pago móvil y confirma que lo recibiste.',
      },
      {
        titulo: `${primerNombre(u.nombre)} says they paid you`,
        cuerpo: 'Check your account and confirm you received it.',
      },
      { tipo: 'camiones_acuerdo', cargaId: a.carga_id, acuerdoId: a.id },
    );
  }
  return c.json({ ok: true });
});

const CuerpoCalificar = z
  .object({
    estrellas: z.number().int().min(1).max(5),
    comentario: z.string().trim().max(300).default(''),
  })
  .strict();

/** Califica uno de los dos lados, una sola vez y a ciegas. Compartida con la ruta del conductor. */
export async function calificar(
  db: D1Database,
  a: FilaAcuerdo,
  de: 'cliente' | 'conductor',
  d: { estrellas: number; comentario: string },
) {
  if (a.estado !== 'aceptado' || (a.paso !== 'entregado' && a.paso !== 'pagado'))
    throw new ErrorDatos('Podrás calificar cuando la carga esté entregada.', undefined, 409);
  const autor = de === 'cliente' ? a.cliente_id : a.conductor_id;
  const para = de === 'cliente' ? a.conductor_id : a.cliente_id;
  const r = await db
    .prepare(
      `INSERT OR IGNORE INTO camiones_calificaciones (acuerdo_id, de, autor_id, para_id, estrellas, comentario)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(a.id, de, autor, para, d.estrellas, d.comentario)
    .run();
  if (Number(r.meta.changes) === 0)
    throw new ErrorDatos('Ya calificaste este flete.', undefined, 409);
}

export { CuerpoCalificar, CuerpoMensaje };

camionesCliente.post('/camiones/acuerdos/:id/calificar', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const d = await leerCuerpo(c, CuerpoCalificar);
  await calificar(db, await acuerdoDelCliente(db, c.req.param('id'), u.id), 'cliente', d);
  return c.json({ ok: true }, 201);
});

/** A dónde paga el cliente: el pago móvil activo del conductor. Solo con la carga entregada. */
async function pagoMovilDe(db: D1Database, conductorId: string) {
  return db
    .prepare(
      `SELECT tipo, banco, titular, identificador FROM cuentas_cobro
        WHERE usuario_id = ? AND activa = 1 AND tipo = 'pago_movil' ORDER BY activa_desde DESC LIMIT 1`,
    )
    .bind(conductorId)
    .first<{ tipo: string; banco: string; titular: string; identificador: string }>();
}

/**
 * Los contratos vivos del cliente (la franja de su inicio y la tarjeta viva): los aceptados que no se
 * han pagado, y los pagados que todavía no calificó.
 */
camionesCliente.get('/camiones/contratos/vivo', async (c) => {
  const u = exigir(c);
  const db = base(c);
  const idioma = idiomaDe(c);
  const { results } = await db
    .prepare(
      `${SQL_ACUERDO} WHERE a.cliente_id = ? AND a.estado = 'aceptado'
         AND (a.paso != 'pagado' OR (a.pagado_en > datetime('now', '-7 days')
           AND NOT EXISTS (SELECT 1 FROM camiones_calificaciones q WHERE q.acuerdo_id = a.id AND q.de = 'cliente')))
       ORDER BY a.aceptado_en DESC LIMIT 5`,
    )
    .bind(u.id)
    .all<FilaAcuerdo>();
  const contratos = [];
  for (const a of results) {
    const entregado = a.paso === 'entregado' || a.paso === 'pagado';
    contratos.push({
      ...acuerdoPublico(a, idioma),
      conductorId: a.conductor_id,
      // Los datos de pago aparecen al entregar; antes no hay nada que pagar por aquí.
      pagoMovil: entregado ? await pagoMovilDe(db, a.conductor_id) : null,
      calificado: Boolean(
        await db
          .prepare("SELECT 1 FROM camiones_calificaciones WHERE acuerdo_id = ? AND de = 'cliente'")
          .bind(a.id)
          .first(),
      ),
    });
  }
  sinCache(c);
  return c.json({ contratos });
});

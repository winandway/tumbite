import { Hono, type Context } from 'hono';
import { z } from 'zod';
import {
  BOTONES_AVISO_GENERAL,
  CLAVES_BOTON_AVISO,
  LARGO_AVISO_GENERAL,
  PERMISO_AVISOS_CONDUCTORES,
  TOPE_AVISOS_GENERALES_DIA,
  UMBRAL_CONFIRMAR_AVISO,
} from '@tumbite/compartido';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { limiteIntentos } from '../seguridad';
import { nuevoId } from '../cripto';
import { guardarFoto } from '../fotoLimpia';
import { exigirPermisoGerente } from '../permisosGerente';
import { loNuevoParaGerente } from '../loNuevo';
import { idiomaDeLaPeticion } from '../mensajesEn';
import { exigirAgente } from './agentes';
import { MAX_FOTO_BYTES, tipoReal } from './fotos';
import {
  type FilaAviso,
  alcanceAviso,
  cifrasDe,
  desdeDeNovedad,
  filtroDe,
  horaCiudadAUtc,
  leerAviso,
  marcarAvisoAbierto,
  ponerASalir,
  CONDUCTORES_POR_VUELTA,
  procesarAvisosGenerales,
  revisarAvisoGeneral,
  textosDe,
  utcAHoraCiudad,
} from '../avisosGenerales';

/**
 * C-AVISOS-GENERALES (13 dic 2026, Richard por Gerencia) — todos los países. «Avisos a conductores»:
 * el equipo en `/datos/admin/avisos-conductores` (permisos de Marketing) y el Gerente de Zona en
 * `/datos/agent/driver-notices` (permiso «avisos.conductores», que nace cerrado y solo para SU ciudad:
 * la ciudad sale de su sesión, nunca de la petición). El conductor abre el aviso en
 * `/datos/repartidor/avisos-generales/:id/abierto`.
 */
export const avisosGenerales = new Hono<{ Bindings: Env; Variables: Variables }>();

type C = Context<{ Bindings: Env; Variables: Variables }>;

/** Quién escribe: el equipo (todo) o un Gerente de Zona (solo su ciudad, sin urgentes). */
type Quien =
  | { tipo: 'admin'; id: string }
  | { tipo: 'gerente'; id: string; zonaId: string; pais: string; zonaHoraria: string };

const IMAGEN = /^\/media\/fotos\/avisos\/[A-Za-z0-9-]{8,64}\.(webp|png|jpg)$/;
const VERSION = /^\d{1,3}\.\d{1,3}\.\d{1,4}$/;

const esquemaAviso = z.object({
  tituloEs: z.string().max(LARGO_AVISO_GENERAL.titulo + 20),
  cuerpoEs: z.string().max(LARGO_AVISO_GENERAL.cuerpo + 50),
  tituloEn: z.string().max(LARGO_AVISO_GENERAL.titulo + 20),
  cuerpoEn: z.string().max(LARGO_AVISO_GENERAL.cuerpo + 50),
  imagen: z.string().max(120).default(''),
  boton: z.string().max(20).default(''),
  urgente: z.boolean().default(false),
  pais: z.string().max(3).default(''),
  zonaId: z.string().max(64).default(''),
  versionOp: z.enum(['', 'menor', 'desde']).default(''),
  version: z.string().max(14).default(''),
});
type DatosAviso = z.infer<typeof esquemaAviso>;

const esquemaEnvio = z.object({
  /** «2026-12-14T09:30» en la hora de la ciudad; vacío = ahora. */
  cuando: z.string().max(16).default(''),
  /** Para «todas las ciudades»: en qué hora se programó (la de una ciudad de la lista). */
  zonaHoraria: z.string().max(60).default(''),
  /** El número de conductores que vio y confirmó. Si cambió, se vuelve a confirmar. */
  confirmados: z.number().int().min(0),
});

async function revisarDatos(db: D1Database, quien: Quien, d: DatosAviso) {
  const problemas = revisarAvisoGeneral(d);
  if (problemas.length) throw new ErrorDatos(problemas[0] ?? 'Revisa el aviso.', undefined, 422);
  if (d.imagen && !IMAGEN.test(d.imagen))
    throw new ErrorDatos('Sube la imagen desde el botón «Agregar imagen».', 'imagen', 422);
  if (d.boton && !(CLAVES_BOTON_AVISO as string[]).includes(d.boton))
    throw new ErrorDatos('Ese botón no existe. Elige uno de la lista.', 'boton', 422);
  if (d.versionOp && !VERSION.test(d.version))
    throw new ErrorDatos('Escribe la versión así: 0.1.100.', 'version', 422);
  if (quien.tipo === 'gerente') {
    // La ciudad del Gerente sale de su sesión: nunca otra, aunque la petición diga otra cosa.
    if (d.urgente)
      throw new ErrorDatos('Los avisos urgentes los manda el equipo de Divoox.', 'urgente', 403);
    return { ...d, pais: '', zonaId: quien.zonaId };
  }
  if (d.zonaId) {
    const z = await db
      .prepare('SELECT pais FROM zonas WHERE id = ?')
      .bind(d.zonaId)
      .first<{ pais: string }>();
    if (!z) throw new ErrorDatos('Esa ciudad no existe.', 'zonaId', 404);
    return { ...d, pais: z.pais };
  }
  return d;
}

/** El aviso, solo si es de quien lo pide (el Gerente ve los suyos de su ciudad). */
async function avisoDe(db: D1Database, quien: Quien, id: string): Promise<FilaAviso> {
  const a = await leerAviso(db, id);
  if (
    !a ||
    a.estado === 'descartado' ||
    (quien.tipo === 'gerente' && (a.origen !== 'gerente' || a.zona_id !== quien.zonaId))
  )
    throw new ErrorDatos('Ese aviso ya no existe.', undefined, 404);
  return a;
}

async function zonaHorariaDe(db: D1Database, zonaId: string): Promise<string> {
  if (!zonaId) return '';
  const z = await db
    .prepare('SELECT zona_horaria FROM zonas WHERE id = ?')
    .bind(zonaId)
    .first<{ zona_horaria: string }>();
  return z?.zona_horaria ?? '';
}

async function listar(c: C, quien: Quien) {
  const db = base(c);
  const filtro =
    quien.tipo === 'gerente'
      ? "WHERE estado <> 'descartado' AND origen = 'gerente' AND zona_id = ?"
      : "WHERE estado <> 'descartado' AND ? = ?";
  const params = quien.tipo === 'gerente' ? [quien.zonaId] : [1, 1];
  const [avisos, zonas] = await Promise.all([
    db
      .prepare(
        `SELECT * FROM avisos_generales ${filtro}
          ORDER BY CASE estado WHEN 'borrador' THEN 0 WHEN 'programado' THEN 1 WHEN 'enviando' THEN 2 ELSE 3 END,
                   COALESCE(enviado_en, programado_para, creado_en) DESC LIMIT 60`,
      )
      .bind(...params)
      .all<FilaAviso>(),
    quien.tipo === 'gerente'
      ? db
          .prepare('SELECT id, nombre, pais, zona_horaria AS zonaHoraria FROM zonas WHERE id = ?')
          .bind(quien.zonaId)
          .all<{ id: string; nombre: string; pais: string; zonaHoraria: string }>()
      : db
          .prepare(
            'SELECT id, nombre, pais, zona_horaria AS zonaHoraria FROM zonas ORDER BY activa DESC, nombre',
          )
          .all<{ id: string; nombre: string; pais: string; zonaHoraria: string }>(),
  ]);
  const salidos = avisos.results.filter((a) => a.estado === 'enviando' || a.estado === 'enviado');
  const cifras = await cifrasDe(
    db,
    salidos.map((a) => a.id),
  );
  const tz = new Map(zonas.results.map((z) => [z.id, z.zonaHoraria]));
  return c.json({
    avisos: avisos.results.map((a) => ({
      id: a.id,
      estado: a.estado,
      origen: a.origen,
      desde: desdeDeNovedad(a.clave_origen),
      ...textosDe(a),
      imagen: a.imagen_url,
      boton: a.boton,
      urgente: Number(a.urgente) === 1,
      pais: a.pais,
      zonaId: a.zona_id,
      versionOp: a.version_op,
      version: a.version,
      programadoPara: a.programado_para,
      programadoLocal:
        a.programado_para && (a.zona_horaria || tz.get(a.zona_id))
          ? utcAHoraCiudad(a.programado_para, a.zona_horaria || tz.get(a.zona_id) || '')
          : null,
      zonaHoraria: a.zona_horaria,
      creadoEn: a.creado_en,
      enviadoEn: a.enviado_en,
      terminadoEn: a.terminado_en,
      cifras: cifras.get(a.id) ?? null,
    })),
    zonas: zonas.results,
    paises: [...new Set(zonas.results.map((z) => z.pais).filter(Boolean))].sort(),
    botones: BOTONES_AVISO_GENERAL,
    tope: TOPE_AVISOS_GENERALES_DIA,
    umbralConfirmar: UMBRAL_CONFIRMAR_AVISO,
    soloSuCiudad: quien.tipo === 'gerente',
  });
}

async function alcance(c: C, quien: Quien) {
  const db = base(c);
  const q = z
    .object({
      pais: z.string().max(3).default(''),
      zona: z.string().max(64).default(''),
      versionOp: z.enum(['', 'menor', 'desde']).default(''),
      version: z.string().max(14).default(''),
    })
    .safeParse(c.req.query());
  if (!q.success) throw new ErrorDatos('Elige a quién va el aviso.', undefined, 400);
  const f = q.data;
  const version = f.versionOp && VERSION.test(f.version) ? f.version : '';
  return c.json(
    await alcanceAviso(db, {
      pais: quien.tipo === 'gerente' ? '' : f.zona ? '' : f.pais,
      zonaId: quien.tipo === 'gerente' ? quien.zonaId : f.zona,
      versionOp: version ? f.versionOp : '',
      version,
    }),
  );
}

async function crear(c: C, quien: Quien) {
  const db = base(c);
  const d = await revisarDatos(db, quien, await leerCuerpo(c, esquemaAviso));
  const id = nuevoId();
  await db
    .prepare(
      `INSERT INTO avisos_generales
         (id, origen, titulo_es, cuerpo_es, titulo_en, cuerpo_en, imagen_url, boton, urgente, pais,
          zona_id, version_op, version, creado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      quien.tipo === 'gerente' ? 'gerente' : 'panel',
      d.tituloEs.trim(),
      d.cuerpoEs.trim(),
      d.tituloEn.trim(),
      d.cuerpoEn.trim(),
      d.imagen,
      d.boton,
      d.urgente ? 1 : 0,
      d.pais,
      d.zonaId,
      d.versionOp ? d.versionOp : '',
      d.versionOp ? d.version : '',
      quien.tipo === 'gerente' ? `gerente:${quien.id}` : quien.id,
    )
    .run();
  return c.json({ id, estado: 'borrador' }, 201);
}

async function editar(c: C, quien: Quien) {
  const db = base(c);
  const a = await avisoDe(db, quien, c.req.param('id') ?? '');
  if (a.estado !== 'borrador')
    throw new ErrorDatos(
      'Solo se edita un borrador. Si está programado, cancélalo primero.',
      undefined,
      409,
    );
  const d = await revisarDatos(db, quien, await leerCuerpo(c, esquemaAviso));
  await db
    .prepare(
      `UPDATE avisos_generales SET titulo_es = ?, cuerpo_es = ?, titulo_en = ?, cuerpo_en = ?,
              imagen_url = ?, boton = ?, urgente = ?, pais = ?, zona_id = ?, version_op = ?, version = ?
        WHERE id = ? AND estado = 'borrador'`,
    )
    .bind(
      d.tituloEs.trim(),
      d.cuerpoEs.trim(),
      d.tituloEn.trim(),
      d.cuerpoEn.trim(),
      d.imagen,
      d.boton,
      d.urgente ? 1 : 0,
      d.pais,
      d.zonaId,
      d.versionOp ? d.versionOp : '',
      d.versionOp ? d.version : '',
      a.id,
    )
    .run();
  return c.json({ id: a.id, estado: 'borrador' });
}

async function descartar(c: C, quien: Quien) {
  const db = base(c);
  const a = await avisoDe(db, quien, c.req.param('id') ?? '');
  if (a.estado !== 'borrador')
    throw new ErrorDatos('Solo se descarta un borrador.', undefined, 409);
  await db
    .prepare(
      "UPDATE avisos_generales SET estado = 'descartado' WHERE id = ? AND estado = 'borrador'",
    )
    .bind(a.id)
    .run();
  return c.json({ ok: true });
}

async function cancelar(c: C, quien: Quien) {
  const db = base(c);
  const a = await avisoDe(db, quien, c.req.param('id') ?? '');
  const r = await db
    .prepare(
      "UPDATE avisos_generales SET estado = 'borrador', programado_para = NULL WHERE id = ? AND estado = 'programado'",
    )
    .bind(a.id)
    .run();
  if (!r.meta?.changes)
    throw new ErrorDatos('Ese aviso ya no está programado: ya salió o se canceló.', undefined, 409);
  return c.json({ id: a.id, estado: 'borrador' });
}

// C-COLAS-DE-TODOS-LOS-ESTADOS: el alcance que mira el equipo lo junta la entrada (cada base cuenta los
// suyos); el envío, que corre solo en la central, lee los conductores de cada estado encendido.
async function enviar(c: C, quien: Quien) {
  const db = base(c);
  const a = await avisoDe(db, quien, c.req.param('id') ?? '');
  if (a.estado !== 'borrador')
    throw new ErrorDatos('Ese aviso ya salió o está programado.', undefined, 409);
  const d = await leerCuerpo(c, esquemaEnvio);
  // Lo de un borrador del tren también pasa la revisión antes de salir.
  const problemas = revisarAvisoGeneral(textosDe(a));
  if (problemas.length) throw new ErrorDatos(problemas[0] ?? 'Revisa el aviso.', undefined, 422);
  const cuantos = await alcanceAviso(db, filtroDe(a), c.env);
  if (!cuantos.conductores)
    throw new ErrorDatos(
      'Ningún conductor cumple lo que elegiste. Revisa el país, la ciudad o la versión.',
      undefined,
      409,
    );
  if (d.confirmados !== cuantos.conductores)
    throw new ErrorDatos(
      `El número de conductores cambió: ahora son ${cuantos.conductores}. Revísalo y confirma otra vez.`,
      'confirmados',
      409,
    );
  const quienManda = quien.tipo === 'gerente' ? `gerente:${quien.id}` : quien.id;
  if (d.cuando) {
    const zonaHoraria =
      quien.tipo === 'gerente'
        ? quien.zonaHoraria
        : (await zonaHorariaDe(db, a.zona_id)) ||
          (d.zonaHoraria &&
          (await db
            .prepare('SELECT 1 AS si FROM zonas WHERE zona_horaria = ? LIMIT 1')
            .bind(d.zonaHoraria)
            .first())
            ? d.zonaHoraria
            : '');
    if (!zonaHoraria)
      throw new ErrorDatos('Elige en qué hora se programa el aviso.', 'zonaHoraria', 422);
    const utc = horaCiudadAUtc(d.cuando, zonaHoraria);
    if (!utc) throw new ErrorDatos('Escribe la fecha y la hora completas.', 'cuando', 422);
    const t = Date.parse(`${utc.replace(' ', 'T')}Z`);
    if (t < Date.now() + 60_000)
      throw new ErrorDatos(
        'Esa hora ya pasó en la ciudad. Elige una hora de más adelante o mándalo ahora.',
        'cuando',
        422,
      );
    if (t > Date.now() + 30 * 86_400_000)
      throw new ErrorDatos('Se puede programar hasta con 30 días.', 'cuando', 422);
    const r = await db
      .prepare(
        `UPDATE avisos_generales SET estado = 'programado', programado_para = ?, zona_horaria = ?,
                enviado_por = ? WHERE id = ? AND estado = 'borrador'`,
      )
      .bind(utc, zonaHoraria, quienManda, a.id)
      .run();
    if (!r.meta?.changes) throw new ErrorDatos('Ese aviso ya salió.', undefined, 409);
    return c.json({ estado: 'programado', programadoPara: utc, conductores: cuantos.conductores });
  }
  const anotados = await ponerASalir(db, a, quienManda, c.env);
  // La primera tanda sale ya; el resto la manda el reloj cada minuto (C-BASE-CARGA: con el mismo tope).
  await procesarAvisosGenerales(c.env, db, CONDUCTORES_POR_VUELTA).catch((e: unknown) =>
    console.error('avisos generales: la primera tanda no salió; sigue el reloj', e),
  );
  return c.json({ estado: 'enviando', conductores: anotados });
}

async function imagen(c: C) {
  if (!c.env.BUCKET)
    throw new ErrorDatos(
      'El almacén de fotos no está disponible en este momento. Intenta más tarde.',
      undefined,
      503,
    );
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.byteLength === 0) throw new ErrorDatos('No llegó ninguna imagen.', 'imagen', 400);
  if (bytes.byteLength > MAX_FOTO_BYTES)
    throw new ErrorDatos('La imagen pesa demasiado. El máximo es 3 MB.', 'imagen', 413);
  const tipo = tipoReal(bytes);
  if (!tipo) throw new ErrorDatos('Sube una imagen en JPG, PNG o WebP.', 'imagen', 415);
  const ext = tipo === 'image/png' ? 'png' : tipo === 'image/webp' ? 'webp' : 'jpg';
  const clave = `fotos/avisos/${nuevoId()}.${ext}`;
  await guardarFoto(c.env.BUCKET, clave, bytes, tipo, {
    cacheControl: 'public, max-age=31536000, immutable',
  });
  return c.json({ url: `/media/${clave}` }, 201);
}

// ───────────────────────────── El equipo ─────────────────────────────

const admin = (c: C): Quien => ({ tipo: 'admin', id: exigir(c, 'admin').id });

avisosGenerales.get('/admin/avisos-conductores', (c) => listar(c, admin(c)));
avisosGenerales.get('/admin/avisos-conductores/alcance', (c) => alcance(c, admin(c)));
avisosGenerales.post('/admin/avisos-conductores', (c) => crear(c, admin(c)));
avisosGenerales.post('/admin/avisos-conductores/imagen', limiteIntentos(30, 60_000), (c) => {
  admin(c);
  return imagen(c);
});
avisosGenerales.put('/admin/avisos-conductores/:id', (c) => editar(c, admin(c)));
avisosGenerales.post('/admin/avisos-conductores/:id/descartar', (c) => descartar(c, admin(c)));
avisosGenerales.post('/admin/avisos-conductores/:id/cancelar', (c) => cancelar(c, admin(c)));
avisosGenerales.post('/admin/avisos-conductores/:id/enviar', limiteIntentos(10, 60_000), (c) =>
  enviar(c, admin(c)),
);

// ───────────────────────────── El Gerente de Zona ─────────────────────────────

async function gerente(c: C): Promise<Quien> {
  const a = await exigirAgente(c);
  const db = base(c);
  await exigirPermisoGerente(db, a, PERMISO_AVISOS_CONDUCTORES);
  const z = await db
    .prepare('SELECT pais, zona_horaria FROM zonas WHERE id = ?')
    .bind(a.zona_id)
    .first<{ pais: string; zona_horaria: string }>();
  return {
    tipo: 'gerente',
    id: a.operador ? a.operador.id : a.id,
    zonaId: a.zona_id,
    pais: z?.pais ?? '',
    zonaHoraria: z?.zona_horaria ?? '',
  };
}

/**
 * C-LO-NUEVO-EN-TU-APP: «Lo nuevo en Divoox Driver», listo para copiar a su grupo. Para todo Gerente, sin
 * permiso aparte: solo lee y no manda nada.
 */
avisosGenerales.get('/agent/driver-news', async (c) => {
  const a = await exigirAgente(c);
  const z = await base(c)
    .prepare('SELECT pais FROM zonas WHERE id = ?')
    .bind(a.zona_id)
    .first<{ pais: string }>();
  const idioma = idiomaDeLaPeticion((n) => c.req.header(n));
  return c.json({ novedad: await loNuevoParaGerente(base(c), { pais: z?.pais ?? null, idioma }) });
});
avisosGenerales.get('/agent/driver-notices', async (c) => listar(c, await gerente(c)));
avisosGenerales.get('/agent/driver-notices/reach', async (c) => alcance(c, await gerente(c)));
avisosGenerales.post('/agent/driver-notices', async (c) => crear(c, await gerente(c)));
avisosGenerales.post('/agent/driver-notices/image', limiteIntentos(30, 60_000), async (c) => {
  await gerente(c);
  return imagen(c);
});
avisosGenerales.put('/agent/driver-notices/:id', async (c) => editar(c, await gerente(c)));
avisosGenerales.post('/agent/driver-notices/:id/discard', async (c) =>
  descartar(c, await gerente(c)),
);
avisosGenerales.post('/agent/driver-notices/:id/cancel', async (c) =>
  cancelar(c, await gerente(c)),
);
avisosGenerales.post('/agent/driver-notices/:id/send', limiteIntentos(10, 60_000), async (c) =>
  enviar(c, await gerente(c)),
);

// ───────────────────────────── El conductor ─────────────────────────────

/** Abrir un aviso (en «Avisos» o tocándolo en el celular): una escritura la primera vez. */
avisosGenerales.post('/repartidor/avisos-generales/:id/abierto', async (c) => {
  const u = exigir(c, 'repartidor');
  const id = c.req.param('id');
  if (!/^[A-Za-z0-9-]{1,64}$/.test(id))
    throw new ErrorDatos('Ese aviso no existe.', undefined, 404);
  return c.json({ ok: true, anotado: (await marcarAvisoAbierto(base(c), id, u.id)) > 0 });
});

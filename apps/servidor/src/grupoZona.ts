import { Hono } from 'hono';
import { z } from 'zod';
import { normalizarGrupoWhatsapp } from '@tumbite/compartido';
import type { Env } from './env';
import { gerenteOficialDe } from './equipoAutomatico';
import { type Variables, base, exigir } from './sesion';
import { ErrorDatos, leerCuerpo } from './validar';
import { SQL_CUENTA_INTERNA } from './whatsappFalta';

/**
 * C-BIENVENIDA-GRUPO-ZONA (9 dic 2026, orden de Richard por Gerencia para el arranque de Valencia,
 * Maracay y El Vigía) — todos los países.
 *
 * - Cada zona tiene UN enlace al grupo de WhatsApp de la zona, donde el Gerente de Zona le explica a
 *   la gente cómo empezar. Lo carga el Gerente en su panel («Datos para mi equipo», casilla «Grupo de
 *   WhatsApp de la zona») o el superadmin en la ficha de la zona. Gana el último que se guardó.
 * - Al terminar el registro, el conductor (Divoox Driver) y el cliente (la app Divoox y la web) ven UNA
 *   SOLA VEZ la ventana de bienvenida con «Entrar al grupo». Si su zona no tiene enlace, la ventana no
 *   sale. Después queda siempre a mano como «Grupo de tu zona».
 * - Lo decide el servidor (`GET /datos/cuentas/grupo-zona`), nunca la app: así la vez única vale en
 *   todos los aparatos y la web.
 */
export const grupoZona = new Hono<{ Bindings: Env; Variables: Variables }>();

/** Cuántos días después de crear la cuenta todavía se le muestra la bienvenida (arranque en frío). */
export const DIAS_BIENVENIDA_GRUPO = 30;

export const ERROR_GRUPO_ZONA =
  'Ese enlace abre un chat, no un grupo. Pega el enlace de invitación del grupo (empieza con chat.whatsapp.com).';

/**
 * C-GRUPO-SOLO-CONDUCTORES (14 dic 2026, emergencia por orden de Richard): los grupos de las zonas son
 * de conductores y gerentes. Los clientes estaban entrando porque la app Divoox y su web también
 * mostraban «Entrar al grupo». El enlace se le da SOLO a una cuenta de conductor y nunca a una petición
 * de la app o la web de clientes (cabecera `x-tumbite-app: cliente/…`), aunque la cuenta sea la misma.
 */
const ROLES_BIENVENIDA = new Set(['repartidor']);
/** El público del grupo que ya existía (tabla `zona_grupo_whatsapp`). */
export const PUBLICO_GRUPO_CONDUCTORES = 'conductores';
/** ¿La petición viene de la app o la web de clientes? */
export const esAppDeClientes = (app: string | null | undefined) =>
  /^cliente\//i.test(String(app ?? '').trim());

/**
 * C-GRUPOS-POR-PUBLICO (14 dic 2026, orden de Richard): cada ciudad tiene TRES grupos separados, que
 * carga el Gerente de Zona (o el equipo):
 * - `conductores`: solo Divoox Driver (el de siempre, en `zona_grupo_whatsapp`).
 * - `clientes`: solo la app Divoox y su web; ahí el Gerente atiende las preguntas de los clientes.
 * - `comercios`: solo Divoox Merchant y el panel del comercio.
 * Cada enlace le llega SOLO a su público, y eso lo decide aquí el servidor. Si la zona no cargó un
 * grupo, ese público no ve nada: nunca se muestra el de otro público como respaldo.
 */
export const PUBLICOS_GRUPO = ['conductores', 'clientes', 'comercios'] as const;
export type PublicoGrupo = (typeof PUBLICOS_GRUPO)[number];

/**
 * El público de una petición: primero la app que llama (`x-tumbite-app`: cliente/…, repartidor/…,
 * restaurante/…); sin cabecera (el panel web), el papel de la sesión. Nada más da un grupo.
 */
export function publicoDePeticion(
  app: string | null | undefined,
  rolSesion: string | undefined,
): PublicoGrupo | null {
  const a = String(app ?? '')
    .trim()
    .toLowerCase();
  if (a.startsWith('cliente/')) return 'clientes';
  if (a.startsWith('repartidor/')) return 'conductores';
  if (a.startsWith('restaurante/')) return 'comercios';
  if (a) return null;
  if (rolSesion === 'repartidor') return 'conductores';
  if (rolSesion === 'restaurante') return 'comercios';
  if (rolSesion === 'cliente') return 'clientes';
  return null;
}

/** «El Vigía (casco urbano)» → «El Vigía»; «Valencia, Naguanagua…» → «Valencia». */
export function ciudadDeZona(nombre: string): string {
  const sinParentesis = nombre.replace(/\s*\(.*\)\s*$/, '').trim();
  return (sinParentesis.split(',')[0] ?? sinParentesis).trim() || nombre;
}

/** El Gerente de la zona: el único activo o, si hay varios, el oficial. */
export async function gerenteDeLaZona(db: D1Database, zonaId: string): Promise<string | null> {
  const { results } = await db
    .prepare('SELECT usuario_id FROM gerentes_zona WHERE zona_id = ? AND fin_en IS NULL LIMIT 20')
    .bind(zonaId)
    .all<{ usuario_id: string }>();
  if (results.length === 1) return results[0]?.usuario_id ?? null;
  if (!results.length) return null;
  const oficial = await gerenteOficialDe(db, zonaId);
  return results.some((r) => r.usuario_id === oficial) ? oficial : null;
}

export type GrupoDeZona = {
  url: string;
  /** C-GRUPO-SOPORTE-ZONA: el nombre que ve la gente; vacío = «Grupo de tu zona». */
  nombre: string;
  /** El mismo nombre en inglés (vacío = se usa el de español). */
  nombreEn: string;
  /** Quién lo cargó: el Gerente de Zona o el equipo de Divoox. */
  fuente: 'gerente' | 'equipo';
  actualizadoEn: string | null;
};

/**
 * El enlace del grupo de una zona. Lo guardado para la zona manda; si la zona todavía no tiene fila
 * (datos de antes del 9 dic), vale el grupo que el Gerente de la zona ya cargó en «Datos para mi equipo».
 */
export async function grupoDeZona(
  db: D1Database,
  zonaId: string | null,
): Promise<GrupoDeZona | null> {
  if (!zonaId) return null;
  const fila = await db
    .prepare(
      'SELECT grupo_url, nombre, nombre_en, fuente, actualizado_en, publico FROM zona_grupo_whatsapp WHERE zona_id = ?',
    )
    .bind(zonaId)
    .first<{
      grupo_url: string | null;
      nombre: string | null;
      nombre_en: string | null;
      fuente: string;
      actualizado_en: string | null;
      publico: string | null;
    }>();
  if (fila) {
    // C-GRUPO-SOLO-CONDUCTORES: un grupo que no sea de conductores no sale por aquí.
    if ((fila.publico ?? PUBLICO_GRUPO_CONDUCTORES) !== PUBLICO_GRUPO_CONDUCTORES) return null;
    const url = normalizarGrupoWhatsapp(fila.grupo_url);
    return url
      ? {
          url,
          nombre: String(fila.nombre ?? '').trim(),
          nombreEn: String(fila.nombre_en ?? '').trim(),
          fuente: fila.fuente === 'gerente' ? 'gerente' : 'equipo',
          actualizadoEn: fila.actualizado_en,
        }
      : null;
  }
  const gerente = await gerenteDeLaZona(db, zonaId);
  if (!gerente) return null;
  const c = await db
    .prepare('SELECT grupo_url, actualizado_en FROM gerente_contacto WHERE usuario_id = ?')
    .bind(gerente)
    .first<{ grupo_url: string | null; actualizado_en: string | null }>();
  const url = normalizarGrupoWhatsapp(c?.grupo_url);
  return url
    ? { url, nombre: '', nombreEn: '', fuente: 'gerente', actualizadoEn: c?.actualizado_en ?? null }
    : null;
}

/**
 * Guarda (o quita, con `url` null) el enlace del grupo de una zona. Una sola fila por zona: gana el
 * último que guardó. `nombre` sin dar (el Gerente desde «Datos para mi equipo») deja el que tenía.
 */
export function sentenciaGrupoZona(
  db: D1Database,
  zonaId: string,
  url: string | null,
  fuente: 'gerente' | 'equipo',
  quien: string,
  nombre?: { es: string; en: string },
) {
  return db
    .prepare(
      `INSERT INTO zona_grupo_whatsapp (zona_id, grupo_url, fuente, cargado_por, actualizado_en, nombre, nombre_en)
       VALUES (?1, ?2, ?3, ?4, datetime('now'), COALESCE(?5, ''), COALESCE(?6, ''))
       ON CONFLICT (zona_id) DO UPDATE SET grupo_url = excluded.grupo_url, fuente = excluded.fuente,
         cargado_por = excluded.cargado_por, actualizado_en = excluded.actualizado_en,
         nombre = CASE WHEN ?5 IS NULL THEN zona_grupo_whatsapp.nombre ELSE excluded.nombre END,
         nombre_en = CASE WHEN ?6 IS NULL THEN zona_grupo_whatsapp.nombre_en ELSE excluded.nombre_en END`,
    )
    .bind(zonaId, url, fuente, quien, nombre?.es ?? null, nombre?.en ?? null);
}

/** C-GRUPOS-POR-PUBLICO: el grupo de una zona para un público. Sin respaldo de otro público. */
export async function grupoPublicoDeZona(
  db: D1Database,
  zonaId: string | null,
  publico: PublicoGrupo,
): Promise<GrupoDeZona | null> {
  if (!zonaId) return null;
  if (publico === 'conductores') return grupoDeZona(db, zonaId);
  const fila = await db
    .prepare(
      `SELECT grupo_url, nombre, nombre_en, fuente, actualizado_en FROM zona_grupos_publico
        WHERE zona_id = ? AND publico = ?`,
    )
    .bind(zonaId, publico)
    .first<{
      grupo_url: string | null;
      nombre: string | null;
      nombre_en: string | null;
      fuente: string;
      actualizado_en: string | null;
    }>();
  const url = normalizarGrupoWhatsapp(fila?.grupo_url);
  if (!fila || !url) return null;
  return {
    url,
    nombre: String(fila.nombre ?? '').trim(),
    nombreEn: String(fila.nombre_en ?? '').trim(),
    fuente: fila.fuente === 'gerente' ? 'gerente' : 'equipo',
    actualizadoEn: fila.actualizado_en,
  };
}

/** Los tres grupos de una zona (paneles del Gerente y del equipo). */
export async function gruposDeZona(db: D1Database, zonaId: string) {
  const [conductores, clientes, comercios] = await Promise.all(
    PUBLICOS_GRUPO.map((p) => grupoPublicoDeZona(db, zonaId, p)),
  );
  return {
    conductores: conductores ?? null,
    clientes: clientes ?? null,
    comercios: comercios ?? null,
  };
}

/** Guarda (o quita, con `url` null) el grupo de un público en una zona. */
export function sentenciaGrupoPublico(
  db: D1Database,
  zonaId: string,
  publico: PublicoGrupo,
  url: string | null,
  fuente: 'gerente' | 'equipo',
  quien: string,
  nombre?: { es: string; en: string },
) {
  if (publico === 'conductores') return sentenciaGrupoZona(db, zonaId, url, fuente, quien, nombre);
  return db
    .prepare(
      `INSERT INTO zona_grupos_publico (zona_id, publico, grupo_url, fuente, cargado_por, actualizado_en, nombre, nombre_en)
       VALUES (?1, ?2, ?3, ?4, ?5, datetime('now'), COALESCE(?6, ''), COALESCE(?7, ''))
       ON CONFLICT (zona_id, publico) DO UPDATE SET grupo_url = excluded.grupo_url, fuente = excluded.fuente,
         cargado_por = excluded.cargado_por, actualizado_en = excluded.actualizado_en,
         nombre = CASE WHEN ?6 IS NULL THEN zona_grupos_publico.nombre ELSE excluded.nombre END,
         nombre_en = CASE WHEN ?7 IS NULL THEN zona_grupos_publico.nombre_en ELSE excluded.nombre_en END`,
    )
    .bind(zonaId, publico, url, fuente, quien, nombre?.es ?? null, nombre?.en ?? null);
}

/** Lee un enlace escrito: vacío = quitarlo; un enlace que no es de grupo = 400 con su motivo. */
export function leerEnlaceGrupo(texto: string | null | undefined, campo = 'grupoUrl') {
  const t = String(texto ?? '').trim();
  if (!t) return null;
  const url = normalizarGrupoWhatsapp(t);
  if (!url) throw new ErrorDatos(ERROR_GRUPO_ZONA, campo, 400);
  return url;
}

type Cuenta = {
  rol: string;
  zona_cuenta: string | null;
  zona_conductor: string | null;
  zona_comercio: string | null;
  nueva: number;
  interna: number;
  visto: string | null;
  visto_publico: string | null;
  es_gerente: number;
};

/** Lo que la app necesita para la ventana y para «Grupo de tu zona». Solo lee. */
export async function grupoDeLaCuenta(
  db: D1Database,
  usuarioId: string,
  /** La app que llama y el papel de la sesión (con la cuenta única, la misma persona entra a varias). */
  peticion: { app?: string | null; rolSesion?: string } = {},
) {
  const vacio = {
    publico: null as PublicoGrupo | null,
    zona: null as { id: string; ciudad: string } | null,
    grupoUrl: null as string | null,
    grupoNombre: null as string | null,
    grupoNombreEn: null as string | null,
    bienvenida: false,
  };
  // Sin app ni papel (pruebas viejas, llamadas internas): el papel guardado de la cuenta decide abajo.
  const publico =
    peticion.app === undefined && peticion.rolSesion === undefined
      ? undefined
      : publicoDePeticion(peticion.app, peticion.rolSesion);
  if (publico === null) return vacio;
  const c = await db
    .prepare(
      `SELECT u.rol, u.zona_id AS zona_cuenta, r.zona_id AS zona_conductor,
              (SELECT x.zona_id FROM restaurantes x WHERE x.dueno_id = u.id
               UNION ALL
               SELECT x.zona_id FROM miembros_restaurante m JOIN restaurantes x ON x.id = m.restaurante_id
                WHERE m.usuario_id = u.id LIMIT 1) AS zona_comercio,
              u.creado_en > datetime('now', ?) AS nueva,
              ${SQL_CUENTA_INTERNA('u')} AS interna,
              (SELECT visto_en FROM bienvenida_grupo_vista v WHERE v.usuario_id = u.id) AS visto,
              (SELECT visto_en FROM bienvenida_grupo_publico_vista v
                WHERE v.usuario_id = u.id AND v.publico = ?) AS visto_publico,
              EXISTS (SELECT 1 FROM gerentes_zona g WHERE g.usuario_id = u.id AND g.fin_en IS NULL) AS es_gerente
         FROM usuarios u
         LEFT JOIN repartidores r ON r.usuario_id = u.id
        WHERE u.id = ?`,
    )
    .bind(`-${DIAS_BIENVENIDA_GRUPO} days`, publico ?? '', usuarioId)
    .first<Cuenta>();
  if (!c) return vacio;
  const quien: PublicoGrupo | null =
    publico ??
    (c.rol === 'repartidor'
      ? 'conductores'
      : c.rol === 'restaurante'
        ? 'comercios'
        : c.rol === 'cliente'
          ? 'clientes'
          : null);
  if (!quien) return vacio;
  // C-GRUPO-SOLO-CONDUCTORES: el grupo de conductores solo para una cuenta de conductor.
  if (quien === 'conductores' && !ROLES_BIENVENIDA.has(c.rol)) return vacio;
  const zonaId =
    quien === 'conductores'
      ? (c.zona_conductor ?? c.zona_cuenta)
      : quien === 'comercios'
        ? c.zona_comercio
        : c.zona_cuenta;
  if (!zonaId) return { ...vacio, publico: quien };
  const zonaNombre = await db
    .prepare('SELECT nombre FROM zonas WHERE id = ?')
    .bind(zonaId)
    .first<{ nombre: string }>();
  if (!zonaNombre) return { ...vacio, publico: quien };
  const zona = { id: zonaId, ciudad: ciudadDeZona(zonaNombre.nombre) };
  const grupo = await grupoPublicoDeZona(db, zonaId, quien);
  if (!grupo) return { ...vacio, publico: quien, zona };
  const visto = quien === 'conductores' ? c.visto : c.visto_publico;
  // Conductores: solo la cuenta recién creada (arranque en frío). Clientes y comercios: una vez a
  // cada uno, aunque la cuenta sea vieja (el grupo es nuevo para todos). Nunca al propio Gerente ni a
  // las cuentas internas.
  const aTiempo = quien !== 'conductores' || Number(c.nueva) === 1;
  return {
    publico: quien,
    zona,
    grupoUrl: grupo.url,
    // C-GRUPO-SOPORTE-ZONA: el nombre del grupo (null = los textos de siempre).
    grupoNombre: grupo.nombre || null,
    grupoNombreEn: grupo.nombreEn || grupo.nombre || null,
    bienvenida: aTiempo && !visto && Number(c.es_gerente) !== 1 && Number(c.interna) !== 1,
  };
}

grupoZona.get('/cuentas/grupo-zona', async (c) => {
  const u = exigir(c);
  return c.json(
    await grupoDeLaCuenta(base(c), u.id, { app: c.req.header('x-tumbite-app'), rolSesion: u.rol }),
  );
});

/** La persona ya vio la bienvenida (entró al grupo o tocó «Ahora no»): no vuelve a salir. */
grupoZona.post('/cuentas/grupo-zona/vista', async (c) => {
  const u = exigir(c);
  const db = base(c);
  // C-GRUPOS-POR-PUBLICO: se marca vista la bienvenida del grupo que esta app muestra.
  const g = await grupoDeLaCuenta(db, u.id, {
    app: c.req.header('x-tumbite-app'),
    rolSesion: u.rol,
  });
  if (g.publico === 'clientes' || g.publico === 'comercios')
    await db
      .prepare(
        `INSERT INTO bienvenida_grupo_publico_vista (usuario_id, publico, zona_id, visto_en)
         VALUES (?, ?, ?, datetime('now')) ON CONFLICT (usuario_id, publico) DO NOTHING`,
      )
      .bind(u.id, g.publico, g.zona?.id ?? null)
      .run();
  else if (g.publico === 'conductores')
    await db
      .prepare(
        `INSERT INTO bienvenida_grupo_vista (usuario_id, zona_id, visto_en) VALUES (?, ?, datetime('now'))
         ON CONFLICT (usuario_id) DO NOTHING`,
      )
      .bind(u.id, g.zona?.id ?? null)
      .run();
  return c.json({ ok: true });
});

// ── El superadmin, por zona ─────────────────────────────────────────────────────────────────────

const existeZona = (db: D1Database, id: string) =>
  db
    .prepare('SELECT id, nombre FROM zonas WHERE id = ?')
    .bind(id)
    .first<{ id: string; nombre: string }>();

async function respuestaAdmin(db: D1Database, zonaId: string) {
  const [grupos, gerente] = await Promise.all([
    gruposDeZona(db, zonaId),
    gerenteDeLaZona(db, zonaId),
  ]);
  const grupo = grupos.conductores;
  const nombre = gerente
    ? await db
        .prepare('SELECT nombre FROM usuarios WHERE id = ?')
        .bind(gerente)
        .first<{ nombre: string }>()
    : null;
  return { grupo, grupos, gerente: nombre?.nombre ?? null };
}

grupoZona.get('/admin/zonas/:id/grupo-whatsapp', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const id = c.req.param('id');
  if (!(await existeZona(db, id))) throw new ErrorDatos('Esa zona no existe.', undefined, 404);
  return c.json(await respuestaAdmin(db, id));
});

grupoZona.put('/admin/zonas/:id/grupo-whatsapp', async (c) => {
  const yo = exigir(c, 'admin');
  const db = base(c);
  const id = c.req.param('id');
  if (!(await existeZona(db, id))) throw new ErrorDatos('Esa zona no existe.', undefined, 404);
  const d = await leerCuerpo(
    c,
    z.object({
      grupoUrl: z.string().trim().max(300).nullish(),
      // C-GRUPO-SOPORTE-ZONA: sin dar, se quedan los que tenía; vacíos los quitan.
      nombre: z.string().trim().max(80).optional(),
      nombreEn: z.string().trim().max(80).optional(),
      // C-GRUPOS-POR-PUBLICO: sin dar, el de conductores (como siempre).
      publico: z.enum(PUBLICOS_GRUPO).optional(),
    }),
  );
  const url = leerEnlaceGrupo(d.grupoUrl);
  const nombre =
    d.nombre === undefined && d.nombreEn === undefined
      ? undefined
      : { es: d.nombre ?? '', en: d.nombreEn ?? '' };
  await sentenciaGrupoPublico(
    db,
    id,
    d.publico ?? 'conductores',
    url,
    'equipo',
    yo.id,
    nombre,
  ).run();
  return c.json(await respuestaAdmin(db, id));
});

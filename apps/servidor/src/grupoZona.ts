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
/** El único público de los grupos de hoy. */
export const PUBLICO_GRUPO_CONDUCTORES = 'conductores';
/** ¿La petición viene de la app o la web de clientes? */
export const esAppDeClientes = (app: string | null | undefined) =>
  /^cliente\//i.test(String(app ?? '').trim());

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
  zona: string | null;
  zona_nombre: string | null;
  nueva: number;
  interna: number;
  visto: string | null;
  es_gerente: number;
};

/** Lo que la app necesita para la ventana y para «Grupo de tu zona». Solo lee. */
export async function grupoDeLaCuenta(
  db: D1Database,
  usuarioId: string,
  /** El papel de la sesión (con la cuenta única, la misma persona entra como cliente o conductor). */
  peticion: { app?: string | null; rolSesion?: string } = {},
) {
  const c = await db
    .prepare(
      `SELECT u.rol, COALESCE(r.zona_id, u.zona_id) AS zona, z.nombre AS zona_nombre,
              u.creado_en > datetime('now', ?) AS nueva,
              ${SQL_CUENTA_INTERNA('u')} AS interna,
              (SELECT visto_en FROM bienvenida_grupo_vista v WHERE v.usuario_id = u.id) AS visto,
              EXISTS (SELECT 1 FROM gerentes_zona g WHERE g.usuario_id = u.id AND g.fin_en IS NULL) AS es_gerente
         FROM usuarios u
         LEFT JOIN repartidores r ON r.usuario_id = u.id
         LEFT JOIN zonas z ON z.id = COALESCE(r.zona_id, u.zona_id)
        WHERE u.id = ?`,
    )
    .bind(`-${DIAS_BIENVENIDA_GRUPO} days`, usuarioId)
    .first<Cuenta>();
  const vacio = {
    zona: null,
    grupoUrl: null,
    grupoNombre: null,
    grupoNombreEn: null,
    bienvenida: false,
  } as const;
  if (esAppDeClientes(peticion.app)) return vacio;
  if (peticion.rolSesion !== undefined && !ROLES_BIENVENIDA.has(peticion.rolSesion)) return vacio;
  if (!c?.zona || !c.zona_nombre || !ROLES_BIENVENIDA.has(c.rol)) return vacio;
  const grupo = await grupoDeZona(db, c.zona);
  if (!grupo) return { ...vacio, zona: { id: c.zona, ciudad: ciudadDeZona(c.zona_nombre) } };
  return {
    zona: { id: c.zona, ciudad: ciudadDeZona(c.zona_nombre) },
    grupoUrl: grupo.url,
    // C-GRUPO-SOPORTE-ZONA: el nombre del grupo (null = los textos de siempre).
    grupoNombre: grupo.nombre || null,
    grupoNombreEn: grupo.nombreEn || grupo.nombre || null,
    // Una sola vez, a la cuenta recién creada; nunca al propio Gerente ni a las cuentas internas.
    bienvenida:
      Number(c.nueva) === 1 && !c.visto && Number(c.es_gerente) !== 1 && Number(c.interna) !== 1,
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
  const zona = await db
    .prepare(
      `SELECT COALESCE(r.zona_id, u.zona_id) AS zona FROM usuarios u
         LEFT JOIN repartidores r ON r.usuario_id = u.id WHERE u.id = ?`,
    )
    .bind(u.id)
    .first<{ zona: string | null }>();
  await db
    .prepare(
      `INSERT INTO bienvenida_grupo_vista (usuario_id, zona_id, visto_en) VALUES (?, ?, datetime('now'))
       ON CONFLICT (usuario_id) DO NOTHING`,
    )
    .bind(u.id, zona?.zona ?? null)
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
  const [grupo, gerente] = await Promise.all([
    grupoDeZona(db, zonaId),
    gerenteDeLaZona(db, zonaId),
  ]);
  const nombre = gerente
    ? await db
        .prepare('SELECT nombre FROM usuarios WHERE id = ?')
        .bind(gerente)
        .first<{ nombre: string }>()
    : null;
  return { grupo, gerente: nombre?.nombre ?? null };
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
    }),
  );
  const url = leerEnlaceGrupo(d.grupoUrl);
  const nombre =
    d.nombre === undefined && d.nombreEn === undefined
      ? undefined
      : { es: d.nombre ?? '', en: d.nombreEn ?? '' };
  await sentenciaGrupoZona(db, id, url, 'equipo', yo.id, nombre).run();
  return c.json(await respuestaAdmin(db, id));
});

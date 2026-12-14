import { Hono } from 'hono';
import { z } from 'zod';
import {
  APPS_CON_VERSION,
  type AppConVersion,
  type VersionesTienda,
  nombreApp,
  partesVersion,
  playDeApp,
  textosAvisoVersion,
  versionMayor,
  versionMenor,
} from '@tumbite/compartido';
import type { Env } from '../env';
import { type MensajeAviso, enviarALosTelefonos } from '../notificaciones';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { minimosDe } from '../versionApp';

/**
 * C-AVISO-ACTUALIZAR (6 dic 2026, orden de Richard por Gerencia). La última versión aprobada en la
 * tienda y la mínima que sigue sirviendo, por app:
 *  - GET /datos/version-app/<app> (público): lo que leen las tres apps al abrirse;
 *  - GET/PUT /datos/admin/versiones-app: lo pone el equipo en Configuración cuando la tienda aprueba;
 *  - la tarea del reloj «aviso_version»: un aviso al celular por versión nueva, solo a los teléfonos
 *    con una versión más vieja, en su idioma («Hay una versión nueva de Divoox Driver…»).
 * La mínima también puede venir de la variable APP_VERSION_MINIMA (la que ya corta con 426): manda
 * la más nueva de las dos.
 */
export const versionesApp = new Hono<{ Bindings: Env; Variables: Variables }>();

/**
 * La ficha de cada app en el App Store. Comprobado el 6 dic 2026: ninguna responde todavía en la
 * tienda pública (404), así que va vacía y en iPhone no se avisa (no hay a dónde mandar). El día que
 * Apple apruebe una, se pone aquí su enlace (apps.apple.com/app/id<ascAppId de su eas.json>).
 */
function appStoreDe(app: AppConVersion): string | null {
  switch (app) {
    case 'cliente':
    case 'repartidor':
    case 'restaurante':
      return null;
  }
}

type FilaVersion = { app: AppConVersion; ultima: string | null; minima: string | null };

export async function versionesDe(
  db: D1Database,
  env: Pick<Env, 'APP_VERSION_MINIMA'>,
  app: AppConVersion,
): Promise<VersionesTienda> {
  const f = await db
    .prepare('SELECT ultima, minima FROM versiones_app WHERE app = ?')
    .bind(app)
    .first<{ ultima: string | null; minima: string | null }>();
  const variable = minimosDe(env.APP_VERSION_MINIMA);
  const deVariable = variable.get(app) ?? variable.get('*');
  const minima = versionMayor(f?.minima ?? null, deVariable ? deVariable.join('.') : null);
  return {
    ultima: f?.ultima ?? null,
    minima,
    tienda: { android: playDeApp(app), ios: appStoreDe(app) },
  };
}

const esApp = (x: string): x is AppConVersion =>
  (APPS_CON_VERSION as readonly string[]).includes(x);

versionesApp.get('/version-app/:app', async (c) => {
  const app = c.req.param('app');
  if (!esApp(app)) throw new ErrorDatos('Esa app no existe.', 'app', 404);
  c.header('cache-control', 'public, max-age=300');
  return c.json(await versionesDe(base(c), c.env, app));
});

versionesApp.get('/admin/versiones-app', async (c) => {
  exigir(c, 'admin');
  const { results } = await base(c)
    .prepare(
      'SELECT app, ultima, minima, actualizado_en AS actualizado FROM versiones_app ORDER BY app',
    )
    .all<FilaVersion & { actualizado: string }>();
  return c.json({
    apps: APPS_CON_VERSION.map((app) => ({
      app,
      nombre: nombreApp(app),
      ultima: results.find((r) => r.app === app)?.ultima ?? null,
      minima: results.find((r) => r.app === app)?.minima ?? null,
      actualizado: results.find((r) => r.app === app)?.actualizado ?? null,
    })),
  });
});

const VERSION = z
  .string()
  .trim()
  .regex(/^\d+\.\d+\.\d+$/, 'Escribe la versión con tres números, como 0.1.52.')
  .nullable();

versionesApp.put('/admin/versiones-app', async (c) => {
  const admin = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      app: z.enum(['cliente', 'repartidor', 'restaurante']),
      ultima: VERSION,
      minima: VERSION,
    }),
  );
  if (d.minima && !d.ultima)
    throw new ErrorDatos('Pon primero la última versión aprobada en la tienda.', 'ultima', 400);
  if (d.minima && d.ultima && versionMenor(d.ultima, d.minima))
    throw new ErrorDatos(
      'La versión mínima no puede ser más nueva que la última aprobada en la tienda.',
      'minima',
      400,
    );
  await base(c)
    .prepare(
      `INSERT INTO versiones_app (app, ultima, minima, actualizado_por) VALUES (?, ?, ?, ?)
       ON CONFLICT(app) DO UPDATE SET ultima = excluded.ultima, minima = excluded.minima,
         actualizado_por = excluded.actualizado_por, actualizado_en = datetime('now')`,
    )
    .bind(d.app, d.ultima, d.minima, admin.id)
    .run();
  return c.json({ ok: true });
});

/** La versión de app.json: la que mandaban las apps sin decir su compilación. */
export const VERSION_SIN_COMPILACION = '0.1.0';

/** Cuántos teléfonos revisa como mucho cada vuelta, por app (un lote de Expo). */
export const LOTE_AVISO_VERSION = 100;

/**
 * Un aviso por versión nueva, solo a los teléfonos con una versión más vieja. Cada teléfono
 * revisado queda marcado con la versión (aunque ya estuviera al día), así no se vuelve a leer.
 * Si Expo no contestó nada, no se marca y la vuelta siguiente lo intenta otra vez.
 */
/**
 * C-AVISO-ACTUALIZAR (14 dic 2026, orden de Richard por Gerencia) — todos los países. Nadie ponía a
 * mano la última versión aprobada (las tres apps estaban sin ella en producción) y el aviso «Hay una
 * versión nueva» nunca salía. Ahora el reloj la lee de la ficha pública de Google Play, que solo sirve
 * lo que Google aprobó. Solo la sube (nunca la baja ni la borra) y solo escribe si cambió. Si la ficha
 * no contesta o no se entiende, no toca nada. La mínima sigue siendo a mano.
 */
export function versionDeLaFicha(html: string): string | null {
  const m = /\[\[\["(\d+\.\d+\.\d+)"\]\]/.exec(html);
  return m?.[1] ?? null;
}

export async function aprenderVersionTienda(
  db: D1Database,
  leer: (url: string) => Promise<string | null> = leerFicha,
): Promise<number> {
  const { results } = await db
    .prepare('SELECT app, ultima FROM versiones_app')
    .all<{ app: AppConVersion; ultima: string | null }>();
  const guardada = new Map(results.map((r) => [r.app, r.ultima]));
  let cambios = 0;
  for (const app of APPS_CON_VERSION) {
    const html = await leer(`${playDeApp(app)}&hl=en`).catch(() => null);
    const v = html ? versionDeLaFicha(html) : null;
    if (!v || !partesVersion(v)) continue;
    const antes = guardada.get(app) ?? null;
    if (antes && !versionMenor(antes, v)) continue;
    await db
      .prepare(
        `INSERT INTO versiones_app (app, ultima, actualizado_por) VALUES (?, ?, NULL)
         ON CONFLICT(app) DO UPDATE SET ultima = excluded.ultima, actualizado_por = NULL,
           actualizado_en = datetime('now')`,
      )
      .bind(app, v)
      .run();
    cambios++;
  }
  return cambios;
}

async function leerFicha(url: string): Promise<string | null> {
  const r = await fetch(url, {
    headers: { 'user-agent': 'Mozilla/5.0 (compatible; Divoox)', 'accept-language': 'en' },
    signal: AbortSignal.timeout(8000),
  });
  return r.ok ? r.text() : null;
}

export async function avisarVersionNueva(env: Env, db: D1Database) {
  const { results: filas } = await db
    .prepare('SELECT app, ultima FROM versiones_app WHERE ultima IS NOT NULL')
    .all<{ app: AppConVersion; ultima: string }>();
  let enviados = 0;
  for (const { app, ultima } of filas) {
    if (!partesVersion(ultima)) continue;
    const { results: telefonos } = await db
      .prepare(
        `SELECT token, version, idioma FROM dispositivos
         WHERE app = ? AND activo = 1 AND version IS NOT NULL
           AND (aviso_version IS NULL OR aviso_version <> ?)
         LIMIT ${LOTE_AVISO_VERSION}`,
      )
      .bind(app, ultima)
      .all<{ token: string; version: string; idioma: string | null }>();
    if (!telefonos.length) continue;
    // «0.1.0» es la de app.json que mandan las apps de antes del 14 dic (no saben su compilación): no
    // se sabe si van atrás, así que no se les avisa al celular (la tarjeta de la app sí les sale).
    const viejos = telefonos.filter(
      (t) => t.version !== VERSION_SIN_COMPILACION && versionMenor(t.version, ultima),
    );
    const mensajes: MensajeAviso[] = viejos.map((t) => {
      const tx = textosAvisoVersion(t.idioma === 'en' ? 'en' : 'es');
      return {
        to: t.token,
        title: tx.tituloNueva(nombreApp(app)),
        body: tx.aviso(nombreApp(app)),
        data: { tipo: 'actualizar', url: playDeApp(app) },
      };
    });
    const r = await enviarALosTelefonos(env, mensajes);
    if (mensajes.length && r.ok === 0 && r.fallos > 0) continue;
    enviados += r.ok;
    const marcar = telefonos.map((t) =>
      db.prepare('UPDATE dispositivos SET aviso_version = ? WHERE token = ?').bind(ultima, t.token),
    );
    const apagar = r.noRegistrados.map((token) =>
      db.prepare('UPDATE dispositivos SET activo = 0 WHERE token = ?').bind(token),
    );
    await db.batch([...marcar, ...apagar]);
  }
  return enviados;
}

export const TAREA_AVISO_VERSION = {
  nombre: 'aviso_version',
  critica: false,
  cada: 'media_hora' as const,
  // Hasta un lote por app: marcar los 100 teléfonos revisados de cada una (más la versión de la tienda
  // de cada app, solo cuando cambia).
  escriturasEsperadas: (LOTE_AVISO_VERSION + 1) * APPS_CON_VERSION.length,
  // Primero aprende la versión aprobada de la ficha de Google Play; después avisa.
  correr: async (env: Env, db: D1Database) => {
    await aprenderVersionTienda(db).catch(() => 0);
    return avisarVersionNueva(env, db);
  },
};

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
import { type MensajeAviso, bajaDelRegistro, enviarALosTelefonos } from '../notificaciones';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { minimoParaPlataforma, minimosDe, plataformaDeCabeceraApp } from '../versionApp';
import { trabajoEnCurso } from '../appVieja';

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

/**
 * C-VERSION-MINIMA-POR-PLATAFORMA (17 dic 2026): lo que sirve para ESTA plataforma.
 * - Sin plataforma (una app vieja que no la dice) o `android`: como siempre. La «mínima» de
 *   Configuración y la variable son las de Google Play.
 * - `ios`: la «mínima» de Configuración NO rige (es del número de Google Play; el iPhone manda «0.1.0»
 *   en TestFlight). Solo vale la de la variable (`repartidor@ios=…`); sin ella, el iPhone no se corta.
 *   Tampoco hay «última»: la de Google Play no dice nada de TestFlight ni del App Store.
 * - `web`: ninguna.
 */
export async function versionesDe(
  db: D1Database,
  env: Pick<Env, 'APP_VERSION_MINIMA'>,
  app: AppConVersion,
  plataforma: string | null = null,
): Promise<VersionesTienda> {
  const tienda = { android: playDeApp(app), ios: appStoreDe(app) };
  const variable = minimosDe(env.APP_VERSION_MINIMA);
  if (plataforma === 'web') return { ultima: null, minima: null, tienda };
  if (plataforma === 'ios') {
    const deIos = minimoParaPlataforma(variable, app, 'ios');
    return { ultima: null, minima: deIos ? deIos.join('.') : null, tienda };
  }
  const f = await db
    .prepare('SELECT ultima, minima FROM versiones_app WHERE app = ?')
    .bind(app)
    .first<{ ultima: string | null; minima: string | null }>();
  const deVariable = minimoParaPlataforma(variable, app, plataforma);
  const minima = versionMayor(f?.minima ?? null, deVariable ? deVariable.join('.') : null);
  return { ultima: f?.ultima ?? null, minima, tienda };
}

const esApp = (x: string): x is AppConVersion =>
  (APPS_CON_VERSION as readonly string[]).includes(x);

versionesApp.get('/version-app/:app', async (c) => {
  const app = c.req.param('app');
  if (!esApp(app)) throw new ErrorDatos('Esa app no existe.', 'app', 404);
  c.header('cache-control', 'public, max-age=300');
  // La plataforma sale de la cabecera de la app o de «?plataforma=». El caché público lo separa.
  const q = c.req.query('plataforma');
  const plataforma =
    plataformaDeCabeceraApp(c.req.header('x-tumbite-app')) ??
    (q && /^(android|ios|web)$/.test(q) ? q : null);
  c.header('vary', 'x-tumbite-app');
  return c.json(await versionesDe(base(c), c.env, app, plataforma));
});

/**
 * C-ACTUALIZAR-OBLIGATORIO: Driver pregunta, antes de mostrar la pantalla de actualizar que no se
 * cierra, si tiene un viaje, pedido o ruta en curso. Si lo tiene, espera a que termine.
 */
versionesApp.get('/conductor/trabajo-en-curso', async (c) => {
  const u = exigir(c);
  return c.json({ enCurso: await trabajoEnCurso(base(c), u.id) });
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

/**
 * C-VERSION-SOLA (21 dic 2026, Richard: «Uno tiene que forzarlos a actualizar»). La «última» y la
 * «mínima» se ponían a mano en Configuración cuando Google aprobaba, y nadie lo hizo del 18 al 21 de
 * diciembre: con Driver 0.1.155 ya en la tienda, el servidor seguía diciendo 0.1.125 y nadie veía el
 * aviso ni la pantalla de actualizar.
 * Ahora el reloj las sube solo: una versión que ya usan en Android al menos
 * `USUARIOS_PARA_VERSION_EN_TIENDA` personas distintas en los últimos dos días está en Google Play
 * (las compilaciones de prueba hablan con el sitio de pruebas, no con esta base). Si es más nueva
 * que la «última», pasa a ser la «última». En Driver también la «mínima» (la última es la frontera):
 * la pantalla que no se cierra espera a que termine el viaje en curso (C-ACTUALIZAR-OBLIGATORIO).
 * En Divoox y Merchant la mínima no se toca sola: esa pantalla no sabe esperar un pedido en curso.
 * Nunca baja una versión. Lo que pone el equipo a mano sigue valiendo.
 * Tres personas (Richard, 21 dic 2026: «tan pronto esté la aplicación disponible, ya la comiencen a
 * descargar»). Menos de tres no: uno o dos pueden ser nuestros celulares de prueba.
 */
export const USUARIOS_PARA_VERSION_EN_TIENDA = 3;
export const MINIMA_SIGUE_A_LA_ULTIMA: ReadonlySet<AppConVersion> = new Set(['repartidor']);

export async function subirVersionPorUso(db: D1Database) {
  const subidas: { app: AppConVersion; ultima: string; minima: string | null }[] = [];
  for (const app of APPS_CON_VERSION) {
    const { results } = await db
      .prepare(
        `SELECT version, COUNT(DISTINCT usuario_id) AS personas FROM dispositivos
         WHERE app = ? AND plataforma = 'android' AND version IS NOT NULL
           AND visto_en >= datetime('now', '-2 days')
         GROUP BY version`,
      )
      .bind(app)
      .all<{ version: string; personas: number }>();
    let enTienda: string | null = null;
    for (const r of results)
      if (r.personas >= USUARIOS_PARA_VERSION_EN_TIENDA && partesVersion(r.version))
        enTienda = versionMayor(enTienda, r.version);
    if (!enTienda) continue;
    const f = await db
      .prepare('SELECT ultima, minima FROM versiones_app WHERE app = ?')
      .bind(app)
      .first<{ ultima: string | null; minima: string | null }>();
    if (f?.ultima && !versionMenor(f.ultima, enTienda)) continue;
    const minima = MINIMA_SIGUE_A_LA_ULTIMA.has(app)
      ? versionMayor(f?.minima ?? null, enTienda)
      : (f?.minima ?? null);
    await db
      .prepare(
        `INSERT INTO versiones_app (app, ultima, minima, actualizado_por) VALUES (?, ?, ?, NULL)
         ON CONFLICT(app) DO UPDATE SET ultima = excluded.ultima, minima = excluded.minima,
           actualizado_por = NULL, actualizado_en = datetime('now')`,
      )
      .bind(app, enTienda, minima)
      .run();
    subidas.push({ app, ultima: enTienda, minima });
  }
  return subidas;
}

/** Cuántos teléfonos revisa como mucho cada vuelta, por app (un lote de Expo). */
export const LOTE_AVISO_VERSION = 100;

/**
 * Un aviso por versión nueva, solo a los teléfonos con una versión más vieja. Cada teléfono
 * revisado queda marcado con la versión (aunque ya estuviera al día), así no se vuelve a leer.
 * Si Expo no contestó nada, no se marca y la vuelta siguiente lo intenta otra vez.
 */
export async function avisarVersionNueva(env: Env, db: D1Database) {
  const { results: filas } = await db
    .prepare('SELECT app, ultima FROM versiones_app WHERE ultima IS NOT NULL')
    .all<{ app: AppConVersion; ultima: string }>();
  let enviados = 0;
  for (const { app, ultima } of filas) {
    if (!partesVersion(ultima)) continue;
    const { results: telefonos } = await db
      .prepare(
        `SELECT token,usuario_id AS usuarioId,visto_en, version, idioma FROM dispositivos
         WHERE app = ? AND activo = 1 AND version IS NOT NULL
           AND plataforma <> 'ios' AND plataforma <> 'web'
           AND (aviso_version IS NULL OR aviso_version <> ?)
         LIMIT ${LOTE_AVISO_VERSION}`,
      )
      .bind(app, ultima)
      .all<{
        usuarioId: string;
        visto_en: string;
        token: string;
        version: string;
        idioma: string | null;
      }>();
    if (!telefonos.length) continue;
    const viejos = telefonos.filter((t) => versionMenor(t.version, ultima));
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
    if (mensajes.length && r.ok === 0 && !r.rechazados) continue;
    enviados += r.ok;
    const rechazados = new Set(r.rechazados);
    const marcar = telefonos
      .filter((t) => !rechazados.has(t.token))
      .map((t) =>
        db
          .prepare(
            'UPDATE dispositivos SET aviso_version = ? WHERE token = ? AND usuario_id = ? AND visto_en = ?',
          )
          .bind(ultima, t.token, t.usuarioId, t.visto_en),
      );
    const apagar = r.noRegistrados.map((token) =>
      bajaDelRegistro(
        db,
        token,
        telefonos.find((t) => t.token === token),
      ),
    );
    if (marcar.length || apagar.length) await db.batch([...marcar, ...apagar]);
  }
  return enviados;
}

export const TAREA_AVISO_VERSION = {
  nombre: 'aviso_version',
  critica: false,
  cada: 'media_hora' as const,
  minuto: 26, // C-RELOJ-MEDIA-HORA-ESCALONADA
  // Hasta un lote por app: marcar los 100 teléfonos revisados de cada una.
  // (más una por app cuando C-VERSION-SOLA sube su versión).
  escriturasEsperadas: (LOTE_AVISO_VERSION + 1) * APPS_CON_VERSION.length,
  correr: async (env: Env, db: D1Database) => {
    await subirVersionPorUso(db);
    return avisarVersionNueva(env, db);
  },
};

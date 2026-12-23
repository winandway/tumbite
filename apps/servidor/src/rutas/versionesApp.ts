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

/**
 * C-VERSION-SOLA (22 dic 2026): lo mismo para Divoox y Merchant. Con un viaje, pedido o viaje
 * programado próximo (cliente) o un pedido por atender (comercio), la pantalla que no se cierra espera.
 */
versionesApp.get('/cliente/trabajo-en-curso', async (c) => {
  const u = exigir(c);
  return c.json({ enCurso: await trabajoEnCursoDe(base(c), 'cliente', u.id) });
});
versionesApp.get('/comercio/trabajo-en-curso', async (c) => {
  const u = exigir(c);
  return c.json({ enCurso: await trabajoEnCursoDe(base(c), 'restaurante', u.id) });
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
 * `USUARIOS_PARA_VERSION_EN_TIENDA` personas distintas en los últimos dos días está en Google Play.
 * Si es más nueva que la «última», pasa a ser la «última», y la «mínima» la sigue en las tres apps
 * (22 dic 2026, Richard: «eso es para las 3 aplicaciones… Después de 3 descargas debe de forzar a
 * todo el mundo»). Nunca baja una versión. Lo que pone el equipo a mano sigue valiendo.
 * Tres personas (Richard, 21 dic 2026: «tan pronto esté la aplicación disponible, ya la comiencen a
 * descargar»). Menos de tres no: uno o dos pueden ser nuestros celulares de prueba.
 */
export const USUARIOS_PARA_VERSION_EN_TIENDA = 3;
export const MINIMA_SIGUE_A_LA_ULTIMA: ReadonlySet<AppConVersion> = new Set([
  'repartidor',
  'cliente',
  'restaurante',
]);

/**
 * C-VERSION-SOLA (22 dic 2026): solo cuenta quien ACTUALIZÓ una instalación que ya tenía (su
 * teléfono estaba registrado desde al menos un día antes de usar esta versión). Eso pasa solo desde
 * Google Play. Una instalación nueva no cuenta: los revisores de Google y su informe previo instalan
 * de cero, y con Divoox 0.1.106 en revisión ya eran dos «personas» (la cuenta de revisión que les
 * damos y una cuenta nueva) sin que la versión estuviera en la tienda. Tampoco cuentan nuestras
 * cuentas (correo de windoce.com o divoox.com: la de revisión, las de soporte).
 */
const QUIEN_ACTUALIZO_DESDE_LA_TIENDA = `d.creado_en <= datetime(d.visto_en, '-1 day')
  AND NOT EXISTS (SELECT 1 FROM usuarios u WHERE u.id = d.usuario_id
    AND (lower(COALESCE(u.correo, '')) LIKE '%@windoce.com' OR lower(COALESCE(u.correo, '')) LIKE '%@divoox.com'))`;

/**
 * C-VERSION-SOLA (22 dic 2026): las Divoox y Merchant que ya están instaladas no saben esperar un
 * viaje o pedido en curso: con la mínima por encima, bloquean en seco. La ruta pública de la versión
 * llega sin sesión (y con caché público), así que el servidor no puede eximir a una persona. Por eso,
 * en esas dos apps, la mínima sube solo en una pasada del reloj en la que NADIE con esa app atrasada
 * en Android tiene trabajo en curso; si alguien lo tiene, se espera a la pasada siguiente (media hora).
 * Driver no espera: su app y el servidor ya dejan terminar lo que lleva (C-ACTUALIZAR-OBLIGATORIO).
 */
export const MINIMA_EN_MOMENTO_SEGURO: ReadonlySet<AppConVersion> = new Set([
  'cliente',
  'restaurante',
]);

/** Lo abierto de hace más de esto no cuenta: un pedido o viaje abandonado no frena para siempre. */
const HORAS_TRABAJO_ABIERTO = 12;
/** Un viaje programado que sale dentro de esto cuenta como trabajo en curso. */
export const HORAS_VIAJE_PROGRAMADO_PROXIMO = 2;

/**
 * Las personas con trabajo en curso en esta app (SQL que devuelve `usuario_id`; `?1` = una persona,
 * o NULL para todas). Cliente: un viaje o envío abierto, un pedido de comida sin entregar o un viaje
 * programado que sale pronto. Comercio: un pedido de su negocio que todavía tiene que atender.
 */
function sqlConTrabajoEnCurso(app: 'cliente' | 'restaurante'): string {
  const reciente = `datetime('now', '-${HORAS_TRABAJO_ABIERTO} hours')`;
  if (app === 'cliente')
    return `SELECT cliente_id AS usuario_id FROM operaciones
              WHERE estado_general IN ('pago_pendiente','buscando','asignada','en_curso')
                AND actualizado_en >= ${reciente} AND (?1 IS NULL OR cliente_id = ?1)
            UNION SELECT cliente_id FROM pedidos
              WHERE estado IN ('pago_pendiente','pagado','aceptado','listo','en_camino')
                AND creado_en >= ${reciente} AND (?1 IS NULL OR cliente_id = ?1)
            UNION SELECT cliente_id FROM viajes_programados
              WHERE estado = 'programado'
                AND programado_para <= datetime('now', '+${HORAS_VIAJE_PROGRAMADO_PROXIMO} hours')
                AND (?1 IS NULL OR cliente_id = ?1)`;
  return `SELECT r.dueno_id AS usuario_id FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id
            WHERE p.estado IN ('pagado','aceptado','listo')
              AND p.creado_en >= ${reciente} AND (?1 IS NULL OR r.dueno_id = ?1)`;
}

/** ¿Esta persona tiene trabajo en curso en Divoox (cliente) o en Merchant (comercio)? */
export async function trabajoEnCursoDe(
  db: D1Database,
  app: 'cliente' | 'restaurante',
  usuarioId: string,
): Promise<boolean> {
  const f = await db
    .prepare(`SELECT EXISTS (${sqlConTrabajoEnCurso(app)}) AS ocupado`)
    .bind(usuarioId)
    .first<{ ocupado: number }>();
  return Number(f?.ocupado ?? 0) === 1;
}

/**
 * ¿Se puede subir ya la mínima de esta app a `version`? Sí, si ninguna persona con trabajo en curso
 * tiene un teléfono Android con esa app por debajo de `version`.
 */
export async function momentoSeguroParaMinima(
  db: D1Database,
  app: 'cliente' | 'restaurante',
  version: string,
): Promise<boolean> {
  const { results } = await db
    .prepare(
      `SELECT version FROM dispositivos
        WHERE app = ?2 AND activo = 1 AND plataforma = 'android' AND version IS NOT NULL
          AND usuario_id IN (${sqlConTrabajoEnCurso(app)})`,
    )
    .bind(null, app)
    .all<{ version: string }>();
  return !results.some((r) => versionMenor(r.version, version));
}

export async function subirVersionPorUso(db: D1Database) {
  const subidas: { app: AppConVersion; ultima: string; minima: string | null }[] = [];
  for (const app of APPS_CON_VERSION) {
    const { results } = await db
      .prepare(
        `SELECT d.version, COUNT(DISTINCT d.usuario_id) AS personas FROM dispositivos d
         WHERE d.app = ? AND d.plataforma = 'android' AND d.version IS NOT NULL
           AND d.visto_en >= datetime('now', '-2 days')
           AND ${QUIEN_ACTUALIZO_DESDE_LA_TIENDA}
         GROUP BY d.version`,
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
    // Una «última» puesta a mano más nueva manda: no se toca nada.
    if (f?.ultima && versionMenor(enTienda, f.ultima)) continue;
    const minimaAntes = f?.minima ?? null;
    let minima = minimaAntes;
    if (
      MINIMA_SIGUE_A_LA_ULTIMA.has(app) &&
      (!minimaAntes || versionMenor(minimaAntes, enTienda)) &&
      (!MINIMA_EN_MOMENTO_SEGURO.has(app) ||
        (await momentoSeguroParaMinima(db, app as 'cliente' | 'restaurante', enTienda)))
    )
      minima = enTienda;
    if (f?.ultima === enTienda && minima === minimaAntes) continue;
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

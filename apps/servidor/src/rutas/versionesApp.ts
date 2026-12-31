import { Hono } from 'hono';
import { z } from 'zod';
import {
  APPS_CON_VERSION,
  type AppConVersion,
  DESDE_SIEMPRE,
  type MinimaPuesta,
  type VersionesTienda,
  leerMinimas,
  ponerMinima,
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
import {
  leerCabeceraApp,
  minimoParaPlataforma,
  minimosDe,
  plataformaDeCabeceraApp,
} from '../versionApp';
import {
  type SituacionConductor,
  appDebajoDeMinima,
  minimaTodaviaNoRige,
  situacionConductor,
} from '../appVieja';
import { loNuevoParaConductor, mejorasDeDriver } from '../loNuevo';
import { idiomaDeLaPeticion } from '../mensajesEn';
import { SQL_CONECTADO_REAL } from '../conectadosReales';
import { alertarCanario } from '../canario';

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
  if (plataforma === 'web') return { ultima: null, minima: null, critica: null, tienda };
  if (plataforma === 'ios') {
    const deIos = minimoParaPlataforma(variable, app, 'ios');
    // La crítica de Configuración es del número de Google Play: tampoco rige en el iPhone.
    return { ultima: null, minima: deIos ? deIos.join('.') : null, critica: null, tienda };
  }
  const f = await db
    .prepare(
      'SELECT ultima, minima, minima_critica, minima_historial, pendiente, pendiente_desde FROM versiones_app WHERE app = ?',
    )
    .bind(app)
    .first<{
      ultima: string | null;
      minima: string | null;
      minima_critica: string | null;
      minima_historial: string | null;
      pendiente: string | null;
      pendiente_desde: string | null;
    }>();
  const deVariable = minimoParaPlataforma(variable, app, plataforma);
  const critica = f?.minima_critica ?? null;
  const minima = versionMayor(
    versionMayor(f?.minima ?? null, critica),
    deVariable ? deVariable.join('.') : null,
  );
  const pendiente =
    f?.pendiente && f.pendiente_desde && versionMenor(minima ?? '0.0.0', f.pendiente)
      ? { version: f.pendiente, desde: f.pendiente_desde }
      : null;
  const v: VersionesTienda = { ultima: f?.ultima ?? null, minima, critica, pendiente, tienda };
  if (app !== 'repartidor') return v;
  // C-LO-NUEVO-EN-TU-APP: la de rutina de Configuración lleva su fecha y empieza de madrugada. La crítica, la
  // variable y una mínima sin fecha (puesta antes de esta regla) obligan ya.
  const puestas = leerMinimas(f?.minima_historial).filter(
    (m) => f?.minima && !versionMenor(f.minima, m.version),
  );
  const yaObligan = [
    critica,
    deVariable ? deVariable.join('.') : null,
    puestas.some((m) => m.version === f?.minima) ? null : (f?.minima ?? null),
  ];
  const minimas: MinimaPuesta[] = [
    ...yaObligan.flatMap((x) => (x ? [{ version: x, desde: DESDE_SIEMPRE }] : [])),
    ...puestas,
  ];
  return { ...v, minimas };
}

/** El historial de mínimas tras poner `nueva` (solo Driver), listo para guardar. */
const historialTras = (
  app: AppConVersion,
  historial: string | null | undefined,
  antes: string | null,
  nueva: string | null,
): string | null => {
  if (app !== 'repartidor' || !nueva) return null;
  const ahora = new Date().toISOString().slice(0, 19).replace('T', ' ');
  return JSON.stringify(ponerMinima(leerMinimas(historial), antes, nueva, ahora));
};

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
  const v = await versionesDe(base(c), c.env, app, plataforma);
  // C-LO-NUEVO-EN-TU-APP: lo que mejora, para la tarjeta de actualizar. Solo lo que ya está en la tienda.
  if (app !== 'repartidor' || !v.ultima) return c.json(v);
  return c.json({ ...v, mejoras: mejorasDeDriver('android', v.ultima) });
});

/**
 * C-ACTUALIZAR-OBLIGATORIO: Driver pregunta, antes de mostrar la pantalla de actualizar que no se
 * cierra, si tiene un viaje, pedido o ruta en curso. Si lo tiene, espera a que termine.
 * C-ACTUALIZAR-COMO-LOS-GRANDES: `trabajando` es lo que lleva o una oferta sonando, y `conectado`, su
 * marca; `recienTermino`, que puede estar cobrando o calificando; `enTurno`, que volver no es la puerta.
 * `enCurso` es la respuesta corta a «¿todavía no se le puede bloquear?»: las Driver ya instaladas
 * solo miran esa, así que un conectado con una versión vieja de rutina también cuenta como «sí».
 */
versionesApp.get('/conductor/trabajo-en-curso', async (c) => {
  const u = exigir(c);
  const s: SituacionConductor = await situacionConductor(base(c), u.id);
  const ocupado = s.trabajando || s.recienTermino;
  const critica =
    !ocupado &&
    (s.conectado || s.enTurno) &&
    (await appDebajoDeMinima(
      base(c),
      c.env,
      c.req.header('x-tumbite-app'),
      'repartidor',
      'critica',
    ));
  // C-LO-NUEVO-EN-TU-APP: con la mínima de rutina puesta de día, todavía no le toca: igual que quien sigue en
  // su turno. Así tampoco bloquean las Driver ya instaladas, que no saben de la madrugada.
  if (
    !critica &&
    !s.enTurno &&
    (await minimaTodaviaNoRige(base(c), c.env, c.req.header('x-tumbite-app'), u.id))
  )
    return c.json({ ...s, enCurso: true, enTurno: true });
  return c.json({ enCurso: ocupado || ((s.conectado || s.enTurno) && !critica), ...s });
});

/**
 * C-LO-NUEVO-EN-TU-APP (30 dic 2026, Richard) — todos los países. Lo que ganó este teléfono al pasar de
 * `desde` a la versión que dice su cabecera: tres mejoras como mucho, en su idioma. Solo lee. Una lista
 * vacía es «nada que contar» y la ventana no sale.
 */
versionesApp.get('/conductor/lo-nuevo', async (c) => {
  const u = exigir(c, 'repartidor');
  const cabecera = c.req.header('x-tumbite-app');
  const cab = leerCabeceraApp(cabecera);
  const desde = c.req.query('desde') ?? null;
  if (cab?.app !== 'repartidor' || (desde && !partesVersion(desde)))
    return c.json({ version: cab?.version.join('.') ?? '', mejoras: [] });
  return c.json(
    await loNuevoParaConductor(base(c), {
      usuarioId: u.id,
      plataforma: plataformaDeCabeceraApp(cabecera),
      instalada: cab.version.join('.'),
      desde,
      idioma: idiomaDeLaPeticion((n) => c.req.header(n)),
    }),
  );
});

/**
 * C-MINIMA-CON-AVISO (26 dic 2026, Gerencia) — todos los países. «Volver al automático»: quita la marca
 * de «puesto a mano» de una app. Poner la mínima a mano la sube al instante y sin aviso (es la salida
 * de emergencia), y mientras siga a mano el reloj no anuncia ni sube nada. Con esto el equipo le
 * devuelve el mando al reloj: en la pasada siguiente la última queda anunciada con sus ocho horas de
 * plazo y la mínima sube sola cuando ya actualizó la mitad. No cambia ninguna versión.
 *
 * Los teléfonos atrasados que ya habían recibido el aviso de esa versión (sin plazo) quedan sin marca,
 * para que el aviso CON el plazo les llegue: sin eso el plazo corría en la base y nadie se enteraba.
 * Es una sola escritura por teléfono atrasado, y solo cuando alguien del equipo aprieta el botón.
 */
versionesApp.post('/admin/versiones-app/automatico', async (c) => {
  exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({ app: z.enum(['cliente', 'repartidor', 'restaurante']) }),
  );
  const r = await base(c)
    .prepare(
      `UPDATE versiones_app SET actualizado_por = NULL, pendiente = NULL, pendiente_desde = NULL,
              actualizado_en = datetime('now')
        WHERE app = ? AND actualizado_por IS NOT NULL`,
    )
    .bind(d.app)
    .run();
  if (r.meta.changes)
    await base(c)
      .prepare(
        `UPDATE dispositivos SET aviso_version = NULL
          WHERE app = ? AND activo = 1 AND version IS NOT NULL
            AND aviso_version IS NOT NULL AND version <> aviso_version`,
      )
      .bind(d.app)
      .run();
  return c.json({ ok: true });
});

/**
 * C-ACTUALIZAR-COMO-LOS-GRANDES (26 dic 2026) — todos los países. Quita la marca de «Crítica» sin tocar
 * ninguna versión: los conectados que estaban por debajo vuelven a recibir ofertas en la vuelta siguiente.
 */
versionesApp.post('/admin/versiones-app/quitar-critica', async (c) => {
  exigir(c, 'admin');
  const d = await leerCuerpo(c, z.object({ app: z.literal('repartidor') }));
  await base(c)
    .prepare(
      'UPDATE versiones_app SET minima_critica = NULL WHERE app = ? AND minima_critica IS NOT NULL',
    )
    .bind(d.app)
    .run();
  return c.json({ ok: true });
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
      `SELECT app, ultima, minima, actualizado_en AS actualizado, actualizado_por IS NOT NULL AS a_mano,
              pendiente, pendiente_desde, minima_critica FROM versiones_app ORDER BY app`,
    )
    .all<
      FilaVersion & {
        actualizado: string;
        a_mano: number;
        pendiente: string | null;
        pendiente_desde: string | null;
        minima_critica: string | null;
      }
    >();
  const [telefonos, conectados] = await Promise.all([
    telefonosPorVersion(base(c)),
    conectadosPorVersion(base(c)),
  ]);
  return c.json({
    apps: APPS_CON_VERSION.map((app) => ({
      app,
      nombre: nombreApp(app),
      ultima: results.find((r) => r.app === app)?.ultima ?? null,
      minima: results.find((r) => r.app === app)?.minima ?? null,
      actualizado: results.find((r) => r.app === app)?.actualizado ?? null,
      // C-MINIMA-CON-AVISO: si alguien la puso a mano (el reloj no la toca) y lo que está anunciado.
      aMano: Number(results.find((r) => r.app === app)?.a_mano ?? 0) === 1,
      pendiente: results.find((r) => r.app === app)?.pendiente ?? null,
      pendienteDesde: results.find((r) => r.app === app)?.pendiente_desde ?? null,
      // C-ACTUALIZAR-COMO-LOS-GRANDES: la crítica vigente y a cuántos toca cada versión.
      critica: results.find((r) => r.app === app)?.minima_critica ?? null,
      telefonos: telefonos.get(app) ?? [],
      conectados: app === 'repartidor' ? conectados : null,
    })),
  });
});

type CuantosPorVersion = { version: string; cuantos: number };
/** La más nueva primero. */
const masNuevaPrimero = (a: { version: string }, b: { version: string }) =>
  versionMenor(a.version, b.version) ? 1 : versionMenor(b.version, a.version) ? -1 : 0;

/**
 * C-ACTUALIZAR-COMO-LOS-GRANDES (26 dic 2026): cuántos teléfonos usados en las últimas 24 horas hay en
 * cada versión, por app y plataforma. Solo lee: mirar el panel nunca escribe en la base.
 */
async function telefonosPorVersion(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT app, plataforma, version, COUNT(*) AS cuantos FROM dispositivos
        WHERE activo = 1 AND version IS NOT NULL AND app IS NOT NULL AND plataforma <> 'web'
          AND visto_en >= datetime('now', '-1 day')
        GROUP BY app, plataforma, version`,
    )
    .all<{ app: AppConVersion; plataforma: string } & CuantosPorVersion>();
  const de = new Map<AppConVersion, ({ plataforma: string } & CuantosPorVersion)[]>();
  for (const { app, plataforma, version, cuantos } of results) {
    if (!partesVersion(version)) continue;
    const lista = de.get(app) ?? [];
    lista.push({ plataforma, version, cuantos: Number(cuantos) });
    de.set(app, lista);
  }
  for (const lista of de.values())
    lista.sort((a, b) => a.plataforma.localeCompare(b.plataforma) || masNuevaPrimero(a, b));
  return de;
}

/**
 * Los conductores CONECTADOS de verdad ahora (con ubicación reciente), por la versión más nueva de sus
 * Android: la misma cuenta que hace el reparto. Quien tiene además un iPhone no cuenta (la mínima de
 * Google Play no lo toca). Solo lee.
 */
async function conectadosPorVersion(db: D1Database): Promise<CuantosPorVersion[]> {
  const { results } = await db
    .prepare(
      `SELECT x.usuario_id, x.version, x.plataforma FROM repartidores d
         JOIN dispositivos x ON x.usuario_id = d.usuario_id
        WHERE ${SQL_CONECTADO_REAL} AND x.app = 'repartidor' AND x.activo = 1
          AND x.version IS NOT NULL`,
    )
    .all<{ usuario_id: string; version: string; plataforma: string | null }>();
  const mejor = new Map<string, string>();
  const libres = new Set<string>();
  for (const r of results) {
    if (r.plataforma === 'ios' || r.plataforma === 'web') libres.add(r.usuario_id);
    else if (partesVersion(r.version))
      mejor.set(r.usuario_id, versionMayor(mejor.get(r.usuario_id), r.version) ?? r.version);
  }
  const cuenta = new Map<string, number>();
  for (const [id, v] of mejor) if (!libres.has(id)) cuenta.set(v, (cuenta.get(v) ?? 0) + 1);
  return [...cuenta].map(([version, cuantos]) => ({ version, cuantos })).sort(masNuevaPrimero);
}

/** En inglés está en mensajesEn.ts (C-INGLES-PRINCIPAL). */
export const MENSAJE_CONFIRMAR_MINIMA =
  'Hay conductores conectados con una versión más vieja que esa mínima. Revisa cuántos son y confirma para guardarla.';
export const MENSAJE_CONFIRMAR_CRITICA =
  'Una mínima crítica deja sin ofertas nuevas a los conductores conectados con una versión más vieja. Revisa cuántos son y confirma para guardarla.';
export const MENSAJE_CONFIRMAR_QUITAR_CRITICA =
  'Hay una mínima crítica puesta y con este cambio se quita. Confirma para guardarlo.';
export const MENSAJE_CRITICA_SOLO_DRIVER =
  'La marca «Crítica» es solo para Divoox Driver, y pide una versión mínima.';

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
      // C-ACTUALIZAR-COMO-LOS-GRANDES: crítica (solo Driver, solo a mano) y «ya vi a cuántos toca».
      critica: z.boolean().default(false),
      confirmar: z.boolean().default(false),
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
  if (d.critica && (d.app !== 'repartidor' || !d.minima))
    throw new ErrorDatos(MENSAJE_CRITICA_SOLO_DRIVER, 'critica', 400);
  const antes = await base(c)
    .prepare('SELECT minima, minima_critica, minima_historial FROM versiones_app WHERE app = ?')
    .bind(d.app)
    .first<{
      minima: string | null;
      minima_critica: string | null;
      minima_historial: string | null;
    }>();
  // Sin marcar «Crítica», la que ya había sigue: guardar una rutina no la borra. Solo se va si la mínima
  // queda vacía o por debajo de ella, y eso se confirma.
  const puesta = antes?.minima_critica ?? null;
  const seQuita = Boolean(puesta && !d.critica && (!d.minima || versionMenor(d.minima, puesta)));
  const critica = d.critica ? d.minima : seQuita ? null : puesta;
  if (seQuita && !d.confirmar)
    throw new ErrorDatos(MENSAJE_CONFIRMAR_QUITAR_CRITICA, 'minima', 409, 'confirmar_minima');
  if (d.app === 'repartidor' && d.minima && !d.confirmar) {
    if (d.critica)
      throw new ErrorDatos(MENSAJE_CONFIRMAR_CRITICA, 'minima', 409, 'confirmar_minima');
    if (
      antes?.minima !== d.minima &&
      (await conectadosPorVersion(base(c))).some((x) => versionMenor(x.version, d.minima))
    )
      throw new ErrorDatos(MENSAJE_CONFIRMAR_MINIMA, 'minima', 409, 'confirmar_minima');
  }
  await base(c)
    .prepare(
      `INSERT INTO versiones_app (app, ultima, minima, actualizado_por, minima_critica, minima_historial)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(app) DO UPDATE SET ultima = excluded.ultima, minima = excluded.minima,
         minima_critica = excluded.minima_critica, minima_historial = excluded.minima_historial,
         actualizado_por = excluded.actualizado_por, actualizado_en = datetime('now'),
         pendiente = NULL, pendiente_desde = NULL`,
    )
    .bind(
      d.app,
      d.ultima,
      d.minima,
      admin.id,
      critica,
      historialTras(d.app, antes?.minima_historial, antes?.minima ?? null, d.minima),
    )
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
 * C-VERSION-SOLA (22 dic 2026): solo cuenta quien ACTUALIZÓ: el mismo teléfono tenía otra versión antes
 * (`version_anterior`), y eso pasa solo desde Google Play. Una instalación de cero no cuenta, ni al día
 * siguiente: los revisores de Google y su informe previo instalan de cero, y con Divoox 0.1.106 en
 * revisión ya eran dos «personas» (la cuenta de revisión que les damos y una cuenta nueva) sin que la
 * versión estuviera en la tienda. Tampoco cuentan nuestras cuentas: las marcadas como de prueba
 * (C-CUENTA-PRUEBA) y las de windoce.com, divoox.com o prueba.invalid (revisión, soporte, pruebas).
 */
const QUIEN_ACTUALIZO_DESDE_LA_TIENDA = `d.version_anterior IS NOT NULL AND d.version_anterior <> d.version
  AND NOT EXISTS (SELECT 1 FROM usuarios u WHERE u.id = d.usuario_id
    AND (u.es_prueba = 1 OR lower(substr(u.correo, instr(u.correo, '@') + 1))
      IN ('windoce.com', 'divoox.com', 'prueba.invalid')))`;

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
/** Un pago sin terminar o una búsqueda sin conductor de hace más de esto ya está abandonado. */
const HORAS_SIN_EMPEZAR = 1;
/** Un viaje programado que sale dentro de esto cuenta como trabajo en curso. */
export const HORAS_VIAJE_PROGRAMADO_PROXIMO = 2;

/**
 * Las personas con trabajo en curso en esta app (SQL que devuelve `usuario_id`; `?1` = una persona,
 * o NULL para todas). Cliente: un viaje o envío abierto, un pedido de comida sin entregar o un viaje
 * programado que sale pronto. Comercio: un pedido de su negocio que todavía tiene que atender. Lo que
 * no empezó (pago pendiente, buscando conductor) cuenta solo una hora; lo empezado, doce.
 */
function sqlConTrabajoEnCurso(app: 'cliente' | 'restaurante'): string {
  const reciente = `datetime('now', '-${HORAS_TRABAJO_ABIERTO} hours')`;
  const sinEmpezar = `datetime('now', '-${HORAS_SIN_EMPEZAR} hours')`;
  if (app === 'cliente')
    return `SELECT cliente_id AS usuario_id FROM operaciones
              WHERE estado_general IN ('pago_pendiente', 'buscando', 'asignada', 'en_curso')
                AND actualizado_en >= ${reciente}
                AND (estado_general IN ('asignada', 'en_curso') OR actualizado_en >= ${sinEmpezar})
                AND (?1 IS NULL OR cliente_id = ?1)
            UNION SELECT cliente_id FROM pedidos
              WHERE estado IN ('pago_pendiente', 'pagado', 'aceptado', 'listo', 'en_camino')
                AND creado_en >= ${reciente}
                AND (estado <> 'pago_pendiente' OR creado_en >= ${sinEmpezar})
                AND (?1 IS NULL OR cliente_id = ?1)
            UNION SELECT cliente_id FROM viajes_programados
              WHERE estado = 'programado'
                AND programado_para >= ${reciente}
                AND programado_para <= datetime('now', '+${HORAS_VIAJE_PROGRAMADO_PROXIMO} hours')
                AND (?1 IS NULL OR cliente_id = ?1)`;
  return `SELECT r.dueno_id AS usuario_id FROM pedidos p JOIN restaurantes r ON r.id = p.restaurante_id
            WHERE p.estado IN ('pagado', 'aceptado', 'listo')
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
 * ¿Se puede subir ya la mínima de esta app a `version`? Solo si de NADIE con trabajo en curso se sabe
 * que puede tener la app de Android por debajo. La versión de cada persona sale de con qué pidió lo
 * último (`version_usuario`, se anota aunque no haya dado permiso de avisos); si no, de sus teléfonos
 * registrados. De quien no se sabe nada, se asume lo peor (revisor de calidad, 22 dic 2026: un
 * pasajero sin permiso de avisos y con un viaje abierto quedaba bloqueado).
 */
export async function momentoSeguroParaMinima(
  db: D1Database,
  app: 'cliente' | 'restaurante',
  version: string,
): Promise<boolean> {
  const { results } = await db
    .prepare(
      `SELECT ocupados.usuario_id,
         (SELECT plataforma || ' ' || version FROM version_usuario v
            WHERE v.usuario_id = ocupados.usuario_id AND v.app = ?2) AS alPedir,
         (SELECT group_concat(d.plataforma || ' ' || d.version, ',') FROM dispositivos d
            WHERE d.usuario_id = ocupados.usuario_id AND d.app = ?2 AND d.activo = 1
              AND d.version IS NOT NULL) AS telefonos
       FROM (${sqlConTrabajoEnCurso(app)}) AS ocupados`,
    )
    .bind(null, app)
    .all<{ usuario_id: string; alPedir: string | null; telefonos: string | null }>();
  return !results.some((r) => puedeTenerAppVieja(r.alPedir ?? r.telefonos, version));
}

/** «android 0.1.101,ios 0.1.0» → ¿alguna de Android por debajo de `version`? Sin datos, sí. */
function puedeTenerAppVieja(versiones: string | null, version: string): boolean {
  const lista = (versiones ?? '').split(',').filter(Boolean);
  if (!lista.length) return true;
  return lista.some((x) => {
    const [plataforma, v] = x.split(' ');
    if (plataforma === 'ios' || plataforma === 'web') return false;
    return !v || !partesVersion(v) || versionMenor(v, version);
  });
}

/** C-VERSION-SOLA: si la mínima lleva más de esto sin poder subir, se avisa al equipo. */
export const HORAS_ALERTA_MINIMA_TRABADA = 24;

/**
 * C-MINIMA-CON-AVISO (25 dic 2026, Richard por Gerencia). La noche del 25 de diciembre el reloj subió
 * la mínima de Driver a 0.1.197 en cuanto nueve teléfonos la tenían: de 22 conductores conectados, 21
 * quedaron fuera del reparto por «app_vieja» sin haber recibido ni el aviso, y un viaje se quedó sin
 * oferta. Chocaba con la regla del 17 dic («avisar 6 a 8 horas antes de una actualización obligatoria»).
 * Ahora la «última» sube al instante (tarjeta que se cierra y aviso al celular) y la «mínima» queda
 * PENDIENTE: sube pasado este plazo, y solo si ya actualizó al menos esta parte de quienes usaron la
 * app en Android en la última hora. Si no, espera a la pasada siguiente y el canario avisa al equipo.
 * La mínima puesta a mano en Configuración sigue siendo la salida de emergencia.
 */
export const HORAS_AVISO_ANTES_DE_MINIMA = 8;
export const PARTE_ACTUALIZADA_PARA_MINIMA = 0.5;

/** Con menos gente que esto en la última hora, la muestra es muy chica: se mira el último día. */
export const ACTIVOS_PARA_DECIDIR_MINIMA = 3;

/**
 * De quienes están usando la app en Android, ¿cuántos ya tienen `version` o más? Cuenta por PERSONA,
 * con la versión más nueva de sus teléfonos (la misma cuenta que hace el reparto para «app_vieja»).
 * «Usando la app» es haberla abierto en la última hora y, en Driver, también estar CONECTADO con
 * ubicación reciente aunque no la haya abierto: un conductor trabaja horas con la app en segundo
 * plano, y es justo a quien el corte saca del reparto (revisor de calidad, 25 dic 2026).
 * Con menos de tres personas en la última hora (un plazo que vence de madrugada) se mira el último día.
 * Si no hay nadie ni así, no se corta a nadie: puede subir.
 */
export async function yaActualizaron(
  db: D1Database,
  app: AppConVersion,
  version: string,
): Promise<{ activos: number; alDia: number; basta: boolean }> {
  const contar = async (ventana: string) => {
    const { results } = await db
      .prepare(
        `SELECT d.usuario_id, d.version FROM dispositivos d
         WHERE d.app = ?1 AND d.plataforma = 'android' AND d.activo = 1 AND d.version IS NOT NULL
           AND (d.visto_en >= datetime('now', ?2)
                OR (?1 = 'repartidor' AND EXISTS (SELECT 1 FROM repartidores r
                      WHERE r.usuario_id = d.usuario_id AND r.conectado = 1
                        AND r.ubicacion_en >= datetime('now', ?2))))`,
      )
      .bind(app, ventana)
      .all<{ usuario_id: string; version: string }>();
    const personas = new Map<string, boolean>();
    for (const r of results) {
      if (!partesVersion(r.version)) continue;
      const alDia = !versionMenor(r.version, version);
      personas.set(r.usuario_id, alDia || personas.get(r.usuario_id) === true);
    }
    const alDia = [...personas.values()].filter(Boolean).length;
    return { activos: personas.size, alDia };
  };
  let uso = await contar('-1 hour');
  if (uso.activos < ACTIVOS_PARA_DECIDIR_MINIMA) uso = await contar('-1 day');
  return { ...uso, basta: uso.alDia >= uso.activos * PARTE_ACTUALIZADA_PARA_MINIMA };
}

export async function subirVersionPorUso(db: D1Database, env?: Env) {
  const subidas: { app: AppConVersion; ultima: string; minima: string | null }[] = [];
  const alertas: Record<string, 'ok' | 'error'> = {};
  const detalles: Record<string, string> = {};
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
    const f = await db
      .prepare(
        `SELECT ultima, minima, minima_historial, actualizado_por AS aMano, pendiente,
           pendiente_desde IS NOT NULL AND pendiente_desde <= datetime('now') AS cumplido,
           pendiente_desde IS NOT NULL AND pendiente_desde <=
             datetime('now', '-${HORAS_ALERTA_MINIMA_TRABADA} hours') AS vieja
         FROM versiones_app WHERE app = ?`,
      )
      .bind(app)
      .first<{
        ultima: string | null;
        minima: string | null;
        minima_historial: string | null;
        aMano: string | null;
        pendiente: string | null;
        cumplido: number;
        vieja: number;
      }>();
    // La «última» sube con la versión que ya está en la tienda; una puesta a mano más nueva manda.
    let ultima = f?.ultima ?? null;
    if (enTienda && (!ultima || versionMenor(ultima, enTienda))) ultima = enTienda;
    if (!ultima || !partesVersion(ultima)) continue;
    // 22 dic 2026 (Gerencia): la mínima sube hasta la «última» vigente aunque no haya versión nueva
    // (Divoox estaba en última 0.1.104 y mínima vacía). Si el equipo la puso a mano y no hay nada más
    // nuevo, se respeta lo que puso.
    const aMano = ultima === f?.ultima && Boolean(f?.aMano);
    const minimaAntes = f?.minima ?? null;
    let minima = minimaAntes;
    const debeSubir =
      !aMano &&
      MINIMA_SIGUE_A_LA_ULTIMA.has(app) &&
      (!minimaAntes || versionMenor(minimaAntes, ultima));
    // C-MINIMA-CON-AVISO: primero se anuncia. El plazo corre desde que ESTA versión quedó pendiente;
    // si llega otra más nueva antes, el plazo empieza de nuevo para ella.
    const anunciar = debeSubir && f?.pendiente !== ultima;
    const plazoCumplido = debeSubir && !anunciar && Number(f?.cumplido) === 1;
    let frena: 'pocos' | 'ocupados' | null = null;
    if (plazoCumplido) {
      const uso = await yaActualizaron(db, app, ultima);
      if (!uso.basta) frena = 'pocos';
      else if (
        MINIMA_EN_MOMENTO_SEGURO.has(app) &&
        !(await momentoSeguroParaMinima(db, app as 'cliente' | 'restaurante', ultima))
      )
        frena = 'ocupados';
      else minima = ultima;
      // Nunca se fuerza el corte, pero el equipo se entera (una vez, por el canario; otro aviso al
      // resolverse): enseguida si la gente no ha actualizado, y a las 24 horas si es por trabajo en curso.
      const trabada = frena === 'pocos' || (frena === 'ocupados' && Number(f?.vieja) === 1);
      alertas[`version_minima_${app}`] = trabada ? 'error' : 'ok';
      if (trabada)
        detalles[`version_minima_${app}`] =
          frena === 'pocos'
            ? `La versión mínima de ${nombreApp(app)} no subió a ${ultima}: pasaron las ${HORAS_AVISO_ANTES_DE_MINIMA} horas de aviso y solo ${uso.alDia} de ${uso.activos} personas que la están usando ya actualizaron. ` +
              'Espera a que sea al menos la mitad. Si hace falta, se pone la mínima a mano en Configuración.'
            : `La versión mínima de ${nombreApp(app)} lleva más de ${HORAS_ALERTA_MINIMA_TRABADA} horas sin poder subir a ${ultima}: ` +
              'en cada pasada del reloj hay alguien con la app atrasada en un viaje o pedido en curso. No se fuerza el corte. ' +
              'Si hace falta, se pone la mínima a mano en Configuración en un momento tranquilo.';
    } else if (!debeSubir) alertas[`version_minima_${app}`] = 'ok';
    // Mientras corre un plazo nuevo no se dice «recuperado»: la mínima sigue atrás.
    const subio = minima !== minimaAntes;
    if (ultima === f?.ultima && !subio && !anunciar) continue;
    // Lo pendiente se borra al subir; se anota (con su plazo) al anunciar; si no, queda como estaba.
    await db
      .prepare(
        `INSERT INTO versiones_app (app, ultima, minima, minima_historial, actualizado_por, pendiente, pendiente_desde)
         VALUES (?1, ?2, ?3, ?6, NULL, ?4, CASE WHEN ?4 IS NULL THEN NULL
                   ELSE datetime('now', '+${HORAS_AVISO_ANTES_DE_MINIMA} hours') END)
         ON CONFLICT(app) DO UPDATE SET ultima = excluded.ultima, minima = excluded.minima,
           minima_historial = excluded.minima_historial, actualizado_por = NULL, actualizado_en = datetime('now'),
           pendiente = CASE WHEN ?5 = 1 THEN excluded.pendiente ELSE versiones_app.pendiente END,
           pendiente_desde = CASE WHEN ?5 = 1 THEN excluded.pendiente_desde
                                  ELSE versiones_app.pendiente_desde END`,
      )
      .bind(
        app,
        ultima,
        minima,
        anunciar ? ultima : null,
        anunciar || subio ? 1 : 0,
        historialTras(app, f?.minima_historial, minimaAntes, minima),
      )
      .run();
    subidas.push({ app, ultima, minima });
  }
  if (env && Object.keys(alertas).length)
    await alertarCanario(env, db, alertas, detalles).catch((e: unknown) =>
      console.error('versión mínima: aviso al equipo', e),
    );
  return subidas;
}

/** Cuántos teléfonos revisa como mucho cada vuelta, por app (un lote de Expo). */
export const LOTE_AVISO_VERSION = 100;

/**
 * Un aviso por versión nueva, solo a los teléfonos con una versión más vieja, empezando por los
 * que se usaron hace menos (C-MINIMA-CON-AVISO: había más de 900 teléfonos y 100 por pasada sin orden;
 * los que trabajaban esa noche podían esperar horas detrás de teléfonos sin uso). Cada teléfono
 * revisado queda marcado con la versión (aunque ya estuviera al día), así no se vuelve a leer.
 * Si Expo no contestó nada, no se marca y la vuelta siguiente lo intenta otra vez.
 */
export async function avisarVersionNueva(env: Env, db: D1Database) {
  const { results: filas } = await db
    .prepare(
      `SELECT app, ultima,
         CASE WHEN pendiente = ultima AND pendiente_desde > datetime('now')
              THEN CAST(CEIL((julianday(pendiente_desde) - julianday('now')) * 24) AS INTEGER) END AS horas
       FROM versiones_app WHERE ultima IS NOT NULL`,
    )
    .all<{ app: AppConVersion; ultima: string; horas: number | null }>();
  let enviados = 0;
  for (const { app, ultima, horas } of filas) {
    if (!partesVersion(ultima)) continue;
    const { results: telefonos } = await db
      .prepare(
        `SELECT token,usuario_id AS usuarioId,visto_en, version, idioma FROM dispositivos
         WHERE app = ? AND activo = 1 AND version IS NOT NULL
           AND plataforma <> 'ios' AND plataforma <> 'web'
           AND (aviso_version IS NULL OR aviso_version <> ?)
         ORDER BY visto_en DESC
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
        // C-MINIMA-CON-AVISO: mientras corre el plazo, el aviso dice en cuánto será obligatoria.
        // C-LO-NUEVO-EN-TU-APP: en Driver empieza de madrugada, así que no se dice una hora que no es.
        body: !horas
          ? tx.aviso(nombreApp(app))
          : app === 'repartidor'
            ? tx.avisoConMadrugada(nombreApp(app))
            : tx.avisoConPlazo(nombreApp(app), horas),
        data: { tipo: 'actualizar', url: playDeApp(app) },
      };
    });
    const r = await enviarALosTelefonos(env, mensajes);
    if (mensajes.length && r.ok === 0 && !r.rechazados && !r.omitidos) continue;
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
  // (más una por app cuando C-VERSION-SOLA sube su versión, y una por el aviso de mínima trabada).
  escriturasEsperadas:
    (LOTE_AVISO_VERSION + 1) * APPS_CON_VERSION.length + MINIMA_SIGUE_A_LA_ULTIMA.size,
  correr: async (env: Env, db: D1Database) => {
    await subirVersionPorUso(db, env);
    return avisarVersionNueva(env, db);
  },
};

import type { Context, MiddlewareHandler } from 'hono';
import type { AppConVersion } from '@tumbite/compartido';
import type { Env } from './env';
import { type Variables, consultaSesion, leerToken } from './sesion';
import { trabajaConLaApp } from './appVieja';
import { baseDeSesion } from './celdas';
import { sha256 } from './cripto';
import { enIdiomaDePeticion, idiomaDeLaPeticion } from './mensajesEn';

export const MENSAJE_ACTUALIZAR =
  'Hay una versión nueva de la app. Actualízala desde la tienda para seguir.';

/** C-VERSION-MINIMA-POR-PLATAFORMA: lo mismo para el iPhone, que no tiene Google Play. */
export const MENSAJE_ACTUALIZAR_IOS =
  'Hay una versión nueva de la app. Actualízala desde la App Store o TestFlight para seguir.';

/** «cliente/0.3.1» → { app: 'cliente', version: [0, 3, 1] }; cualquier otra cosa → null. */
export function leerCabeceraApp(valor: string | undefined) {
  const m = /^(cliente|repartidor|restaurante)\/(\d+)\.(\d+)\.(\d+)/.exec(valor ?? '');
  if (!m) return null;
  return {
    app: m[1] as AppConVersion,
    version: [Number(m[2]), Number(m[3]), Number(m[4])] as const,
  };
}

/**
 * C-COMPUERTA-SOLO-ANDROID: la plataforma que dice la cabecera («cliente/0.1.0 web» → 'web'), o null
 * si no la dice (el instalador Android del 16 nov no la mandaba).
 */
export function plataformaDeCabeceraApp(valor: string | undefined): string | null {
  return /\s(android|ios|web)\b/.exec(valor ?? '')?.[1] ?? null;
}

/**
 * «cliente=0.2.0,repartidor=0.1.5» (o «0.2.0» para todas) → mínimo por app. C-VERSION-MINIMA-POR-PLATAFORMA:
 * la clave puede llevar plataforma («repartidor@ios=0.1.70», «repartidor@android=0.1.115», «*@ios=…»).
 * Sin plataforma vale para Android y para una cabecera vieja que no la dice, nunca para iOS.
 */
export function minimosDe(
  valor: string | undefined,
): Map<string, readonly [number, number, number]> {
  const r = new Map<string, readonly [number, number, number]>();
  for (const parte of (valor ?? '').split(',')) {
    const p = parte.trim();
    if (!p) continue;
    const [app, ver] = p.includes('=') ? (p.split('=') as [string, string]) : ['*', p];
    const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(ver?.trim() ?? '');
    if (m) r.set(app!.trim(), [Number(m[1]), Number(m[2]), Number(m[3])]);
  }
  return r;
}

/**
 * C-VERSION-MINIMA-POR-PLATAFORMA (17 dic 2026, emergencia): el mínimo que rige para ESTA plataforma.
 * - web: ninguno (siempre es la última publicada).
 * - ios: solo el que diga «app@ios» (o «*@ios»); sin él, el iPhone no se corta nunca. Su número de tienda
 *   (TestFlight, App Store) no se parece al de Google Play: las compilaciones de iPhone mandan «0.1.0».
 * - android, o una cabecera vieja que no dice plataforma: «app@android», o el de siempre («app», «*»).
 */
export function minimoParaPlataforma(
  minimos: ReadonlyMap<string, readonly [number, number, number]>,
  app: string,
  plataforma: string | null,
): readonly [number, number, number] | null {
  if (plataforma === 'web') return null;
  if (plataforma === 'ios') return minimos.get(`${app}@ios`) ?? minimos.get('*@ios') ?? null;
  return (
    (plataforma === 'android'
      ? (minimos.get(`${app}@android`) ?? minimos.get('*@android'))
      : null) ??
    minimos.get(app) ??
    minimos.get('*') ??
    null
  );
}

export function esMenor(a: readonly number[], b: readonly number[]): boolean {
  const [a0 = 0, a1 = 0, a2 = 0] = a;
  const [b0 = 0, b1 = 0, b2 = 0] = b;
  if (a0 !== b0) return a0 < b0;
  if (a1 !== b1) return a1 < b1;
  return a2 < b2;
}

/** La pantalla de actualizar pregunta aquí si ya puede salir: siempre se le contesta. */
const PREGUNTA_DE_LA_PANTALLA = /^\/datos\/(conductor|cliente|comercio)\/trabajo-en-curso$/;
async function estaTrabajando(
  c: Context<{ Bindings: Env; Variables: Variables }>,
  app: AppConVersion,
) {
  const token = leerToken(c);
  const db = baseDeSesion(c.env);
  if (!token || !db || !c.env.DB) return false;
  try {
    const u = await consultaSesion(db, await sha256(token)).first<{ id: string }>();
    return u ? await trabajaConLaApp(c.env.DB, app, u.id) : false;
  } catch (e) {
    console.error('versión mínima: no se pudo saber si está trabajando; no se corta', e);
    return true;
  }
}

/**
 * Versión mínima de cada app (F16 de la auditoría). Las apps mandan `x-tumbite-app: cliente/0.1.0`;
 * si la variable `APP_VERSION_MINIMA` dice que esa versión ya no sirve, TODA la API responde 426
 * con un mensaje claro y la app pide actualizar. La web (sin cabecera) y las rutas públicas no se
 * tocan. Sin variable, nada cambia. El mínimo es por plataforma (`minimoParaPlataforma`).
 * C-ACTUALIZAR-COMO-LOS-GRANDES (26 dic 2026): nunca corta a quien está trabajando: un conductor
 * conectado, o cualquiera con un viaje o pedido en curso. Si no se puede saber, tampoco se corta.
 */
export const versionMinimaApp: MiddlewareHandler<{
  Bindings: Env;
  Variables: Variables;
}> = async (c, next) => {
  const minimos = minimosDe(c.env.APP_VERSION_MINIMA);
  if (!minimos.size) return next();
  const cabecera = c.req.header('x-tumbite-app');
  const cab = leerCabeceraApp(cabecera);
  if (!cab) return next();
  // C-COMPUERTA-SOLO-ANDROID: la web se arma con la versión de app.json (sin número de tienda) y
  // siempre es la última publicada: nunca se le pide «actualiza la app».
  if (plataformaDeCabeceraApp(cabecera) === 'web') return next();
  // C-VERSION-MINIMA-POR-PLATAFORMA: el mínimo de Android no corta al iPhone.
  const minimo = minimoParaPlataforma(minimos, cab.app, plataformaDeCabeceraApp(cabecera));
  if (!minimo || !esMenor(cab.version, minimo)) return next();
  if (PREGUNTA_DE_LA_PANTALLA.test(c.req.path) || (await estaTrabajando(c, cab.app))) return next();
  return c.json(
    {
      error: enIdiomaDePeticion(
        plataformaDeCabeceraApp(cabecera) === 'ios' ? MENSAJE_ACTUALIZAR_IOS : MENSAJE_ACTUALIZAR,
        idiomaDeLaPeticion((n) => c.req.header(n)),
      ),
      campo: 'version',
      actualizar: true,
      codigo: 'actualizar_app',
    },
    426,
  );
};

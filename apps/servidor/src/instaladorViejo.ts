import type { MiddlewareHandler } from 'hono';
import type { Env } from './env';
import type { Variables } from './sesion';
import { esMenor, leerCabeceraApp, plataformaDeCabeceraApp } from './versionApp';
import { enIdiomaDePeticion, idiomaDeLaPeticion } from './mensajesEn';

/**
 * C-INSTALADOR-VIEJO (6 dic 2026, decisión de Gerencia por la apertura de Guayana) — todos los países.
 * El instalador directo de Driver que se repartió desde la página de apps (compilado el 16 nov, sin
 * número de tienda: dice «0.1.0») casi nunca registra el teléfono para avisos: en Venezuela, 7 de 43
 * conductores con esa versión reciben avisos; con la de Google Play, 34 de 37. Y siete de los ocho
 * «conectados fantasma» de Guayana la usaban.
 *
 * Dos pasos, para que nadie pierda trabajo de golpe:
 * 1. Desde ya: al conectarse, el servidor le devuelve el aviso de actualizar en el campo que esa
 *    versión ya pinta (`avisoComida`). Sigue trabajando.
 * 2. Desde DESDE_OBLIGATORIO (miércoles 10 dic 2026, 6:00 de Venezuela): en producción, toda la API
 *    le responde 426 con el mismo pedido y no trabaja hasta actualizar.
 * Toda versión de tienda lleva su número (0.1.<compilación>), así que «menor que 0.1.1» es solo el
 * instalador sin número. El sitio de pruebas y las vistas previas no se tocan (sus APK de pruebas
 * tampoco llevan número).
 */
export const DESDE_OBLIGATORIO = '2026-12-10T10:00:00.000Z';
const MINIMO = [0, 1, 1] as const;

export const MENSAJE_INSTALADOR_VIEJO =
  'Hay una versión nueva de Divoox Driver. Actualízala desde Google Play (busca «Divoox Driver») para recibir viajes y avisos.';
export const MENSAJE_INSTALADOR_BLOQUEADO =
  'Esta versión de Divoox Driver ya no funciona. Instala la nueva desde Google Play (busca «Divoox Driver») para seguir recibiendo viajes.';

/**
 * C-COMPUERTA-SOLO-ANDROID (11 dic 2026, emergencia): el instalador viejo es Android. Era el del
 * 16 nov, que no decía plataforma. La web de Driver («repartidor/0.1.0 web», arma su versión con
 * app.json) y el iPhone NUNCA lo son: el 10 dic la compuerta dejó sin poder registrarse a quien
 * entraba por la página.
 */
export function esPlataformaDelInstaladorViejo(plataforma: string | null | undefined): boolean {
  return plataforma == null || plataforma === 'android';
}

/** ¿La petición viene del instalador directo viejo de Driver? */
export function esInstaladorViejo(cabecera: string | undefined): boolean {
  const c = leerCabeceraApp(cabecera);
  return (
    c?.app === 'repartidor' &&
    esMenor(c.version, MINIMO) &&
    esPlataformaDelInstaladorViejo(plataformaDeCabeceraApp(cabecera))
  );
}

/** Producción: divoox.com o tumbite.com, nunca el sitio de pruebas ni una vista previa. */
export function esHostDeProduccion(host: string): boolean {
  const h = host.toLowerCase().split(':')[0] ?? '';
  return /(^|\.)(divoox|tumbite)\.com$/.test(h) && !h.startsWith('staging.');
}

/** El aviso (paso 1) en el idioma de la petición, o null si no es el instalador viejo. */
export function avisoInstaladorViejo(cabecera: (n: string) => string | undefined): string | null {
  if (!esInstaladorViejo(cabecera('x-tumbite-app'))) return null;
  return enIdiomaDePeticion(MENSAJE_INSTALADOR_VIEJO, idiomaDeLaPeticion(cabecera));
}

/** Paso 2: la compuerta obligatoria, solo en producción y desde la fecha. */
export function compuertaInstaladorViejo(
  ahora: () => number = () => Date.now(),
): MiddlewareHandler<{ Bindings: Env; Variables: Variables }> {
  return async (c, next) => {
    if (ahora() < Date.parse(DESDE_OBLIGATORIO)) return next();
    if (!esInstaladorViejo(c.req.header('x-tumbite-app'))) return next();
    if (!esHostDeProduccion(new URL(c.req.url).host)) return next();
    return c.json(
      {
        error: enIdiomaDePeticion(
          MENSAJE_INSTALADOR_BLOQUEADO,
          idiomaDeLaPeticion((n) => c.req.header(n)),
        ),
        campo: 'version',
        actualizar: true,
      },
      426,
    );
  };
}

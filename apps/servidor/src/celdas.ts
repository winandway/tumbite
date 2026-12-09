import { entornoDeHost } from '@tumbite/compartido';
import type { Env } from './env';
import { COOKIE_SESION } from './sesion';

/**
 * C-BASE-POR-PAIS (9 dic 2026) — todos los países. Ficha: docs/investigaciones-rea/2026-12-09-base-por-pais.md.
 *
 * Cada país con celda propia tiene SU base, con el esquema ENTERO (una celda, como AWS y DoorDash): el
 * mismo código atiende a todas y solo cambia qué base recibe. Esta es la única pieza que elige la base:
 * envuelve la app en la entrada del Worker y le pasa a cada petición una copia del env con `DB` = la base
 * de su país. Las llamadas a base(c) y a c.env.DB no cambian.
 *
 * La base principal (`DB`) es la «celda heredada» (como GitLab Cells): Venezuela y todo país sin celda
 * propia. Una celda solo atiende si su país está en la variable CELDAS_ENCENDIDAS; sin la variable,
 * producción queda idéntica a hoy. Encendida y sin su base conectada: 503, nunca la base de otro país.
 */

/** País → nombre de su base en el sitio (YaDominios Cloud: MAYÚSCULAS, letras, números y guion bajo). */
export const CELDAS = { US: 'DB_US' } as const;
export type PaisConCelda = keyof typeof CELDAS;

/** Cabecera para elegir la celda a mano: SOLO en pruebas, la computadora y las vistas previas. */
export const CABECERA_CELDA = 'x-divoox-celda';

function tieneCelda(pais: string): pais is PaisConCelda {
  return Object.hasOwn(CELDAS, pais);
}

/** El país que lleva un token de sesión («us.XXXX» → US). Los tokens viejos no llevan punto. */
export function paisDelToken(token: string | null | undefined): string | null {
  const m = /^([a-z]{2})\.[A-Za-z0-9_-]+$/.exec(token ?? '');
  return m?.[1] ? m[1].toUpperCase() : null;
}

/** El prefijo que lleva una sesión nueva abierta en una celda («us.»), o nada en la principal. */
export function prefijoDeSesion(env: Pick<Env, 'CELDA'>): string {
  return env.CELDA ? `${env.CELDA.toLowerCase()}.` : '';
}

function tokenDe(req: Request): string | null {
  const auth = req.headers.get('authorization');
  if (auth?.startsWith('Bearer ')) return auth.slice(7).trim() || null;
  const nombre = `${COOKIE_SESION}=`;
  const trozo = (req.headers.get('cookie') ?? '')
    .split(';')
    .map((t) => t.trim())
    .find((t) => t.startsWith(nombre));
  return trozo ? trozo.slice(nombre.length) || null : null;
}

const SUBDOMINIO_PAIS = /^([a-z]{2})\.(?:divoox\.com|tumbite\.com)$/;

/** El país de la petición: token → subdominio → cabecera (solo fuera de producción) → ninguno. */
export function paisDeLaPeticion(req: Request): string | null {
  const delToken = paisDelToken(tokenDe(req));
  if (delToken) return delToken;
  const url = new URL(req.url);
  const host = url.host.toLowerCase().split(':')[0] ?? '';
  const sub = SUBDOMINIO_PAIS.exec(host)?.[1];
  if (sub) return sub.toUpperCase();
  const entorno = entornoDeHost(url.host);
  if (entorno === 'pruebas' || entorno === 'local') {
    const cabecera = req.headers.get(CABECERA_CELDA)?.trim().toUpperCase();
    if (cabecera && /^[A-Z]{2}$/.test(cabecera)) return cabecera;
  }
  return null;
}

function encendidas(env: Env): Set<string> {
  return new Set(
    (env.CELDAS_ENCENDIDAS ?? '')
      .split(',')
      .map((p) => p.trim().toUpperCase())
      .filter(Boolean),
  );
}

/** La base conectada de la celda de un país (una línea por celda). */
function baseDeCelda(env: Env, pais: PaisConCelda): D1Database | undefined {
  switch (pais) {
    case 'US':
      return env.DB_US;
  }
}

export type Eleccion = { env: Env } | { error: string };

/** La base de la petición. Nunca cambia el env original (lo comparten todas las peticiones). */
export function elegirCelda(req: Request, env: Env): Eleccion {
  const pais = paisDeLaPeticion(req);
  if (!pais || !tieneCelda(pais) || !encendidas(env).has(pais)) return { env };
  const base = baseDeCelda(env, pais);
  if (!base) return { error: `la base de ${pais} (${CELDAS.US}) no está conectada` };
  return {
    env: {
      ...env,
      DB: base,
      CELDA: pais,
      // C-VISTA-PREVIA-RAMA: en la vista previa, cada celda tiene su base con su propia marca.
      ...(env.VISTA_PREVIA_BASE
        ? { VISTA_PREVIA_BASE: `${env.VISTA_PREVIA_BASE}-${pais.toLowerCase()}` }
        : {}),
    },
  };
}

type AppFetch = {
  fetch: (req: Request, env: Env, ctx: ExecutionContext) => Response | Promise<Response>;
};

/** La entrada del Worker: elige la celda y le pasa la petición a la app. */
export function crearEntrada(app: AppFetch) {
  return {
    fetch(req: Request, env: Env, ctx: ExecutionContext): Response | Promise<Response> {
      const r = elegirCelda(req, env);
      if ('error' in r) {
        console.error(`celdas: ${r.error}; no se atiende`);
        return Response.json(
          { error: 'El servicio no está disponible en este momento.' },
          { status: 503 },
        );
      }
      return app.fetch(req, r.env, ctx);
    },
  };
}

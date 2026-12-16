import { entornoDeHost } from '@tumbite/compartido';
import { conReintentoOcupada } from './baseOcupada';
import type { Env } from './env';
import { COOKIE_SESION } from './sesion';

/**
 * C-BASE-POR-PAIS (9 dic 2026) — Venezuela y EE. UU. Ficha: docs/investigaciones-rea/2026-12-09-base-por-pais.md.
 *
 * Cada celda tiene SU base, con el esquema ENTERO (como AWS y DoorDash): el mismo código atiende a
 * todas y solo cambia qué base recibe. En Venezuela la celda es el ESTADO (orden de Richard del 9 dic,
 * tarde); en EE. UU., el país. Esta es la única pieza que elige la base: envuelve la app en la entrada
 * del Worker y le pasa a cada petición una copia del env con `DB` = la base de su celda y
 * `DB_CENTRAL` = la principal. Las llamadas a base(c) y a c.env.DB no cambian.
 *
 * La base principal (`DB`) es la CENTRAL (directorio, equipo interno, configuración global) y, hasta que
 * cada estado tenga la suya, la «celda heredada» (como GitLab Cells). Una celda solo atiende si está en
 * la variable CELDAS_ENCENDIDAS; sin la variable, producción queda idéntica a hoy. Encendida y sin su
 * base conectada: 503, nunca la base de otra celda.
 */

/** Celda → nombre de su base en el sitio (YaDominios Cloud: MAYÚSCULAS, letras, números y guion bajo). */
export const CELDAS = {
  US: 'DB_US',
  'VE-MER': 'DB_VE_MERIDA',
  'VE-BOL': 'DB_VE_BOLIVAR',
  'VE-ARA': 'DB_VE_ARAGUA',
  'VE-CAR': 'DB_VE_CARABOBO',
} as const;
export type Celda = keyof typeof CELDAS;
export const LISTA_CELDAS = Object.keys(CELDAS) as Celda[];
const NOMBRE_BASE = new Map<string, string>(Object.entries(CELDAS));

/** Cabecera para elegir la celda a mano: SOLO en pruebas, la computadora y las vistas previas. */
export const CABECERA_CELDA = 'x-divoox-celda';
/** Cabecera con la zona de una petición SIN sesión (registrarse, mirar comercios de una ciudad). */
export const CABECERA_ZONA = 'x-divoox-zona';

export function tieneCelda(celda: string): celda is Celda {
  return Object.hasOwn(CELDAS, celda);
}

/** El prefijo de la celda en el token: su código sin guion, en minúsculas («VE-MER» → «vemer»). */
export function prefijoDeCelda(celda: Celda): string {
  return celda.replace('-', '').toLowerCase();
}
const CELDA_DE_PREFIJO = new Map(LISTA_CELDAS.map((c) => [prefijoDeCelda(c), c]));

/** La celda que lleva un token de sesión («vemer.XXXX» → VE-MER). Los tokens viejos no llevan punto. */
export function celdaDelToken(token: string | null | undefined): Celda | null {
  const m = /^([a-z]{2,5})\.[A-Za-z0-9_-]+$/.exec(token ?? '');
  return (m?.[1] && CELDA_DE_PREFIJO.get(m[1])) || null;
}

/** El prefijo que lleva una sesión nueva abierta en una celda («vemer.»), o nada en la central. */
export function prefijoDeSesion(env: Pick<Env, 'CELDA'>): string {
  return env.CELDA && tieneCelda(env.CELDA) ? `${prefijoDeCelda(env.CELDA)}.` : '';
}

/**
 * Zonas cuyo id no trae su estado (las de antes de la regla «VE-<EST>-<CIUDAD>»). Agua Blanca
 * (Portuguesa) y Caja Seca (Zulia) no están: viven en la central hasta que su estado tenga base.
 */
const ZONA_SIN_ESTADO_EN_EL_ID = new Map<string, Celda>([['VE-NUEVABOLIVIA', 'VE-MER']]);

/** La celda de una zona: zona → estado → base. Sin celda (o desconocida): null, la central. */
export function celdaDeZona(zonaId: string | null | undefined): Celda | null {
  const id = (zonaId ?? '').trim().toUpperCase();
  const fija = ZONA_SIN_ESTADO_EN_EL_ID.get(id);
  if (fija) return fija;
  if (id.startsWith('US-')) return 'US';
  const estado = /^VE-([A-Z]{3})-/.exec(id)?.[1];
  const celda = estado ? `VE-${estado}` : '';
  return tieneCelda(celda) ? celda : null;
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

/**
 * La celda de la petición. CON sesión, manda el token y nada más: un token sin prefijo vive en la
 * central (así el superadmin nunca cae en la base de un estado por una cabecera). SIN sesión:
 * subdominio del país → zona de la petición → cabecera de pruebas (solo fuera de producción).
 */
export function celdaDeLaPeticion(req: Request): Celda | null {
  const token = tokenDe(req);
  if (token) return celdaDelToken(token);
  const url = new URL(req.url);
  const host = url.host.toLowerCase().split(':')[0] ?? '';
  const sub = SUBDOMINIO_PAIS.exec(host)?.[1]?.toUpperCase();
  if (sub && tieneCelda(sub)) return sub;
  const deZona = celdaDeZona(req.headers.get(CABECERA_ZONA));
  if (deZona) return deZona;
  const entorno = entornoDeHost(url.host);
  if (entorno === 'pruebas' || entorno === 'local') {
    const cabecera = req.headers.get(CABECERA_CELDA)?.trim().toUpperCase() ?? '';
    if (tieneCelda(cabecera)) return cabecera;
  }
  return null;
}

export function celdasEncendidas(env: Pick<Env, 'CELDAS_ENCENDIDAS'>): Set<string> {
  return new Set(
    (env.CELDAS_ENCENDIDAS ?? '')
      .split(',')
      .map((p) => p.trim().toUpperCase())
      .filter(Boolean),
  );
}

/** La base conectada de una celda (una línea por celda). */
export function baseDeCelda(env: Env, celda: Celda): D1Database | undefined {
  switch (celda) {
    case 'US':
      return env.DB_US;
    case 'VE-MER':
      return env.DB_VE_MERIDA;
    case 'VE-BOL':
      return env.DB_VE_BOLIVAR;
    case 'VE-ARA':
      return env.DB_VE_ARAGUA;
    case 'VE-CAR':
      return env.DB_VE_CARABOBO;
  }
}

/** La base central (directorio, equipo, configuración global), esté o no la petición en una celda. */
export function baseCentral(env: Pick<Env, 'DB' | 'DB_CENTRAL'>): D1Database | undefined {
  return env.DB_CENTRAL ?? env.DB;
}

export type Eleccion = { env: Env } | { error: string };

/** El env de una celda. Nunca cambia el env original (lo comparten todas las peticiones). */
export function envDeCelda(env: Env, celda: Celda | null): Eleccion {
  if (!celda || !celdasEncendidas(env).has(celda)) return { env };
  const base = baseDeCelda(env, celda);
  if (!base) return { error: `la base de ${celda} (${NOMBRE_BASE.get(celda)}) no está conectada` };
  return {
    env: {
      ...env,
      DB: base,
      DB_CENTRAL: env.DB,
      CELDA: celda,
      // C-VISTA-PREVIA-RAMA: en la vista previa, cada celda tiene su base con su propia marca.
      ...(env.VISTA_PREVIA_BASE
        ? { VISTA_PREVIA_BASE: `${env.VISTA_PREVIA_BASE}-${prefijoDeCelda(celda)}` }
        : {}),
    },
  };
}

/** La base de la petición, por lo que trae (token, subdominio, zona o cabecera de pruebas). */
export function elegirCelda(req: Request, env: Env): Eleccion {
  return envDeCelda(env, celdaDeLaPeticion(req));
}

/** Rutas de entrar SIN sesión: la cuenta puede vivir en cualquier celda; lo dice el directorio. */
const RUTAS_ENTRAR = new Set([
  '/datos/cuentas/entrar',
  '/datos/cuentas/entrar/codigo',
  '/datos/cuentas/entrar/verificar',
]);

/**
 * Directorio central: en qué celda vive cada cuenta. Se escribe una vez al crearla en una celda;
 * una cuenta sin fila vive en la central (todas las de antes de las celdas).
 */
export async function anotarEnDirectorio(
  env: Pick<Env, 'DB' | 'DB_CENTRAL' | 'CELDA'>,
  cuenta: { id: string; correo: string; telefono?: string | null },
): Promise<void> {
  const central = baseCentral(env);
  if (!env.CELDA || !central) return;
  await central
    .prepare(
      `INSERT INTO directorio_cuentas (usuario_id, celda, correo, telefono) VALUES (?, ?, ?, ?)
       ON CONFLICT(usuario_id) DO UPDATE SET celda = excluded.celda, correo = excluded.correo,
         telefono = excluded.telefono`,
    )
    .bind(cuenta.id, env.CELDA, cuenta.correo, cuenta.telefono ?? null)
    .run();
}

async function celdaDelDirectorio(req: Request, env: Env): Promise<Celda | null> {
  if (req.method !== 'POST' || tokenDe(req)) return null;
  if (!RUTAS_ENTRAR.has(new URL(req.url).pathname)) return null;
  const cuerpo = (await req
    .clone()
    .json()
    .catch(() => null)) as { correo?: unknown; telefono?: unknown } | null;
  const correo = typeof cuerpo?.correo === 'string' ? cuerpo.correo.trim() : '';
  const telefono = typeof cuerpo?.telefono === 'string' ? cuerpo.telefono.trim() : '';
  if ((!correo && !telefono) || !env.DB) return null;
  const fila = await env.DB.prepare(
    `SELECT celda FROM directorio_cuentas
      WHERE (? <> '' AND correo = ? COLLATE NOCASE) OR (? <> '' AND telefono = ?) LIMIT 1`,
  )
    .bind(correo, correo, telefono, telefono)
    .first<{ celda: string }>()
    .catch(() => null);
  return fila && tieneCelda(fila.celda) ? fila.celda : null;
}

type AppFetch = {
  fetch: (req: Request, env: Env, ctx: ExecutionContext) => Response | Promise<Response>;
};

const noDisponible = () =>
  Response.json({ error: 'El servicio no está disponible en este momento.' }, { status: 503 });

/** C-BASE-OCUPADA: el env con cada base envuelta (siempre la misma envoltura por base). */
export function conBasesConReintento(env: Env): Env {
  return {
    ...env,
    DB: conReintentoOcupada(env.DB),
    DB_CENTRAL: conReintentoOcupada(env.DB_CENTRAL),
    DB_US: conReintentoOcupada(env.DB_US),
    DB_VE_MERIDA: conReintentoOcupada(env.DB_VE_MERIDA),
    DB_VE_BOLIVAR: conReintentoOcupada(env.DB_VE_BOLIVAR),
    DB_VE_ARAGUA: conReintentoOcupada(env.DB_VE_ARAGUA),
    DB_VE_CARABOBO: conReintentoOcupada(env.DB_VE_CARABOBO),
  };
}

/** La entrada del Worker: elige la celda y le pasa la petición a la app. */
export function crearEntrada(app: AppFetch) {
  return {
    async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
      let celda = celdaDeLaPeticion(req);
      // Entrar sin sesión: solo con alguna celda encendida se consulta el directorio (apagadas, cero
      // lecturas de más: producción idéntica a hoy).
      if (!celda && celdasEncendidas(env).size) celda = await celdaDelDirectorio(req, env);
      const r = envDeCelda(env, celda);
      if ('error' in r) {
        console.error(`celdas: ${r.error}; no se atiende`);
        return noDisponible();
      }
      // C-BASE-OCUPADA: toda base de la petición repite UNA vez la lectura que choca con la saturación.
      return app.fetch(req, conBasesConReintento(r.env), ctx);
    },
  };
}

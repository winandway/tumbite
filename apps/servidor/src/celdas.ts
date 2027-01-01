import { entornoDeHost } from '@tumbite/compartido';
import { conReintentoOcupada } from './baseOcupada';
import { enIdiomaDePeticion, idiomaDeLaPeticion } from './mensajesEn';
import { ErrorDatos } from './validar';
import { TERRITORIOS_VE, type TerritorioVE, territorioDeRegion } from './territorios';
import {
  celdasEnCorte,
  celdasEnPausa,
  respuestaEnCorte,
  respuestaEnPausa,
  rutaSiempreAbierta,
} from './pausaEstados';
import type { Env } from './env';
import type { FotoGlobal } from './replicaGlobal';
import { celdaDelAvisoDePago } from './avisoDePago';
import { remitenteDetenido } from './baseDelRemitente';
import { anotarEntorno } from './basesDelPais';
import { LLAVE_DE_API, esEnlacePublico, noEstabaAqui } from './enlacesPublicos';
import { escribirYSubir, tablaQueSube } from './subeALaCentral';
import { COOKIE_SESION, DIAS_RESCATE_SESION } from './sesion';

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

/**
 * Celda → nombre de su base en el sitio (YaDominios Cloud: MAYÚSCULAS, letras, números y guion bajo).
 * C-TERRITORIOS-VE (16 dic 2026): los 25 territorios de Venezuela (`territorios.ts`) y EE. UU.
 */
export const CELDAS = {
  US: 'DB_US',
  ...(Object.fromEntries(TERRITORIOS_VE.map((t) => [t.celda, t.base])) as {
    [T in TerritorioVE as T['celda']]: T['base'];
  }),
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

/**
 * La celda que lleva un token de sesión («vemer.XXXX» → VE-MER). Los tokens viejos no llevan punto. El
 * prefijo admite números (`vecar2`): un estado lleno se parte dentro del mismo estado.
 */
export function celdaDelToken(token: string | null | undefined): Celda | null {
  const m = /^([a-z0-9]{2,8})\.[A-Za-z0-9_-]+$/.exec(token ?? '');
  return (m?.[1] && CELDA_DE_PREFIJO.get(m[1])) || null;
}

/** El prefijo que lleva una sesión nueva abierta en una celda («vemer.»), o nada en la central. */
export function prefijoDeSesion(env: Pick<Env, 'CELDA' | 'CELDA_SESION'>): string {
  const celda = env.CELDA_SESION ?? env.CELDA;
  return celda && tieneCelda(celda) ? `${prefijoDeCelda(celda)}.` : '';
}

/**
 * Zonas cuyo id no trae su estado (las de antes de la regla «VE-<EST>-<CIUDAD>»), según su estado en
 * `zonas.region` (producción, 15 dic 2026). Solo sirve mientras la zona no tenga su `region` escrita:
 * el catálogo normalizado (scripts/celdas/normalizar-catalogo.mjs) manda.
 */
const ZONA_SIN_ESTADO_EN_EL_ID = new Map<string, Celda>([
  // Mérida (estado L en `zonas.region`).
  ['VE-NUEVABOLIVIA', 'VE-MER'],
  ['VE-MERIDA', 'VE-MER'],
  ['VE-GUACHIZON', 'VE-MER'],
  ['VE-AGUABLANCA', 'VE-MER'],
  // Carabobo (estado G): Guacara, Bejuma, Mariara y Miranda (el MUNICIPIO de Carabobo, no el estado).
  ['VE-GUACARA', 'VE-CAR'],
  ['VE-BEJUMA', 'VE-CAR'],
  ['VE-MARIARA', 'VE-CAR'],
  ['VE-MIRANDA', 'VE-CAR'],
]);

/**
 * La celda de una zona: zona → estado → base. C-TERRITORIOS-VE: manda el estado OFICIAL guardado en
 * `zonas.region` (letra ISO o código largo), nunca el nombre. Sin `region` escrita, la regla vieja
 * del id («VE-CAR-…») o la lista fija. Sin celda: null, la central. Las zonas de EE. UU., «US».
 */
export function celdaDeZona(
  zonaId: string | null | undefined,
  region?: string | null,
): Celda | null {
  const id = (zonaId ?? '').trim().toUpperCase();
  if (id.startsWith('US-')) return 'US';
  if (region && id.startsWith('VE')) {
    const t = territorioDeRegion(region);
    if (t) return t.celda;
  }
  const fija = ZONA_SIN_ESTADO_EN_EL_ID.get(id);
  if (fija) return fija;
  const estado = /^VE-([A-Z]{3})-/.exec(id)?.[1];
  const celda = estado ? `VE-${estado}` : '';
  return tieneCelda(celda) ? celda : null;
}

/**
 * C-VIAJE-EN-SU-ESTADO (16 dic 2026, plan territorial V4.1: «pedidos y viajes se guardan en el
 * territorio donde empieza la operación») y C-MODO-VISITANTE (18 dic 2026) — Venezuela y todos. Un
 * viaje o un pedido vive en la base del estado donde EMPIEZA, que es donde están sus conductores.
 * La entrada ya llevó la cuenta a esa base (la cuenta viaja con la persona); si esta guardia salta, es
 * que la cuenta todavía no alcanzó a llegar (la mudanza falló o va en camino). Nunca se le dice a nadie
 * que pida «en el estado de su cuenta» (eso era el 409 «fuera_de_su_estado», retirado): se le pide
 * reintentar en unos segundos y el reintento vuelve a pasar por la entrada, que la lleva. Así nunca nace
 * un viaje que ningún conductor del lugar vería. Con todos los estados apagados no cambia nada.
 */
export async function exigirOperacionEnSuEstado(env: Env, zonaId: string): Promise<void> {
  const encendidas = celdasEncendidas(env);
  if (!encendidas.size) return;
  const deLaZona = await celdaDeZonaConCatalogo(env, zonaId);
  const destino = deLaZona && encendidas.has(deLaZona) ? deLaZona : null;
  const atiende = env.CELDA && encendidas.has(env.CELDA as Celda) ? env.CELDA : null;
  if (destino === atiende) return;
  console.error(
    `celdas: la operación de ${zonaId} llegó a ${atiende ?? EN_LA_CENTRAL} y no a ${destino ?? EN_LA_CENTRAL}; se pide reintentar`,
  );
  throw new ErrorDatos(MENSAJE_CUENTA_EN_CAMINO, 'zona', 503, CODIGO_CUENTA_EN_CAMINO);
}
export const CODIGO_CUENTA_EN_CAMINO = 'cuenta_en_camino';
export const MENSAJE_CUENTA_EN_CAMINO =
  'Estamos preparando tu cuenta en esta ciudad. Intenta de nuevo en unos segundos.';

/** C-TERRITORIOS-VE: zona → estado de todo el catálogo de la central, con memoria de 5 minutos. */
let catalogo: { mapa: Map<string, string | null>; hasta: number } | null = null;
export function olvidarCatalogoZonas(): void {
  catalogo = null;
}
export async function celdaDeZonaConCatalogo(
  env: Pick<Env, 'DB'>,
  zonaId: string | null | undefined,
): Promise<Celda | null> {
  const id = (zonaId ?? '').trim();
  if (!id) return null;
  if (!catalogo || catalogo.hasta < Date.now()) {
    let filas: { id: string; region: string | null }[] | null = null;
    try {
      if (env.DB)
        filas = (
          await env.DB.prepare('SELECT id, region FROM zonas').all<{
            id: string;
            region: string | null;
          }>()
        ).results;
    } catch (e) {
      // Sin catálogo se sigue con la regla del id: nunca se frena una petición por esto.
      console.error('celdas: no se pudo leer el catálogo de zonas', e);
    }
    if (filas)
      catalogo = { mapa: new Map(filas.map((f) => [f.id, f.region])), hasta: Date.now() + 300_000 };
  }
  return celdaDeZona(id, catalogo?.mapa.get(id) ?? null);
}

/**
 * C-COLAS-DE-TODOS-LOS-ESTADOS (18 dic 2026): la galleta del panel del Gerente de Zona (y de su Gerente
 * de Operaciones). La entrada la lee como cualquier sesión: así el Gerente de un estado encendido sigue
 * en SU base. Es la misma que `COOKIE_AGENTE` de las rutas del Gerente (lo cuida una prueba).
 */
export const COOKIE_GERENTE = 'divoox_agente';

function galletaDe(req: Request, nombre: string): string | null {
  const trozo = (req.headers.get('cookie') ?? '')
    .split(';')
    .map((t) => t.trim())
    .find((t) => t.startsWith(`${nombre}=`));
  return trozo ? trozo.slice(nombre.length + 1) || null : null;
}

function tokenDe(req: Request): string | null {
  const auth = req.headers.get('authorization');
  if (auth?.startsWith('Bearer ')) return auth.slice(7).trim() || null;
  return galletaDe(req, COOKIE_SESION) ?? galletaDe(req, COOKIE_GERENTE);
}

/** La entrada del Gerente por su celular: se atiende en la base donde vive su panel. */
const ENTRADA_GERENTE = '/datos/agent/login/phone';
async function baseDelGerentePorCelular(env: Env, req: Request): Promise<Celda | null | undefined> {
  const encendidas = listaEncendidas(env).filter((c) => baseDeCelda(env, c));
  if (!encendidas.length || !env.DB) return undefined;
  const cuerpo = (await req
    .clone()
    .json()
    .catch(() => null)) as { telefono?: unknown } | null;
  const telefono = typeof cuerpo?.telefono === 'string' ? cuerpo.telefono : '';
  if (telefono.replace(/\D/g, '').length < 7) return undefined;
  const [{ agentePorCelular }, { operadorPorCelular }] = await Promise.all([
    import('./gerentePanel'),
    import('./gerentesOperaciones'),
  ]);
  const esta = async (db: D1Database) =>
    Boolean(
      (await agentePorCelular(db, telefono, 'id, telefono').catch(() => null)) ??
      (await operadorPorCelular(db, telefono).catch(() => null)),
    );
  if (await esta(env.DB)) return null;
  for (const c of encendidas) if (await esta(baseDeCelda(env, c)!)) return c;
  return undefined;
}

const SUBDOMINIO_PAIS = /^([a-z]{2})\.(?:divoox\.com|tumbite\.com)$/;

/** Valor de la cabecera de celda para que el equipo mire TODOS los estados a la vez (solo lecturas). */
export const TODAS = 'TODAS';
/** Valor de la cabecera de celda para mirar la central (la celda heredada). */
export const CENTRAL = 'CENTRAL';

/**
 * A dónde va una petición. La sesión vive en la base de su token (su celda de origen); los datos, en
 * la base que pide la mirada del equipo, o en la misma de la sesión. `todas`: una lectura del equipo
 * que recorre la central y cada celda encendida y junta las respuestas.
 */
export type Destino = {
  sesion: Celda | null;
  datos: Celda | null;
  todas: boolean;
  /** C-COMIDA-DEL-VISITANTE: los datos son los del lugar que se mira (el catálogo), no una mirada del equipo. */
  lugar?: boolean;
  /** C-EQUIPO-EN-LA-BASE-DE-LA-CUENTA: si la central no tiene la fila (404), se busca en cada estado. */
  buscarEnLosEstados?: boolean;
};

/**
 * Sin sesión: subdominio del país; la zona de la cabecera solo para LEER (mirar los comercios de una
 * ciudad); y en pruebas, la computadora y las vistas previas, también la celda a mano.
 * C-CELDA-LA-DECIDE-EL-SERVIDOR (16 dic 2026): en producción ninguna cabecera del teléfono elige dónde
 * se ESCRIBE; la base de una cuenta nueva la decide el servidor con la zona que él valida
 * (`celdaDelRegistro`).
 */
function celdaSinSesion(req: Request): Celda | null {
  const url = new URL(req.url);
  const host = url.host.toLowerCase().split(':')[0] ?? '';
  const sub = SUBDOMINIO_PAIS.exec(host)?.[1]?.toUpperCase();
  if (sub && tieneCelda(sub)) return sub;
  const entorno = entornoDeHost(url.host);
  const deAMano = entorno === 'pruebas' || entorno === 'local';
  // Mirar los comercios de una ciudad (solo lectura) sí puede ir a su estado; escribir, nunca.
  if (deAMano || req.method === 'GET' || req.method === 'HEAD') {
    const deZona = celdaDeZona(req.headers.get(CABECERA_ZONA));
    if (deZona) return deZona;
  }
  if (deAMano) {
    const cabecera = req.headers.get(CABECERA_CELDA)?.trim().toUpperCase() ?? '';
    if (tieneCelda(cabecera)) return cabecera;
  }
  return null;
}

/**
 * El destino de la petición. CON sesión, el token dice dónde vive la sesión y nada más la cambia: la
 * zona de la petición se ignora (el superadmin nunca cae en un estado por una zona). La cabecera de
 * celda, con sesión, es la MIRADA del equipo: pide los datos de otra celda (o de todas). La app la
 * acepta solo si la sesión es del equipo interno o de un Gerente de una zona de esa celda; a
 * cualquier otra cuenta le responde 403 (sesion.ts, `exigirMirada`).
 */
export function destinoDeLaPeticion(req: Request): Destino {
  const token = tokenDe(req);
  if (!token) {
    const celda = celdaSinSesion(req);
    return { sesion: celda, datos: celda, todas: false };
  }
  const sesion = celdaDelToken(token);
  const mirada = req.headers.get(CABECERA_CELDA)?.trim().toUpperCase() ?? '';
  if (mirada === TODAS) return { sesion, datos: sesion, todas: req.method === 'GET' };
  if (mirada === CENTRAL) return { sesion, datos: null, todas: false };
  if (tieneCelda(mirada)) return { sesion, datos: mirada, todas: false };
  return { sesion, datos: sesion, todas: false };
}

/** La celda de los datos de la petición (la que atiende). */
export function celdaDeLaPeticion(req: Request): Celda | null {
  return destinoDeLaPeticion(req).datos;
}

export function celdasEncendidas(env: Pick<Env, 'CELDAS_ENCENDIDAS'>): Set<string> {
  return new Set(
    (env.CELDAS_ENCENDIDAS ?? '')
      .split(',')
      .map((p) => p.trim().toUpperCase())
      .filter(Boolean),
  );
}

/** Las celdas encendidas, en el orden fijo de CELDAS. */
export function listaEncendidas(env: Pick<Env, 'CELDAS_ENCENDIDAS'>): Celda[] {
  const on = celdasEncendidas(env);
  return LISTA_CELDAS.filter((c) => on.has(c));
}

/** La base conectada de una celda (la de su nombre en `CELDAS`). */
export function baseDeCelda(env: Env, celda: Celda): D1Database | undefined {
  const nombre = NOMBRE_BASE.get(celda);
  return nombre ? (Reflect.get(env, nombre) as D1Database | undefined) : undefined;
}

/** La base central (directorio, equipo, configuración global), esté o no la petición en una celda. */
export function baseCentral(env: Pick<Env, 'DB' | 'DB_CENTRAL'>): D1Database | undefined {
  return env.DB_CENTRAL ?? env.DB;
}

/** La base donde vive la sesión de la petición (la de su token). */
export function baseDeSesion(env: Pick<Env, 'DB' | 'DB_SESION'>): D1Database | undefined {
  return env.DB_SESION ?? env.DB;
}

/** ¿La petición mira una celda que no es la de su sesión? (la mirada del equipo). */
export function esMirada(env: Pick<Env, 'CELDA' | 'CELDA_SESION'>): boolean {
  return (env.CELDA ?? null) !== (env.CELDA_SESION ?? null);
}

export type Eleccion = { env: Env } | { error: string };

/**
 * El env de un destino. Nunca cambia el env original (lo comparten todas las peticiones). Con las dos
 * celdas apagadas (o en la central), el env de siempre: producción idéntica a hoy.
 */
export function envDeDestino(env: Env, d: Pick<Destino, 'sesion' | 'datos' | 'lugar'>): Eleccion {
  const on = celdasEncendidas(env);
  const datos = d.datos && on.has(d.datos) ? d.datos : null;
  const sesion = d.sesion && on.has(d.sesion) ? d.sesion : null;
  if (!datos && !sesion) return { env };
  const baseDatos = datos ? baseDeCelda(env, datos) : env.DB;
  if (datos && !baseDatos)
    return { error: `la base de ${datos} (${NOMBRE_BASE.get(datos)}) no está conectada` };
  const baseSesion = sesion ? baseDeCelda(env, sesion) : env.DB;
  if (sesion && !baseSesion)
    return { error: `la base de ${sesion} (${NOMBRE_BASE.get(sesion)}) no está conectada` };
  return {
    env: {
      ...env,
      DB: baseDatos && env.DB ? conTopesEnLaCentral(baseDatos, env.DB) : baseDatos,
      DB_CENTRAL: env.DB,
      DB_SESION: baseSesion,
      CELDA: datos ?? undefined,
      CELDA_SESION: sesion ?? undefined,
      LECTURA_DEL_LUGAR: d.lugar && datos !== sesion ? '1' : undefined,
      // C-VISTA-PREVIA-RAMA: en la vista previa, cada celda tiene su base con su propia marca.
      ...(env.VISTA_PREVIA_BASE && datos
        ? { VISTA_PREVIA_BASE: `${env.VISTA_PREVIA_BASE}-${prefijoDeCelda(datos)}` }
        : {}),
    },
  };
}

/**
 * C-TOPES-IA-EN-LA-CENTRAL (18 dic 2026, antes de mudar Carabobo) — todos los países. Los topes diarios
 * de gasto en IA (Camila, Divoox One, la verificación de documentos y el catálogo) son UNO para toda la
 * plataforma: si cada estado contara el suyo, el tope de 1 USD de Camila valdría 1 USD por base. Toda
 * sentencia que nombra una de esas tablas va a la central, aunque la petición atienda un estado.
 * También el buzón de soporte (`camila_correo_dia`): un solo tope de correos, y sus fallos los lee el canario.
 */
export const TABLAS_TOPE_IA =
  /\b(camila_gasto|one_gasto|casos_soporte_gasto|verificacion_ia_gasto|catalogo_ia_gasto|camila_correo_dia)\b/i;
const ESTRUCTURA =
  /^\s*(ALTER|CREATE|DROP|PRAGMA|REINDEX|ANALYZE)\b|\bpragma_[a-z_]+\s*\(|\bsqlite_(master|schema)\b/i;
const DE_LA_CENTRAL = new WeakSet<D1PreparedStatement>();
const CON_TOPES = new WeakMap<D1Database, WeakMap<D1Database, D1Database>>();
/** C-ESTADO-ESCRIBE-GLOBAL-SUBE: la sentencia de verdad y la tabla global que escribe. */
const QUE_SUBEN = new WeakMap<object, { real: D1PreparedStatement; tabla: string }>();
/** La misma base, sin subir nada (el esquema y las semillas del arranque corren en cada base). */
const SIN_SUBIR = new WeakMap<D1Database, D1Database>();
export const baseSinSubir = (db: D1Database): D1Database => SIN_SUBIR.get(db) ?? db;

function queSube(
  real: D1PreparedStatement,
  tabla: string,
  estado: D1Database,
  central: D1Database,
): D1PreparedStatement {
  const correr = async () =>
    (await escribirYSubir(estado, central, [real], new Set([tabla])))[0] as D1Result;
  const p = new Proxy(real, {
    get(t, prop) {
      if (prop === 'bind')
        return (...a: unknown[]) => queSube(t.bind(...a), tabla, estado, central);
      if (prop === 'run' || prop === 'all') return correr;
      if (prop === 'first')
        return async (columna?: string) => {
          const fila = ((await correr()).results?.[0] ?? null) as Record<string, unknown> | null;
          return fila && columna ? (Reflect.get(fila, columna) ?? null) : fila;
        };
      const v = Reflect.get(t, prop, t) as unknown;
      return typeof v === 'function' ? (v as (...x: unknown[]) => unknown).bind(t) : v;
    },
  });
  QUE_SUBEN.set(p, { real, tabla });
  return p;
}
const CON_TOPES_SIN_SUBIR: typeof CON_TOPES = new WeakMap();
export function conTopesEnLaCentral(
  estado: D1Database,
  central: D1Database,
  sube = true,
): D1Database {
  if (estado === central) return estado;
  const memoria = sube ? CON_TOPES : CON_TOPES_SIN_SUBIR;
  let porCentral = memoria.get(estado);
  const ya = porCentral?.get(central);
  if (ya) return ya;
  const envuelta = new Proxy(estado, {
    get(t, prop) {
      if (prop === 'prepare')
        return (sql: string) => {
          // La forma de las tablas (el esquema de cada base) sigue en la base del estado: solo lo que lee
          // o escribe filas del tope va a la central.
          if (!TABLAS_TOPE_IA.test(sql) || ESTRUCTURA.test(sql)) {
            const tabla = sube ? tablaQueSube(sql) : null;
            return tabla ? queSube(t.prepare(sql), tabla, t, central) : t.prepare(sql);
          }
          const st = central.prepare(sql);
          DE_LA_CENTRAL.add(st);
          return st;
        };
      if (prop === 'batch')
        return (stmts: D1PreparedStatement[]) => {
          const deLaCentral = stmts.filter((x) => DE_LA_CENTRAL.has(x)).length;
          if (!deLaCentral) {
            const tablas = new Set(stmts.flatMap((x) => QUE_SUBEN.get(x)?.tabla ?? []));
            if (!tablas.size) return t.batch(stmts);
            const reales = stmts.map((x) => QUE_SUBEN.get(x)?.real ?? x);
            return escribirYSubir(t, central, reales, tablas);
          }
          if (deLaCentral === stmts.length) return central.batch(stmts);
          return Promise.reject(
            new Error(
              'C-TOPES-IA-EN-LA-CENTRAL: un lote no puede mezclar el tope de IA con otras tablas',
            ),
          );
        };
      const v = Reflect.get(t, prop, t) as unknown;
      return typeof v === 'function' ? (v as (...x: unknown[]) => unknown).bind(t) : v;
    },
  });
  if (!porCentral) memoria.set(estado, (porCentral = new WeakMap()));
  porCentral.set(central, envuelta);
  return envuelta;
}

/** El env de una celda (la sesión y los datos en la misma). */
export function envDeCelda(env: Env, celda: Celda | null): Eleccion {
  return envDeDestino(env, { sesion: celda, datos: celda });
}

/** La base de la petición, por lo que trae (token, mirada, subdominio, zona o cabecera de pruebas). */
export function elegirCelda(req: Request, env: Env): Eleccion {
  return envDeDestino(env, destinoDeLaPeticion(req));
}

/**
 * Rutas SIN sesión que nombran una cuenta por su correo o su celular: entrar y recuperar la clave. La
 * cuenta puede vivir en cualquier celda; lo dice el directorio central.
 */
const RUTAS_POR_DIRECTORIO = new Set([
  '/datos/cuentas/entrar',
  '/datos/cuentas/entrar/codigo',
  '/datos/cuentas/entrar/verificar',
  '/datos/cuentas/recuperar',
  '/datos/cuentas/recuperar/codigo',
  '/datos/cuentas/recuperar/verificar',
  '/datos/cuentas/recuperar/nueva',
  '/datos/cuentas/olvide',
  '/datos/cuentas/restablecer',
]);

/**
 * Directorio central: en qué celda vive cada cuenta, con su correo y su celular de hoy. Se escribe al
 * crearla en una celda y cada vez que cambia su correo o su celular; una cuenta sin fila vive en la
 * central (todas las de antes de las celdas).
 */
export async function anotarEnDirectorio(
  env: Pick<Env, 'DB' | 'DB_CENTRAL' | 'CELDA' | 'CELDA_SESION'>,
  cuenta: { id: string; correo: string; telefono?: string | null },
): Promise<void> {
  const central = baseCentral(env);
  const celda = env.CELDA_SESION ?? env.CELDA;
  if (!celda || !central) return;
  await central
    .prepare(
      `INSERT INTO directorio_cuentas (usuario_id, celda, correo, telefono) VALUES (?, ?, ?, ?)
       ON CONFLICT(usuario_id) DO UPDATE SET celda = excluded.celda, correo = excluded.correo,
         telefono = excluded.telefono`,
    )
    .bind(cuenta.id, celda, cuenta.correo, cuenta.telefono ?? null)
    .run();
}

/**
 * Pone al día el directorio cuando una cuenta de una celda cambia su correo o su celular (si no, al
 * volver a entrar con el dato nuevo, el directorio no la encontraría). Lee la fila en la base de los
 * DATOS de la petición: sirve igual cuando la persona cambia lo suyo y cuando el equipo lo corrige
 * mirando su celda. En la central no hace nada (sus cuentas no tienen fila en el directorio).
 */
export async function refrescarDirectorio(
  env: Pick<Env, 'DB' | 'DB_CENTRAL' | 'CELDA'>,
  usuarioId: string,
): Promise<void> {
  const celda = env.CELDA;
  if (!celda || !env.DB) return;
  const u = await env.DB.prepare('SELECT id, correo, telefono FROM usuarios WHERE id = ?')
    .bind(usuarioId)
    .first<{ id: string; correo: string; telefono: string | null }>();
  if (u) await anotarEnDirectorio({ ...env, CELDA_SESION: celda }, u);
}

/**
 * ¿Ese correo o ese celular ya tienen cuenta en OTRA base? El índice único de cada base no ve las
 * demás: sin esto, una persona de la central podía abrir una segunda cuenta en un estado. Busca en el
 * directorio (las cuentas de las celdas) y en la central (las de antes). Sin celdas, no lee nada.
 */
export async function tomadoEnOtraBase(
  env: Pick<Env, 'DB' | 'DB_CENTRAL' | 'CELDA' | 'CELDA_SESION' | 'CELDAS_ENCENDIDAS'>,
  dato: { correo?: string | null; telefono?: string | null },
): Promise<boolean> {
  const central = baseCentral(env);
  if (!central || !celdasEncendidas(env).size) return false;
  const correo = dato.correo?.trim() ?? '';
  const telefono = dato.telefono?.trim() ?? '';
  if (!correo && !telefono) return false;
  const aqui = env.CELDA_SESION ?? env.CELDA ?? null;
  const enDirectorio = await central
    .prepare(
      `SELECT 1 AS si FROM directorio_cuentas
        WHERE ((? <> '' AND correo = ? COLLATE NOCASE) OR (? <> '' AND telefono = ?))
          AND celda IS NOT ? LIMIT 1`,
    )
    .bind(correo, correo, telefono, telefono, aqui)
    .first<{ si: number }>();
  if (enDirectorio) return true;
  // La central misma: solo si la petición NO está en ella (allí ya lo mira su índice único).
  if (!aqui || central === env.DB) return false;
  const enCentral = await central
    .prepare(
      `SELECT 1 AS si FROM usuarios
        WHERE clave_hash <> '!reflejo'
          AND ((? <> '' AND correo = ? COLLATE NOCASE) OR (? <> '' AND telefono = ?)) LIMIT 1`,
    )
    .bind(correo, correo, telefono, telefono)
    .first<{ si: number }>();
  return Boolean(enCentral);
}

async function celdaDelDirectorio(req: Request, env: Env): Promise<Celda | null> {
  if (req.method !== 'POST' || tokenDe(req)) return null;
  if (!RUTAS_POR_DIRECTORIO.has(new URL(req.url).pathname)) return null;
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

/**
 * El lote de ubicaciones del Worker de tiempo real trae su zona en el cuerpo: va a la celda de esa
 * zona (los conductores de Carabobo están en la base de Carabobo).
 */
const RUTA_LOTE_UBICACIONES = '/datos/interno/ubicaciones/lote';
/** La ruta que crea una cuenta: su base la decide el servidor, con la zona del registro. */
export const RUTA_REGISTRO = '/datos/cuentas/registro';

/**
 * C-CELDA-LA-DECIDE-EL-SERVIDOR: la celda donde nace una cuenta. La zona la calcula la MISMA pieza que
 * usa el registro (`zonaDelRegistro`: el lugar que dijo la persona, validado con el territorio, o la
 * ubicación de la red), leyendo las zonas en la central. Sin zona, o con su estado apagado: la central.
 */
export async function celdaDelRegistro(req: Request, env: Env): Promise<Celda | null> {
  if (req.method !== 'POST' || new URL(req.url).pathname !== RUTA_REGISTRO || !env.DB) return null;
  const cuerpo = await req
    .clone()
    .json()
    .catch(() => null);
  // Se carga aquí: el registro arrastra el territorio y la entrada tiene que seguir liviana.
  const { zonaDelCuerpoDeRegistro } = await import('./zonaDelRegistro');
  const zona = await zonaDelCuerpoDeRegistro(
    env.DB,
    cuerpo,
    (req as { cf?: { latitude?: unknown; longitude?: unknown } }).cf,
    entornoDeHost(new URL(req.url).host) === 'produccion',
  ).catch((e: unknown) => {
    console.error('celdas: no se pudo saber la zona del registro; nace en la central', e);
    return null;
  });
  const celda = await celdaDeZonaConCatalogo(env, zona);
  return celda && celdasEncendidas(env).has(celda) ? celda : null;
}

async function celdaDelLote(req: Request, env: Env): Promise<Celda | null> {
  if (req.method !== 'POST' || new URL(req.url).pathname !== RUTA_LOTE_UBICACIONES) return null;
  const cuerpo = (await req
    .clone()
    .json()
    .catch(() => null)) as { zona?: unknown } | null;
  return typeof cuerpo?.zona === 'string' ? celdaDeZonaConCatalogo(env, cuerpo.zona) : null;
}

/**
 * Las rutas del reloj (sin sesión, con su secreto o su firma): corren en la central y, después, en
 * cada celda encendida, cada una sobre SU base (sus ofertas, sus cobros, sus avisos, su respaldo).
 */
export const RUTAS_DEL_RELOJ = new Set(['/datos/reloj', '/datos/interno/reloj', '/datos/respaldo']);

type AppFetch = {
  fetch: (req: Request, env: Env, ctx: ExecutionContext) => Response | Promise<Response>;
};

const noDisponible = () =>
  Response.json({ error: 'El servicio no está disponible en este momento.' }, { status: 503 });

/**
 * Las claves numéricas que se SUMAN al juntar las celdas (cuentas de cosas). Distinguen mayúsculas a
 * propósito: «minimoSubtotal» es un ajuste, no un conteo.
 */
const SE_SUMA =
  /^(n|total|totales|cantidad|pendientes|conteo|cuantos|cuantas|count|urgentes|enRojo|faltan|abiertos|vivos|problemas|conductores|clientes|repartidores|restaurantes|personas|cuentas|registros|directo|aprobados|primerViaje|clientesPrimerViaje|conCelular|celulares|pedidos|viajes|seQuedan|vehiculos|conectados|entregados|enCurso|cancelados|terminan)$|^(total|cantidad|num|conteo|sin|repartidores|restaurantes)[A-Z0-9_]|_n$/;
/** En una fila de conteo (una por día, por paso, por ciudad), también: cuántos llegaron por Meta o por código. */
const SE_SUMA_EN_FILA = /^(meta|codigo)$/;
/**
 * C-COLAS-DE-TODOS-LOS-ESTADOS (18 dic 2026): dentro de estos objetos todo número es un conteo (las
 * bandejas de Verificaciones, los contadores de Pedidos, los tickets abiertos por grupo, las personas del
 * tablero) y se suma.
 */
const CONTENEDOR_DE_CONTEOS =
  /^(totales|total|contadores|conteos|abiertosPorGrupo|personas|conductores|clientes)$/;
/**
 * Filas sin id que cuentan algo por una dimensión (el menú por clave, el resumen por moneda, el embudo
 * por paso, el tablero por día, la flota por grupo): la misma fila de cada base se junta sumando.
 */
const LLAVES_DE_CONTEO = [
  'clave',
  'moneda',
  'paso',
  'dia',
  'grupo',
  'pais',
  'zonaId',
  'ciudad',
] as const;
/** Una zona (el tablero por ciudad sale del catálogo global, que está en todas las bases). */
const ES_ZONA = /^([A-Z]{2}-[A-Z]{2,4})-[A-Z0-9][A-Z0-9_-]*$/;
/** Una fecha con hora (lo de un registro, no una dimensión de conteo como el día). */
const ES_FECHA = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/;
/** Las marcas de cambio de una cola (el panel solo las compara): se juntan las de cada base. */
const ES_MARCA = /^(firma|marca|huella)$/;

const esObjeto = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Marca cada objeto de cada lista con la celda de donde salió (`_celda`), a cualquier profundidad. */
function etiquetar(v: unknown, celda: string): unknown {
  if (Array.isArray(v))
    return v.map((x) => (esObjeto(x) ? { ...etiquetarObjeto(x, celda), _celda: celda } : x));
  if (esObjeto(v)) return etiquetarObjeto(v, celda);
  return v;
}
function etiquetarObjeto(o: Record<string, unknown>, celda: string): Record<string, unknown> {
  return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, etiquetar(x, celda)]));
}

/** El id de una fila. Solo el de texto: un número (de una tabla con autoincremento) se repite entre bases. */
function llaveDe(x: unknown): string | null {
  if (!esObjeto(x)) return null;
  const id = x.id ?? (x.id === undefined ? (x.zona_id ?? x.zonaId) : undefined);
  return typeof id === 'string' ? id : null;
}
/** Lo último de cada base (la última verificación enviada, lo más nuevo de cada clase): lo más nuevo. */
const ES_LO_ULTIMO = /^(ultim[a-zA-Z]*|eventos)$/;
const fechaDe = (o: Record<string, unknown>) =>
  [o.en, o.creadoEn, o.creado_en, o.fecha].find((v): v is string => typeof v === 'string') ?? '';
function llaveDeConteo(x: unknown): string | null {
  if (!esObjeto(x) || x.id !== undefined) return null;
  // Una fila de conteo trae números y, aparte de su dimensión, a lo más una etiqueta corta (el tono del
  // menú): nunca una fecha ni un texto largo (eso es un registro, como un intento de acceso).
  // Sus números son todos conteos (un ajuste por clave, como los hitos de puntos, no es una fila de conteo).
  const valores = Object.entries(x).filter(([k]) => k !== '_celda');
  const numeros = valores.filter(([, v]) => typeof v === 'number');
  if (!numeros.length || !numeros.every(([k]) => SE_SUMA.test(k) || SE_SUMA_EN_FILA.test(k)))
    return null;
  if (valores.some(([, v]) => typeof v === 'string' && (v.length > 40 || ES_FECHA.test(v))))
    return null;
  // La dimensión: la primera que trae (las de ciudad pueden venir vacías: «sin ciudad»).
  const dims = LLAVES_DE_CONTEO.filter((k) => Object.hasOwn(x, k));
  const v = dims.length ? Reflect.get(x, dims[0]!) : undefined;
  if (typeof v === 'string' || (v === null && dims[0] !== 'clave'))
    return dims.map((k) => `${k}:${String(Reflect.get(x, k))}`).join('|');
  return null;
}
/** Una fila tal cual, sin la base de donde salió (para reconocer la misma fila en dos bases). */
function sinCelda(v: unknown): string {
  return JSON.stringify(v, (k, x: unknown) => (k === '_celda' ? undefined : x));
}
/** La base que manda en la fila de una zona: la de su estado si está encendido; si no, la central. */
function duenoDeZona(id: string): string | null {
  const m = ES_ZONA.exec(id);
  if (!m) return null;
  return tieneCelda(m[1]!) ? m[1]! : CENTRAL;
}

/**
 * La misma fila en dos bases. Manda la del dueño (la del estado en una zona; la de la cuenta en su
 * ficha; si no, la central, que es la que el equipo edita) y lo que ella no trae (un null: la copia de
 * un catálogo en el estado no guarda quién del equipo lo cambió) lo completa la otra.
 */
function laMismaFila(
  y: Record<string, unknown>,
  x: Record<string, unknown>,
  mandaX: boolean,
): Record<string, unknown> {
  const id = llaveDe(x) ?? '';
  const dueno = duenoDeZona(id);
  const xManda =
    dueno !== null
      ? x._celda === dueno || (y._celda !== dueno && mandaX)
      : mandaX || (y._celda !== CENTRAL && x._celda === CENTRAL);
  const [manda, otra] = xManda ? [x, y] : [y, x];
  const r = new Map(Object.entries(otra));
  for (const [k, v] of Object.entries(manda)) {
    const o = r.get(k);
    // Lo de adentro (las habilitaciones de un servicio, por estado) se junta como todo lo demás.
    if (Array.isArray(v) && Array.isArray(o)) r.set(k, unirListas(v, o, false));
    else if (esObjeto(v) && esObjeto(o)) r.set(k, unirDos(v, o, k));
    else if ((v !== null && v !== undefined) || !r.has(k)) r.set(k, v);
  }
  return Object.fromEntries(r);
}

function unirListas(a: unknown[], b: unknown[], mandaB: boolean): unknown[] {
  // La misma lista en las dos bases (un catálogo, los ajustes): una sola vez. Una lista de conteos nunca:
  // que las dos bases tengan un registro el mismo día son dos registros.
  if (
    a.length === b.length &&
    !a.some((x) => llaveDeConteo(x) !== null) &&
    sinCelda(a) === sinCelda(b)
  )
    return a;
  const r = [...a];
  const porId = new Map<string, number>();
  const porConteo = new Map<string, number>();
  const iguales = new Set<string>();
  r.forEach((x, i) => {
    const id = llaveDe(x);
    if (id !== null) porId.set(id, i);
    const k = llaveDeConteo(x);
    if (k !== null) porConteo.set(k, i);
    if (id === null && k === null)
      iguales.add(typeof x === 'object' ? sinCelda(x) : `${typeof x}:${String(x)}`);
  });
  for (const x of b) {
    const id = llaveDe(x);
    if (id !== null) {
      const i = porId.get(id);
      const y = i === undefined ? undefined : r.at(i);
      if (i === undefined || !esObjeto(y) || !esObjeto(x)) {
        porId.set(id, r.length);
        r.push(x);
      } else r.splice(i, 1, laMismaFila(y, x, mandaB));
      continue;
    }
    const k = llaveDeConteo(x);
    if (k !== null) {
      const j = porConteo.get(k);
      if (j === undefined) {
        porConteo.set(k, r.length);
        r.push(x);
      } else r.splice(j, 1, sumarFila(r.at(j), x));
      continue;
    }
    // Una fila sin id que ya está igual en la otra base (un catálogo, una lista de países): una sola vez.
    if (iguales.has(typeof x === 'object' ? sinCelda(x) : `${typeof x}:${String(x)}`)) continue;
    r.push(x);
  }
  return r;
}

/** Dos filas de conteo de la misma dimensión: sus conteos se suman; lo demás, el de la primera. */
function sumarFila(a: unknown, b: unknown): unknown {
  if (!esObjeto(a) || !esObjeto(b)) return a;
  const r = new Map(Object.entries(a));
  for (const [k, v] of Object.entries(b)) {
    const o = r.get(k);
    if (typeof o === 'number' && typeof v === 'number') r.set(k, o + v);
    else if (o === undefined || o === null) r.set(k, v);
  }
  return Object.fromEntries(r);
}

function unirDos(
  a: unknown,
  b: unknown,
  clave: string,
  mandaB = false,
  sumar = false,
  ultimo = false,
): unknown {
  if (Array.isArray(a) && Array.isArray(b)) return unirListas(a, b, mandaB);
  if (esObjeto(a) && esObjeto(b)) {
    // Dos cosas distintas en el mismo lugar (quién subió lo último en cada base): la más nueva entera,
    // nunca una mezcla de las dos.
    if (typeof a.id === 'string' && typeof b.id === 'string' && a.id !== b.id)
      return mandaB || fechaDe(b) > fechaDe(a) ? b : a;
    const r = new Map(Object.entries(a));
    for (const [k, v] of Object.entries(b))
      r.set(
        k,
        r.has(k)
          ? unirDos(
              r.get(k),
              v,
              k,
              mandaB,
              sumar || CONTENEDOR_DE_CONTEOS.test(k),
              ultimo || ES_LO_ULTIMO.test(k),
            )
          : v,
      );
    return Object.fromEntries(r);
  }
  if (typeof a === 'number' && typeof b === 'number') {
    if (sumar || SE_SUMA.test(clave)) return a + b;
    // Lo que es de toda la plataforma (un ajuste, un catálogo) está igual en cada base: una vez. Lo que
    // cambia de una base a otra es de cada una (lo que pasó allí): se suma. La ficha de una cuenta
    // muestra lo de SU base.
    if (a === b) return a;
    return mandaB ? b : a + b;
  }
  if (typeof a === 'string' && typeof b === 'string' && a !== b) {
    if (ES_MARCA.test(clave)) return `${a}·${b}`;
    if ((ultimo || ES_LO_ULTIMO.test(clave)) && ES_FECHA.test(a) && ES_FECHA.test(b))
      return a > b ? a : b;
  }
  return mandaB ? (b ?? a) : (a ?? b);
}

/**
 * C-COLAS-DE-TODOS-LOS-ESTADOS: una lista paginada de varias bases. El cursor que vuelve al panel guarda
 * el de CADA base («celdas~…»); en la página siguiente cada una sigue donde se quedó y la que terminó ya
 * no se consulta. Así ninguna fila se salta ni se repite, sin importar cómo arma su cursor cada ruta.
 */
const PREFIJO_CURSOR = 'celdas~';
function cursorDeCeldas(porCelda: Record<string, string>): string {
  return PREFIJO_CURSOR + btoa(JSON.stringify(porCelda)).replace(/\+/g, '-').replace(/\//g, '_');
}
function leerCursorDeCeldas(v: string): Record<string, string> | null {
  if (!v.startsWith(PREFIJO_CURSOR)) return null;
  try {
    const t = v.slice(PREFIJO_CURSOR.length).replace(/-/g, '+').replace(/_/g, '/');
    const o = JSON.parse(atob(t)) as unknown;
    if (!esObjeto(o)) return null;
    return Object.fromEntries(
      Object.entries(o).filter((e): e is [string, string] => typeof e[1] === 'string'),
    );
  } catch {
    return null;
  }
}

/**
 * Junta las respuestas JSON de varias celdas en una: las listas se unen (cada objeto con su `_celda`,
 * para que el panel sepa a qué celda mandar lo que haga con él), los conteos se suman y lo demás queda
 * como en la primera (la central).
 */
export function unirRespuestas(
  partes: { celda: string; cuerpo: unknown }[],
  casa?: string,
): unknown {
  // C-EQUIPO-EN-LA-BASE-DE-LA-CUENTA: la ficha de una cuenta manda con lo de SU base (el saldo, los
  // papeles); las demás solo suman lo suyo (los viajes que hizo de visita).
  const orden =
    casa === undefined
      ? partes
      : [...partes.filter((p) => p.celda !== casa), ...partes.filter((p) => p.celda === casa)];
  let r: unknown = undefined;
  for (const p of orden) {
    const marcado = etiquetar(p.cuerpo, p.celda);
    r = r === undefined ? marcado : unirDos(r, marcado, '', p.celda === casa);
  }
  // El cursor de cada base, en uno solo.
  const cursores = Object.fromEntries(
    partes.flatMap((p) =>
      esObjeto(p.cuerpo) && typeof p.cuerpo.siguiente === 'string'
        ? [[p.celda, p.cuerpo.siguiente]]
        : [],
    ),
  );
  if (esObjeto(r) && partes.some((p) => esObjeto(p.cuerpo) && 'siguiente' in p.cuerpo))
    r.siguiente = Object.keys(cursores).length ? cursorDeCeldas(cursores) : null;
  return r;
}

/**
 * C-COLAS-DE-TODOS-LOS-ESTADOS: de la central, sin las filas que viven en un estado: las cuentas reflejo y
 * toda fila que la mudanza dejó como reflejo (un vehículo, un comercio que algo viejo sigue nombrando).
 * Así, la misma fila en dos bases es solo un catálogo, y ese lo manda la central.
 */
export async function sinReflejos(env: Env, cuerpo: unknown): Promise<unknown> {
  const ids = new Set<string>();
  const juntar = (v: unknown, hondo: number) => {
    if (hondo > 4 || ids.size >= 1000) return;
    if (Array.isArray(v)) {
      for (const x of v) {
        const id = llaveDe(x);
        if (id !== null && !ES_ZONA.test(id)) ids.add(id);
        if (esObjeto(x)) juntar(x, hondo + 1);
      }
    } else if (esObjeto(v)) for (const x of Object.values(v)) juntar(x, hondo + 1);
  };
  juntar(cuerpo, 0);
  if (!ids.size || !env.DB) return cuerpo;
  const central = env.DB;
  const reflejos = await Promise.resolve()
    .then(() =>
      central
        .prepare(
          `SELECT id FROM usuarios WHERE clave_hash = '!reflejo' AND id IN (SELECT value FROM json_each(?1))
           UNION SELECT llave FROM filas_reflejo WHERE llave IN (SELECT value FROM json_each(?1))`,
        )
        .bind(JSON.stringify([...ids]))
        .all<{ id: string }>(),
    )
    .then((r) => new Set(r.results.map((f) => f.id)))
    .catch((e: unknown) => {
      console.error('celdas: no se pudieron mirar los reflejos de la lista', e);
      return new Set<string>();
    });
  if (!reflejos.size) return cuerpo;
  const quitar = (v: unknown, hondo: number): unknown => {
    if (hondo > 4) return v;
    if (Array.isArray(v))
      return v
        .filter((x) => !reflejos.has(llaveDe(x) ?? '\u0000'))
        .map((x) => quitar(x, hondo + 1));
    if (esObjeto(v))
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, quitar(x, hondo + 1)]));
    return v;
  };
  return quitar(cuerpo, 0);
}

/** Las lecturas del equipo que juntan todas las celdas. Solo su panel: nunca las apps. */
const RUTAS_QUE_SE_JUNTAN = /^\/datos\/(admin|gerente|lider|equipo|operaciones|superadmin)\b/;
/** C-COLAS-DE-TODOS-LOS-ESTADOS: las fotos de un pedido (entrega, recarga). */
const EVIDENCIA_DE_PEDIDO = /^\/datos\/pedidos\/[^/]+\/(evidencia\/[^/]+|recarga\/foto\/[^/]+)$/;
/**
 * C-GASTOS-TODOS-LOS-ESTADOS: lecturas del equipo que ya leen cada estado encendido por su cuenta (y
 * dicen cuál falta). Se atienden una vez, en la central: juntarlas sumaría dos veces lo fijo.
 */
// Las tarifas especiales nacionales viven SOLO en la central (un estado responde 403 a esa pantalla):
// al mirar todos los estados la atiende la central una vez, igual que antes de mudar un estado.
// eslint-disable-next-line security/detect-unsafe-regex -- anclada, sin repeticiones anidadas
const SE_SUMAN_SOLAS = /^\/datos\/admin\/(gastos|tarifas-especiales|casos-soporte(\/.*)?)$/;
/** C-COLAS-DE-TODOS-LOS-ESTADOS: el menú y la campana del panel (cada base cuenta lo suyo). */
const AVISOS_DEL_PANEL = '/datos/panel/avisos';

async function juntarCeldas(
  app: AppFetch,
  req: Request,
  env: Env,
  ctx: ExecutionContext,
  sesion: Celda | null,
  cuenta?: Celda | null,
): Promise<Response> {
  const lista: (Celda | null)[] = [
    null,
    ...listaEncendidas(env).filter((c) => baseDeCelda(env, c)),
  ];
  // La página siguiente de una lista: cada base con su propio cursor; la que terminó no se consulta.
  const url = new URL(req.url);
  const cursor = [...url.searchParams.entries()]
    .map(([k, v]) => ({ k, mapa: leerCursorDeCeldas(v) }))
    .find((x) => x.mapa !== null);
  const consultadas = cursor
    ? lista.filter((c) => Object.hasOwn(cursor.mapa!, c ?? CENTRAL))
    : lista;
  if (!consultadas.length) return Response.json({ siguiente: null }, { status: 200 });
  const respuestas = await Promise.all(
    consultadas.map(async (celda) => {
      const r = envDeDestino(env, { sesion, datos: celda });
      if ('error' in r) return { celda, res: noDisponible() };
      let pedido = req.clone();
      if (cursor) {
        const u = new URL(req.url);
        u.searchParams.set(cursor.k, Reflect.get(cursor.mapa!, celda ?? CENTRAL) as string);
        pedido = new Request(u, pedido);
      }
      return { celda, res: await app.fetch(pedido, conBasesConReintento(r.env), ctx) };
    }),
  );
  const deLaCuenta = cuenta === undefined ? undefined : respuestas.find((x) => x.celda === cuenta);
  const casa = deLaCuenta ?? respuestas.find((x) => x.celda === sesion) ?? respuestas[0]!;
  // C-EQUIPO-EN-LA-BASE-DE-LA-CUENTA: la ficha de una cuenta la contesta su base; si allí falla, ese es
  // el error. Las demás bases que no la conocen (un 404) no tumban la vista.
  if (deLaCuenta && !deLaCuenta.res.ok) return deLaCuenta.res;
  // Un error en cualquier celda (sesión vencida, permiso) se devuelve tal cual: nunca media vista. Un 404
  // de una base que no tiene esa fila no es un error de la vista si otra sí la tiene.
  const buenas = respuestas.filter((x) => x.res.ok);
  const mala = respuestas.find((x) => !x.res.ok && (x.res.status !== 404 || !buenas.length));
  if (mala && !deLaCuenta) return mala.res;
  if (!/json/.test(casa.res.headers.get('content-type') ?? '')) return casa.res;
  const partes = await Promise.all(
    buenas.map(async (x) => {
      const cuerpo: unknown = await x.res.json();
      return {
        celda: x.celda ?? CENTRAL,
        cuerpo: x.celda ? cuerpo : await sinReflejos(env, cuerpo),
      };
    }),
  );
  const cabeceras = new Headers(casa.res.headers);
  cabeceras.delete('content-length');
  cabeceras.set('x-divoox-celdas', lista.map((c) => c ?? CENTRAL).join(','));
  return new Response(
    JSON.stringify(unirRespuestas(partes, cuenta === undefined ? undefined : (cuenta ?? CENTRAL))),
    { status: 200, headers: cabeceras },
  );
}

/** La base de una zona nombrada en la consulta o en la dirección (Repartidores de Valencia). */
async function baseDeLaZonaNombrada(
  env: Env,
  ruta: string,
  url: URL,
): Promise<Celda | null | undefined> {
  const zona = [
    url.searchParams.get('zona'),
    url.searchParams.get('zonaId'),
    ...idsDelCamino(ruta),
  ].find((z): z is string => !!z && ES_ZONA.test(z));
  if (!zona) return undefined;
  const celda = await celdaDeZonaConCatalogo(env, zona);
  return celda && celdasEncendidas(env).has(celda) ? celda : null;
}

/**
 * C-EQUIPO-EN-LA-BASE-DE-LA-CUENTA (18 dic 2026, Gerencia antes de mudar Carabobo): lo que el equipo hace
 * sobre una cuenta (cargar saldo, papeles, suspender, su ciudad, su correo, un bono) se escribe en la
 * base donde VIVE esa cuenta, nunca en la central donde solo queda su reflejo. La central lo sabe por
 * su directorio. Los identificadores se buscan en la dirección, en la consulta y en el cuerpo.
 */
const CAMPOS_DE_CUENTA = [
  'id',
  'usuario',
  'usuarioId',
  'usuario_id',
  'conductor',
  'conductorId',
  'conductor_id',
  'repartidorId',
  'repartidor_id',
  'cliente',
  'clienteId',
  'cliente_id',
  'cuenta',
  'cuentaId',
  'cuenta_id',
  'personaId',
  'persona_id',
];

function idsDelCamino(ruta: string): string[] {
  return ruta
    .split('/')
    .filter(Boolean)
    .slice(2)
    .map((s) => {
      try {
        return decodeURIComponent(s);
      } catch {
        return s;
      }
    })
    .filter((s) => s.length >= 3 && s.length <= 80);
}

function idsDeLaConsulta(url: URL): string[] {
  return CAMPOS_DE_CUENTA.map((k) => url.searchParams.get(k)).filter(
    (v): v is string => !!v && v.length <= 80,
  );
}

async function idsDelCuerpo(req: Request): Promise<string[]> {
  if (req.method === 'GET' || req.method === 'HEAD') return [];
  if (!/json/.test(req.headers.get('content-type') ?? '')) return [];
  const cuerpo = (await req
    .clone()
    .json()
    .catch(() => null)) as unknown;
  if (!esObjeto(cuerpo)) return [];
  return CAMPOS_DE_CUENTA.map((k) =>
    Object.hasOwn(cuerpo, k) ? Reflect.get(cuerpo, k) : undefined,
  ).filter((v): v is string => typeof v === 'string' && v.length > 0 && v.length <= 80);
}

/** C-EQUIPO-EN-LA-BASE-DE-LA-CUENTA: el regalo masivo (y su vista previa) va a la base de su ciudad. */
const REGALO_MASIVO = /^\/datos\/admin\/saldo-regalos\/masiva(\/vista-previa)?$/;
export const MENSAJE_REGALO_MASIVO_POR_CIUDAD =
  'Elige la ciudad del regalo: cada estado guarda el saldo de sus clientes y el regalo se hace ciudad por ciudad.';

/**
 * C-EQUIPO-EN-LA-BASE-DE-LA-CUENTA (1 ene 2027): lo que el equipo hace sobre una CIUDAD y necesita a la
 * gente de esa ciudad (qué agente recibe las recargas, a qué conductores se les pide medir, aprobar los
 * precios que propuso su Gerente). Va a la base de su estado; lo global que escriba allí sube solo.
 */
const DE_LA_GENTE_DE_LA_ZONA =
  /^\/datos\/admin\/(agentes-ciudad\/[^/]+\/recargas|mediciones|tabulador\/(zonas\/[^/]+\/aprobar-todas|propuestas))$/;

async function zonaDeLaGente(req: Request, ruta: string): Promise<string | null> {
  const delCamino = idsDelCamino(ruta).find((z) => ES_ZONA.test(z));
  if (delCamino) return delCamino;
  const cuerpo = (await req
    .clone()
    .json()
    .catch(() => null)) as unknown;
  if (!esObjeto(cuerpo)) return null;
  const zona = Reflect.get(cuerpo, 'zonaId') ?? Reflect.get(cuerpo, 'zona');
  return typeof zona === 'string' && ES_ZONA.test(zona) ? zona : null;
}

async function zonaDelRegaloMasivo(req: Request): Promise<string | null> {
  const cuerpo = (await req
    .clone()
    .json()
    .catch(() => null)) as unknown;
  const filtros = esObjeto(cuerpo) ? Reflect.get(cuerpo, 'filtros') : null;
  const zona = esObjeto(filtros) ? Reflect.get(filtros, 'zonaId') : null;
  return typeof zona === 'string' && zona.trim() ? zona.trim() : null;
}

/**
 * La base de la primera cuenta nombrada: un estado encendido (su directorio), la central (una cuenta
 * que vive allí) o `undefined` si no nombra ninguna cuenta.
 */
export async function baseDeLaCuentaNombrada(
  env: Env,
  ids: string[],
): Promise<Celda | null | undefined> {
  const unicos = [...new Set(ids)].slice(0, 16);
  if (!unicos.length || !env.DB) return undefined;
  const encendidas = celdasEncendidas(env);
  const central = env.DB;
  const filas = await Promise.resolve()
    .then(() =>
      central
        .prepare(
          `SELECT usuario_id AS id, celda FROM directorio_cuentas WHERE usuario_id IN (SELECT value FROM json_each(?1))
     UNION ALL
     SELECT id, NULL FROM usuarios WHERE id IN (SELECT value FROM json_each(?1)) AND clave_hash IS NOT '!reflejo'`,
        )
        .bind(JSON.stringify(unicos))
        .all<{ id: string; celda: string | null }>(),
    )
    .then((r) => r.results)
    .catch((e: unknown) => {
      console.error('celdas: no se pudo leer el directorio para el equipo', e);
      return [];
    });
  for (const id of unicos) {
    const enCelda = filas.find(
      (f) => f.id === id && f.celda && tieneCelda(f.celda) && encendidas.has(f.celda),
    );
    if (enCelda) return enCelda.celda as Celda;
    if (filas.some((f) => f.id === id && f.celda === null)) return null;
  }
  return undefined;
}

async function relojEnCadaCelda(
  app: AppFetch,
  req: Request,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  // C-PAUSA-POR-ESTADO: un estado en pausa no corre su reloj (nada se cobra ni se reparte a medias).
  // C-CORTE-SIN-ESCRITORES: tampoco el de un estado que se está mudando en este momento.
  const pausa = new Set([...(await celdasEnPausa(env)), ...(await celdasEnCorte(env))]);
  const enPausa = listaEncendidas(env).filter((c) => pausa.has(c));
  const copias = listaEncendidas(env)
    .filter((c) => !pausa.has(c))
    .map((c) => ({ c, req: req.clone() }));
  // C-CONFIG-CON-DESTINO: lo que el equipo pidió para una ciudad mudada lo atiende el reloj de su estado.
  if (copias.length && env.DB && new URL(req.url).pathname !== '/datos/respaldo')
    await import('./clavesDeConfig')
      .then(({ pasarColasDeZona }) =>
        pasarColasDeZona(env.DB!, async (zona) => {
          const celda = await celdaDeZonaConCatalogo(env, zona);
          return celda && copias.some((x) => x.c === celda)
            ? (baseDeCelda(env, celda) ?? null)
            : null;
        }),
      )
      .catch((e: unknown) =>
        console.error('celdas: no se pudieron pasar los pedidos por ciudad', e),
      );
  const central = await app.fetch(req, env, ctx);
  // C-REPLICA-UNA-LECTURA: la configuración de la central se lee una vez para todos los estados, después
  // de la vuelta de la central (que pudo cambiarla).
  let leida: Promise<FotoGlobal> | undefined;
  const foto = () =>
    (leida ??= import('./replicaGlobal').then(({ fotoDeLoGlobal }) => fotoDeLoGlobal(env.DB!)));
  const resultados = await Promise.all(
    copias.map(async ({ c, req: r }) => {
      const e = envDeCelda(env, c);
      if ('error' in e) {
        console.error(`celdas: reloj de ${c}: ${e.error}`);
        return `${c}:sin-base`;
      }
      try {
        // Lo global (catálogos y configuración por zona) llega al estado antes de su vuelta del reloj.
        let replica = '';
        if (new URL(r.url).pathname !== '/datos/respaldo' && env.DB)
          // Se carga aquí: la réplica arrastra el esquema y la entrada tiene que seguir liviana.
          // Con la base del estado TAL CUAL (sin la envoltura que sube a la central lo que se escribe).
          replica = await import('./replicaGlobal')
            .then(async ({ replicarGlobales }) =>
              replicarGlobales(env.DB!, baseDeCelda(env, c)!, await foto()),
            )
            .then(
              () => '',
              (err: unknown) => {
                console.error(`celdas: réplica de ${c}:`, err);
                return '+replica-error';
              },
            );
        const res = await app.fetch(r, conBasesConReintento(e.env), ctx);
        return `${c}:${res.status}${replica}`;
      } catch (err) {
        console.error(`celdas: reloj de ${c}:`, err);
        return `${c}:error`;
      }
    }),
  );
  const todos = [...resultados, ...enPausa.map((c) => `${c}:pausa`)];
  if (!todos.length) return central;
  const cabeceras = new Headers(central.headers);
  cabeceras.set('x-divoox-celdas', todos.join(','));
  return new Response(central.body, { status: central.status, headers: cabeceras });
}

/** C-BASE-OCUPADA: el env con cada base envuelta (siempre la misma envoltura por base). */
export function conBasesConReintento(env: Env): Env {
  const r: Env = {
    ...env,
    DB: conReintentoOcupada(env.DB),
    DB_CENTRAL: conReintentoOcupada(env.DB_CENTRAL),
  };
  for (const nombre of NOMBRE_BASE.values()) {
    const db = Reflect.get(env, nombre) as D1Database | undefined;
    if (db) Reflect.set(r, nombre, conReintentoOcupada(db));
  }
  // C-CASOS-DESDE-EL-ESTADO: con estados encendidos, cada base sabe de qué entorno salió.
  if (env.CELDAS_ENCENDIDAS) {
    anotarEntorno(r.DB, r);
    anotarEntorno(r.DB_CENTRAL, r);
    const estado = env.CELDA ? baseDeCelda(env, env.CELDA as Celda) : undefined;
    if (estado && env.DB_CENTRAL && r.DB)
      SIN_SUBIR.set(r.DB, conReintentoOcupada(conTopesEnLaCentral(estado, env.DB_CENTRAL, false)));
  }
  return r;
}

// Se conserva la interfaz de los ensayos anteriores. Ya no hay rutas en memoria.
export function olvidarSesionesMudadas() {
  return;
}

// Una lectura por sesión con celdas activas. Solo la ausencia comprobada de fila
// permite interpretar el prefijo. Nunca usar una ruta anterior tras una caída.
async function sesionSegunLaCentral(
  env: Env,
  token: string,
): Promise<Celda | null | undefined | 'fallo'> {
  if (!env.DB) return 'fallo';
  const fila = await env.DB.prepare('SELECT celda FROM sesiones_en_celda WHERE id = ?')
    .bind(await huellaDeToken(token))
    .first<{ celda: string }>();
  if (fila === null) return undefined;
  if (fila.celda === EN_LA_CENTRAL) return null;
  return tieneCelda(fila.celda) && celdasEncendidas(env).has(fila.celda) ? fila.celda : 'fallo';
}

const SOLO_LEEN: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);
/** La ruta interna que conduce la mudanza: nunca se frena a sí misma. */
const RUTA_MUDANZA = '/datos/interno/mudanza';

/**
 * C-CORTE-SIN-ESCRITORES: el estado de la cuenta (o del Gerente) cuya sesión sigue en la central. Solo
 * se consulta con algún estado en corte. El equipo no tiene estado: nunca se frena. Si la central no
 * contesta, la petición no se atiende (durante un corte, la duda no escribe).
 */
async function estadoDeLaSesionEnLaCentral(env: Env, token: string | null): Promise<Celda | null> {
  if (!token || !env.DB) return null;
  const fila = await env.DB.prepare(
    `SELECT u.zona_id AS zona FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
      WHERE s.id = ?1 AND u.rol <> 'admin'
        AND NOT EXISTS (SELECT 1 FROM equipo_cuentas e WHERE e.usuario_id = u.id)
     UNION ALL
     SELECT a.zona_id FROM agentes_sesiones s JOIN agentes a ON a.id = s.agente_id WHERE s.id = ?1
     LIMIT 1`,
  )
    .bind(await huellaDeToken(token))
    .first<{ zona: string | null }>();
  return fila?.zona ? await celdaDeZonaConCatalogo(env, fila.zona) : null;
}

const huellaDeToken = async (token: string) =>
  Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))),
    (b) => b.toString(16).padStart(2, '0'),
  ).join('');

/** C-MODO-VISITANTE: la central anota 'CENTRAL' cuando una cuenta vuelve a la base principal. */
const EN_LA_CENTRAL = 'CENTRAL';

/**
 * C-MODO-VISITANTE (18 dic 2026, orden de Richard): rutas donde la persona dice DÓNDE pide (el punto de
 * recogida de un viaje). Si es otro estado, su cuenta viaja allí antes de atenderla: el viaje nace en la
 * base del estado donde empieza y lo ven sus conductores. Su dinero viaja con ella (una sola base).
 * El conductor NO se muda al conectarse (Gerencia, 18 dic): recibe las ofertas del estado donde está sin
 * mudarse (C-DESPACHO-VISITANTE) y su cuenta viaja al ACEPTAR, cada vez que acepta en otro estado.
 */
const RUTAS_QUE_LLEVAN_LA_CUENTA: ReadonlyMap<string, (c: unknown) => [unknown, unknown]> = new Map(
  [
    [
      '/datos/viajes/cotizar',
      (c: unknown) => {
        const o = (c as { origen?: { lat?: unknown; lng?: unknown } } | null)?.origen;
        return [o?.lat, o?.lng];
      },
    ],
  ],
);

/**
 * C-COMIDA-DEL-VISITANTE (18 dic 2026, Gerencia): el catálogo se LEE en la base del lugar que se mira, sin
 * mudar a nadie. Con Carabobo encendido, los restaurantes de Valencia viven en su base: quien mira sin
 * sesión o vive en otro estado tiene que verlos igual (nunca un menú vacío ni un error). Al pedir, la
 * cuenta viaja como en un viaje (POST /datos/pedidos y /datos/grupos, con el restaurante del cuerpo).
 */
const CATALOGO_POR_PUNTO = new Set([
  '/datos/restaurantes',
  '/datos/tiendas',
  '/datos/tiendas-buscar',
]);
const CATALOGO_POR_COMERCIO = [
  /^\/datos\/restaurantes\/([^/]+)(?:\/(?:resenas|franjas))?$/,
  /^\/datos\/tiendas\/([^/]+)(?:\/productos)?$/,
];
/** Lecturas por POST (no escriben nada): los regalos que tocan a un carrito. */
const CATALOGO_POR_COMERCIO_POST = /^\/datos\/restaurantes\/([^/]+)\/mis-regalos$/;
const CATALOGO_POR_CONSULTA = new Set(['/datos/pais', '/datos/config-dinero']);
const PIDEN_EN_EL_COMERCIO = new Set(['/datos/pedidos', '/datos/grupos']);

const COMERCIOS = new Map<string, { celda: Celda | null | undefined; hasta: number }>();
const MS_COMERCIO = 600_000;

export function olvidarComercios() {
  COMERCIOS.clear();
}

/** La base (encendida o `null` = la central) donde vive un comercio; `undefined` si no se halla. */
async function celdaDelComercio(env: Env, id: string): Promise<Celda | null | undefined> {
  const ahora = Date.now();
  const guardada = COMERCIOS.get(id);
  if (guardada && guardada.hasta > ahora) return guardada.celda;
  const bases: [Celda | null, D1Database | undefined][] = [
    [null, env.DB],
    ...listaEncendidas(env).map((c): [Celda, D1Database | undefined] => [c, baseDeCelda(env, c)]),
  ];
  const vistas = await Promise.all(
    bases.map(async ([celda, db]) => {
      if (!db) return undefined;
      // Un reflejo (la copia que solo sostiene una llave) no es el comercio.
      const f = await db
        .prepare(
          `SELECT 1 AS si FROM restaurantes WHERE id = ?1
             AND NOT EXISTS (SELECT 1 FROM filas_reflejo WHERE tabla = 'restaurantes' AND llave = ?1)`,
        )
        .bind(id)
        .first<{ si: number }>()
        .catch((e: unknown) => {
          console.error(`celdas: no se pudo buscar el comercio en ${celda ?? EN_LA_CENTRAL}`, e);
          return null;
        });
      return f ? celda : undefined;
    }),
  );
  const celda = vistas.find((v) => v !== undefined);
  if (COMERCIOS.size > 20_000) COMERCIOS.clear();
  if (celda !== undefined) COMERCIOS.set(id, { celda, hasta: ahora + MS_COMERCIO });
  return celda;
}

/** La base del punto que se mira (zona por código o por coordenadas); `undefined` sin punto. */
async function celdaDelPunto(env: Env, url: URL): Promise<Celda | null | undefined> {
  const zonaPedida = url.searchParams.get('zona');
  let zona: string | null = zonaPedida;
  if (!zona) {
    const lat = Number(url.searchParams.get('lat'));
    const lng = Number(url.searchParams.get('lng'));
    if (!url.searchParams.get('lat') || !Number.isFinite(lat) || !Number.isFinite(lng))
      return undefined;
    const { zonaPara } = await import('./rutas/zonas');
    zona =
      (
        await zonaPara(env.DB!, lat, lng).catch((e: unknown) => {
          console.error('celdas: no se pudo ubicar el punto del catálogo', e);
          return null;
        })
      )?.id ?? null;
  }
  if (!zona) return undefined;
  const celda = await celdaDeZonaConCatalogo(env, zona);
  return celda && celdasEncendidas(env).has(celda) ? celda : null;
}

/** C-DESPACHO-VISITANTE: el conductor de visita rechaza una oferta que vive en la base del lugar. */
const RECHAZAR_OPERACION = /^\/datos\/conductor\/operaciones\/([^/]+)\/rechazar$/;

/**
 * C-COMIDA-DEL-VISITANTE: la base que tiene lo que esta lectura del catálogo mira; `undefined` si no aplica.
 * C-DESPACHO-VISITANTE: también el «rechazar» de una oferta de otra base, que solo marca esa oferta y
 * pasa el viaje al siguiente (nunca dinero: la base lo rechazaría, C-DINERO-SIN-REFLEJOS) y no muda a nadie.
 */
async function lecturaDelLugar(req: Request, env: Env): Promise<Celda | null | undefined> {
  if (!env.DB) return undefined;
  const url = new URL(req.url);
  const ruta = url.pathname;
  const rechazar = req.method === 'POST' ? RECHAZAR_OPERACION.exec(ruta)?.[1] : undefined;
  if (rechazar) return celdaDeLaOperacion(env, decodeURIComponent(rechazar));
  const leer = req.method === 'GET' || req.method === 'HEAD';
  if (leer && CATALOGO_POR_PUNTO.has(ruta)) return celdaDelPunto(env, url);
  if (leer && CATALOGO_POR_CONSULTA.has(ruta)) {
    const id = url.searchParams.get('restauranteId');
    return id ? celdaDelComercio(env, id) : undefined;
  }
  const id = leer
    ? CATALOGO_POR_COMERCIO.map((r) => r.exec(ruta)?.[1]).find(Boolean)
    : req.method === 'POST'
      ? CATALOGO_POR_COMERCIO_POST.exec(ruta)?.[1]
      : undefined;
  return id ? celdaDelComercio(env, decodeURIComponent(id)) : undefined;
}

/** El conductor acepta una oferta: su cuenta va a la base donde vive esa operación. */
const ACEPTAR_OPERACION = /^\/datos\/conductor\/operaciones\/([^/]+)\/aceptar$/;

/** La base (encendida o `null` = la central) donde vive una operación; `undefined` si no se halla. */
async function celdaDeLaOperacion(env: Env, id: string): Promise<Celda | null | undefined> {
  const bases: [Celda | null, D1Database | undefined][] = [
    [null, env.DB],
    ...listaEncendidas(env).map((c): [Celda, D1Database | undefined] => [c, baseDeCelda(env, c)]),
  ];
  const vistas = await Promise.all(
    bases.map(async ([celda, db]) => {
      if (!db) return undefined;
      const f = await db
        .prepare('SELECT 1 AS si FROM operaciones WHERE id = ?')
        .bind(id)
        .first<{ si: number }>()
        .catch((e: unknown) => {
          console.error(`celdas: no se pudo buscar la operación en ${celda ?? EN_LA_CENTRAL}`, e);
          return null;
        });
      return f ? celda : undefined;
    }),
  );
  return vistas.find((v) => v !== undefined);
}

/** La base (celda encendida o `null` = la central) del lugar que dice el cuerpo; `undefined` sin lugar. */
async function celdaDelLugar(req: Request, env: Env): Promise<Celda | null | undefined> {
  const ruta = new URL(req.url).pathname;
  const aceptar = req.method === 'POST' ? ACEPTAR_OPERACION.exec(ruta)?.[1] : undefined;
  if (aceptar) return celdaDeLaOperacion(env, decodeURIComponent(aceptar));
  if (req.method === 'POST' && PIDEN_EN_EL_COMERCIO.has(ruta)) {
    const cuerpo = (await req
      .clone()
      .json()
      .catch(() => null)) as { restauranteId?: unknown } | null;
    const id = cuerpo?.restauranteId;
    return typeof id === 'string' && id ? celdaDelComercio(env, id) : undefined;
  }
  const leer = RUTAS_QUE_LLEVAN_LA_CUENTA.get(ruta);
  if (req.method !== 'POST' || !leer || !env.DB) return undefined;
  const [lat, lng] = leer(
    await req
      .clone()
      .json()
      .catch(() => null),
  );
  if (typeof lat !== 'number' || typeof lng !== 'number') return undefined;
  const { zonaPara } = await import('./rutas/zonas');
  const zona = await zonaPara(env.DB, lat, lng).catch((e: unknown) => {
    console.error('celdas: no se pudo ubicar el lugar de la petición', e);
    return null;
  });
  if (!zona) return undefined;
  const celda = await celdaDeZonaConCatalogo(env, zona.id);
  return celda && celdasEncendidas(env).has(celda) ? celda : null;
}

/** Mensajes de las pocas cuentas que no viajan (el resto viaja sin que nadie lo note). */
/** Lo que se le dice a una cuenta que no viaja (en inglés en MENSAJES_EN_VISITANTE). */
const NO_VIAJA = new Map<string, string>([
  [
    'en_curso',
    'Tienes un viaje o pedido en curso en otra ciudad. Termínalo y vuelve a pedir aquí.',
  ],
  [
    'maneja_un_lugar',
    'Tu cuenta administra un comercio o una zona de otro estado. Para pedir aquí, usa una cuenta de cliente.',
  ],
  [
    'papel',
    'Esta cuenta es de un comercio o del equipo de Divoox y no pide viajes. Para pedir aquí, usa una cuenta de cliente.',
  ],
  [
    'pendiente',
    'Tienes un pago, una recarga o un retiro por confirmar en otra ciudad. Apenas se confirme, podrás seguir aquí.',
  ],
  [
    'deuda',
    'Tienes un saldo pendiente de un viaje anterior en otra ciudad. Págalo desde tu cuenta y vuelve a pedir aquí.',
  ],
  [
    'fallo',
    'No pudimos pasar tu cuenta a esta ciudad en este momento. Inténtalo de nuevo en unos segundos.',
  ],
]);

/** C-MODO-VISITANTE: lo que se suma al aviso cuando el conductor no pudo tomar la oferta de otro estado. */
export const OFERTA_PASO_SIN_CASTIGO =
  'Esta oferta pasó a otro conductor y no cuenta en tu contra. Te llegarán las próximas.';

/**
 * Lleva la cuenta del token de una base a otra. Devuelve la base donde queda la sesión, o un error para
 * la persona. Si la cuenta ya se mudó (otra petición suya la llevó), sigue a donde está.
 */
async function llevarLaCuenta(
  env: Env,
  token: string,
  desde: Celda | null,
  hacia: Celda | null,
): Promise<{ celda: Celda | null } | { error: string; codigo: string; usuarioId: string } | null> {
  const origen = desde ? baseDeCelda(env, desde) : env.DB;
  const destino = hacia ? baseDeCelda(env, hacia) : env.DB;
  if (!origen || !destino || !env.DB) return null;
  const id = await huellaDeToken(token);
  // C-SESION-SOBREVIVE-ACTUALIZACION: la misma vigencia que al leer la sesión (consultaSesion): una
  // sesión recién vencida que todavía se rescata también viaja (si no, la mudanza la sacaba).
  const fila = await origen
    .prepare(
      `SELECT s.usuario_id FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
        WHERE s.id = ? AND (s.expira_en > datetime('now')
          OR (u.rol != 'admin' AND s.expira_en > datetime('now', ?)))`,
    )
    .bind(id, `-${DIAS_RESCATE_SESION} days`)
    .first<{ usuario_id: string }>();
  // Sin sesión aquí: la app responde 401 y, si vive en otra base, el reintento de abajo la encuentra.
  if (!fila) return null;
  const usuarioId = fila.usuario_id;
  const { mudarCuenta, porQueNoViaja } = await import('./mudanzaCuenta');
  const motivo = await porQueNoViaja(origen, usuarioId);
  if (motivo === 'reflejo' || motivo === 'no_existe') return null;
  if (motivo)
    return {
      error: NO_VIAJA.get(motivo) ?? NO_VIAJA.get('papel')!,
      codigo: 'cuenta_no_viaja',
      usuarioId,
    };
  // C-MODO-VISITANTE (Gerencia, 18 dic 2026): sin regla de calma. Mudarse al aceptar, sin nada abierto,
  // es seguro y corto; el ir y venir que se evita es el de conectarse (que nunca muda la cuenta).
  let r: Awaited<ReturnType<typeof mudarCuenta>>;
  try {
    r = await mudarCuenta(
      { central: env.DB, origen, destino, celdaOrigen: desde },
      usuarioId,
      hacia,
    );
  } catch (e) {
    // Si la mudanza falla, nada se quitó del origen: la cuenta sigue entera donde vivía.
    console.error('celdas: la cuenta no pudo viajar', usuarioId, e);
    return { error: NO_VIAJA.get('fallo')!, codigo: 'cuenta_no_viajo', usuarioId };
  }
  console.warn(
    `celdas: la cuenta viajó de ${desde ?? EN_LA_CENTRAL} a ${hacia ?? EN_LA_CENTRAL} (${r.filas} filas, ${r.sesiones} sesiones, ${r.ms} ms)`,
  );
  return { celda: hacia };
}

/**
 * C-MODO-VISITANTE (Gerencia, 18 dic 2026): el conductor no pudo tomar la oferta de otro estado (algo
 * abierto en su base o la mudanza falló). La oferta se retira SIN castigo ('retirada' no cuenta como
 * rechazo ni como vencida) y el viaje pasa enseguida al siguiente conductor, en la base del viaje.
 */
async function soltarOfertaSinCastigo(
  env: Env,
  lugar: Celda | null,
  operacionId: string,
  conductorId: string,
): Promise<void> {
  const e = envDeDestino(env, { sesion: lugar, datos: lugar });
  const db = 'error' in e ? undefined : e.env.DB;
  if ('error' in e || !db) return;
  try {
    await db
      .prepare(
        "UPDATE ofertas_operacion SET estado = 'retirada', respondida_en = datetime('now') WHERE operacion_id = ? AND conductor_id = ? AND estado = 'ofrecida'",
      )
      .bind(operacionId, conductorId)
      .run();
    const { repartirOperaciones } = await import('./operaciones');
    await repartirOperaciones(e.env, db, undefined, { primero: [operacionId] });
  } catch (x) {
    console.error('celdas: no se pudo pasar la oferta al siguiente conductor', operacionId, x);
  }
}

/**
 * C-REPLICA-AL-INSTANTE (18 dic 2026): ¿esta petición del equipo puede cambiar algo global (catálogos,
 * zonas, servicios por ciudad, tarifas, quién paga, configuración)? Todo eso se edita en el panel del
 * equipo, bajo `/datos/admin/`, y siempre en la central.
 */
export function cambiaLoGlobal(metodo: string, ruta: string): boolean {
  return metodo !== 'GET' && metodo !== 'HEAD' && ruta.startsWith('/datos/admin/');
}

/**
 * Copia lo global de la central a cada estado encendido (la misma réplica del reloj: compara una huella
 * y solo escribe lo que cambió). Nunca tumba la respuesta: si falla, lo pone al día la vuelta del reloj.
 */
async function replicarAlInstante(env: Env): Promise<void> {
  const central = env.DB;
  if (!central) return;
  const { fotoDeLoGlobal, replicarGlobales } = await import('./replicaGlobal');
  const foto = await fotoDeLoGlobal(central).catch((e: unknown) => {
    console.error('celdas: réplica al instante: no se pudo leer la central', e);
    return null;
  });
  if (!foto) return;
  await Promise.all(
    [...celdasEncendidas(env)].map(async (c) => {
      const db = baseDeCelda(env, c as Celda);
      if (!db) return;
      await replicarGlobales(central, db, foto).catch((e: unknown) =>
        console.error(`celdas: réplica al instante de ${c}:`, e),
      );
    }),
  );
}

/** La entrada del Worker: elige la celda y le pasa la petición a la app. */
export function crearEntrada(app: AppFetch) {
  return {
    async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
      const encendidas = celdasEncendidas(env).size > 0;
      // Apagadas: cero trabajo de más, producción idéntica a hoy.
      // C-BASE-OCUPADA: también apagadas, cada base con su reintento único.
      if (!encendidas) return app.fetch(req, conBasesConReintento(env), ctx);
      const ruta = new URL(req.url).pathname;
      const destino = destinoDeLaPeticion(req);
      if (!tokenDe(req)) {
        if (req.method === 'POST' && RUTAS_DEL_RELOJ.has(ruta))
          return relojEnCadaCelda(app, req, env, ctx);
        // C-TERRITORIOS-VE: la zona de la cabecera (solo para leer) se ubica con el estado oficial del
        // catálogo, no con su nombre.
        const zonaCabecera = req.headers.get(CABECERA_ZONA);
        if (destino.datos && destino.datos !== 'US' && zonaCabecera)
          destino.sesion = destino.datos = await celdaDeZonaConCatalogo(env, zonaCabecera);
        // C-PAGO-ENCUENTRA-SU-ESTADO: sin saber de quién es un pago no se contesta «recibido».
        const delPago = await celdaDelAvisoDePago(req, env).catch((e: unknown) => {
          console.error('celdas: no se pudo ubicar el aviso de pago; que Stripe lo repita', e);
          return 'fallo' as const;
        });
        if (delPago === 'fallo') return noDisponible();
        const otra =
          delPago ??
          (await celdaDelLote(req, env)) ??
          (await celdaDelDirectorio(req, env)) ??
          (destino.datos ? null : await celdaDelRegistro(req, env));
        if (otra) destino.sesion = destino.datos = otra;
        // C-COMIDA-DEL-VISITANTE: el catálogo de un lugar se lee en su base.
        const delLugar = await lecturaDelLugar(req, env);
        if (delLugar !== undefined) destino.sesion = destino.datos = delLugar;
      } else {
        // C-SESION-VIAJA-CON-LA-CUENTA y C-MODO-VISITANTE: la central sabe dónde vive la sesión de una
        // cuenta mudada (por la mudanza de su estado o porque viajó); manda antes que el prefijo.
        const token = tokenDe(req)!;
        const mudada = await sesionSegunLaCentral(env, token).catch(() => 'fallo' as const);
        if (mudada === 'fallo') return noDisponible();
        if (mudada !== undefined) {
          destino.sesion = mudada;
          if (!req.headers.get(CABECERA_CELDA)) destino.datos = mudada;
        }
        // C-MODO-VISITANTE: pide en otro estado, o el conductor acepta una oferta de otro estado → su
        // cuenta viaja allí primero (el conductor, al aceptar).
        if (!req.headers.get(CABECERA_CELDA)) {
          const lugar = await celdaDelLugar(req, env);
          const aqui =
            destino.sesion && celdasEncendidas(env).has(destino.sesion) ? destino.sesion : null;
          if (lugar !== undefined && lugar !== aqui) {
            const r = await llevarLaCuenta(env, token, aqui, lugar).catch((e: unknown) => {
              console.error('celdas: la cuenta no pudo viajar; se atiende donde vive', e);
              return null;
            });
            const acepta = ACEPTAR_OPERACION.exec(ruta)?.[1];
            const idioma = idiomaDeLaPeticion((n) => req.headers.get(n) ?? undefined);
            // Al aceptar, cualquier tropiezo suelta la oferta sin castigo y el viaje sigue su camino.
            if (r && 'error' in r && acepta) {
              await soltarOfertaSinCastigo(env, lugar, decodeURIComponent(acepta), r.usuarioId);
              return new Response(
                JSON.stringify({
                  error: `${enIdiomaDePeticion(r.error, idioma)} ${enIdiomaDePeticion(OFERTA_PASO_SIN_CASTIGO, idioma)}`,
                  codigo: 'oferta_paso_a_otro',
                  campo: null,
                }),
                { status: 409, headers: { 'content-type': 'application/json; charset=utf-8' } },
              );
            }
            // Pedir: si la mudanza falló, se atiende donde vive (como hoy).
            if (r && 'error' in r && r.codigo !== 'cuenta_no_viajo')
              return new Response(
                JSON.stringify({
                  error: enIdiomaDePeticion(r.error, idioma),
                  codigo: r.codigo,
                  campo: null,
                }),
                {
                  status: 409,
                  headers: { 'content-type': 'application/json; charset=utf-8' },
                },
              );
            if (r && !('error' in r)) destino.sesion = destino.datos = r.celda;
          }
        }
        // C-COMIDA-DEL-VISITANTE: mirar el catálogo de otro estado lo lee en su base, sin mudar a nadie.
        if (!req.headers.get(CABECERA_CELDA)) {
          const delLugar = await lecturaDelLugar(req, env);
          if (delLugar !== undefined && delLugar !== destino.datos) {
            destino.datos = delLugar;
            destino.lugar = true;
          }
        }
        // C-COLAS-DE-TODOS-LOS-ESTADOS: la foto de entrega o de la recarga de un pedido que el equipo abre
        // desde la central vive en la base donde se hizo el pedido: si la central no la tiene, se busca
        // en cada estado (la ruta revisa el permiso; un 404 no lee nada).
        if (
          req.method === 'GET' &&
          !destino.datos &&
          !req.headers.get(CABECERA_CELDA) &&
          EVIDENCIA_DE_PEDIDO.test(ruta)
        )
          destino.buscarEnLosEstados = true;
        // C-COLAS-DE-TODOS-LOS-ESTADOS: el menú y la campana suman lo de cada estado. Manda la base de la
        // sesión: a quien no es del equipo, otra base no le contesta y solo ve lo suyo.
        if (destino.todas && req.method === 'GET' && ruta === AVISOS_DEL_PANEL)
          return juntarCeldas(app, req, env, ctx, destino.sesion, destino.sesion);
        if (RUTAS_QUE_SE_JUNTAN.test(ruta)) {
          const url = new URL(req.url);
          // La cuenta que nombra la dirección manda; la del cuerpo, solo si el panel no dijo la base de
          // la fila (una operación nombrada en la dirección vive donde empezó, no donde vive su conductor).
          const delCamino = await baseDeLaCuentaNombrada(env, [
            ...idsDelCamino(ruta),
            ...idsDeLaConsulta(url),
          ]);
          if (destino.todas && SE_SUMAN_SOLAS.test(ruta)) {
            destino.todas = false;
            destino.datos = null;
          } else if (destino.todas)
            return juntarCeldas(
              app,
              req,
              env,
              ctx,
              destino.sesion,
              delCamino !== undefined ? delCamino : await baseDeLaZonaNombrada(env, ruta, url),
            );
          // El regalo masivo a clientes se hace en la base de la ciudad elegida: allí viven sus cuentas.
          if (req.method === 'POST' && REGALO_MASIVO.test(ruta)) {
            const zona = await zonaDelRegaloMasivo(req);
            if (!zona)
              return new Response(
                JSON.stringify({
                  error: enIdiomaDePeticion(
                    MENSAJE_REGALO_MASIVO_POR_CIUDAD,
                    idiomaDeLaPeticion((n) => req.headers.get(n) ?? undefined),
                  ),
                  codigo: 'regalo_masivo_por_ciudad',
                  campo: 'zonaId',
                }),
                { status: 409, headers: { 'content-type': 'application/json; charset=utf-8' } },
              );
            const celda = await celdaDeZonaConCatalogo(env, zona);
            destino.datos = celda && celdasEncendidas(env).has(celda) ? celda : null;
          }
          const deSuGente =
            req.method !== 'GET' &&
            !req.headers.get(CABECERA_CELDA) &&
            DE_LA_GENTE_DE_LA_ZONA.test(ruta)
              ? await zonaDeLaGente(req, ruta)
              : null;
          if (deSuGente) {
            const celda = await celdaDeZonaConCatalogo(env, deSuGente);
            destino.datos = celda && celdasEncendidas(env).has(celda) ? celda : null;
          } else if (delCamino !== undefined) destino.datos = delCamino;
          else if (!req.headers.get(CABECERA_CELDA) && req.method !== 'GET') {
            const delCuerpo = await baseDeLaCuentaNombrada(env, await idsDelCuerpo(req));
            if (delCuerpo !== undefined) destino.datos = delCuerpo;
            else destino.buscarEnLosEstados = true;
          }
        }
      }
      // C-COLAS-DE-TODOS-LOS-ESTADOS: el Gerente de un estado encendido entra en la base de su estado
      // (allí vive su panel); la sesión nace con el prefijo de ese estado.
      if (req.method === 'POST' && ruta === ENTRADA_GERENTE && !tokenDe(req)?.includes('.')) {
        const suya = await baseDelGerentePorCelular(env, req);
        if (suya !== undefined) destino.sesion = destino.datos = suya;
      }
      // C-CORTE-SIN-ESCRITORES: mientras un estado se muda, sus cuentas leen pero no escriben, ni en su
      // base nueva ni en la central (la sesión de antes, sin prefijo, todavía llega a la central).
      if (!SOLO_LEEN.has(req.method) && !rutaSiempreAbierta(ruta) && ruta !== RUTA_MUDANZA) {
        const corte = await celdasEnCorte(env);
        if (corte.size) {
          const suyo =
            destino.sesion ??
            destino.datos ??
            (await estadoDeLaSesionEnLaCentral(env, tokenDe(req)));
          if (suyo && corte.has(suyo)) return respuestaEnCorte(req);
        }
        // C-REMITENTE-ESPERA-EL-CORTE: el WhatsApp y el correo de soporte entran sin sesión.
        const detenidos = new Set([...corte, ...(await celdasEnPausa(env))]);
        if (detenidos.size && (await remitenteDetenido(req, env, detenidos)))
          return respuestaEnCorte(req);
      }
      // C-PAUSA-POR-ESTADO: quien vive en un estado en pausa recibe el aviso amable; el equipo (con su
      // sesión en la central) sigue mirándolo para arreglarlo.
      const suEstado = destino.sesion ?? (tokenDe(req) ? null : destino.datos);
      if (suEstado && !rutaSiempreAbierta(ruta) && (await celdasEnPausa(env)).has(suEstado))
        return respuestaEnPausa(req);
      const r = envDeDestino(env, destino);
      if ('error' in r) {
        console.error(`celdas: ${r.error}; no se atiende`);
        return noDisponible();
      }
      // C-BASE-OCUPADA: toda base de la petición repite UNA vez la lectura que choca con la saturación.
      const token = tokenDe(req);
      const copia = token ? req.clone() : null;
      const otraVez = destino.buscarEnLosEstados && !destino.datos ? req.clone() : null;
      // C-ENLACE-ENCUENTRA-SU-ESTADO: un enlace de la persona se busca en la base que lo tenga.
      const conLlave = LLAVE_DE_API.test(ruta) && Boolean(req.headers.get('x-api-key'));
      const enlace = conLlave || esEnlacePublico(ruta) ? req.clone() : null;
      let res = await app.fetch(req, conBasesConReintento(r.env), ctx);
      const falta = (x: Response) => noEstabaAqui(ruta, x) || (conLlave && x.status === 401);
      if (enlace && falta(res)) {
        const ya = r.env.CELDA ?? null;
        for (const c of [null, ...listaEncendidas(env)]) {
          if (c === ya) continue;
          const e = envDeDestino(env, {
            sesion: token ? destino.sesion : c,
            datos: c,
            lugar: true,
          });
          if ('error' in e) continue;
          const intento = await app.fetch(enlace.clone(), conBasesConReintento(e.env), ctx);
          if (!falta(intento)) {
            res = intento;
            break;
          }
        }
      }
      // C-EQUIPO-EN-LA-BASE-DE-LA-CUENTA: un cambio del equipo sobre una fila que la central no tiene (un
      // papel, un vehículo, un cargo, un ticket de una cuenta que vive en un estado) se busca en cada
      // estado encendido. Un 404 no escribió nada.
      if (res.status === 404 && otraVez)
        for (const c of listaEncendidas(env)) {
          const e = envDeDestino(env, { sesion: destino.sesion, datos: c });
          if ('error' in e) continue;
          const intento = await app.fetch(otraVez.clone(), conBasesConReintento(e.env), ctx);
          if (intento.status !== 404) {
            res = intento;
            break;
          }
        }
      // C-REPLICA-AL-INSTANTE: lo que el equipo cambia en la central llega a cada estado encendido en el
      // acto, no en la siguiente vuelta del reloj (un minuto con la tarifa o el servicio viejos).
      if (res.ok && !r.env.CELDA && cambiaLoGlobal(req.method, ruta)) await replicarAlInstante(env);
      // C-MODO-VISITANTE: la cuenta pudo viajar hace un momento y esta instancia recordaba la base vieja.
      // Un 401 con token mira la central sin memoria y, si la sesión vive en otra base, repite allí.
      if (res.status !== 401 || !copia || !token) return res;
      const ahora = await sesionSegunLaCentral(env, token).catch(() => 'fallo' as const);
      if (ahora === 'fallo') return noDisponible();
      if (ahora === undefined || ahora === destino.sesion) return res;
      const otra = envDeDestino(env, {
        sesion: ahora,
        datos: req.headers.get(CABECERA_CELDA) || destino.lugar ? destino.datos : ahora,
        lugar: destino.lugar,
      });
      if ('error' in otra) return res;
      return app.fetch(copia, conBasesConReintento(otra.env), ctx);
    },
  };
}

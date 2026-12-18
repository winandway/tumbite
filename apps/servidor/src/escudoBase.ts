/**
 * C-ESCUDO-BASE (18 dic 2026, plan de arquitectura V4 aprobado por Richard: «esa es la parte más grave
 * que tenemos… mañana es el gran lanzamiento de Valencia») — todos los países · servidor (protege
 * también a las versiones de Driver ya instaladas).
 *
 * La etapa 0 del plan: proteger el servicio ANTES de que la carga llegue a D1.
 *
 * 1. Termómetro (por copia del servidor): cada «D1 DB is overloaded» calienta la base 20 s.
 * 2. Memoria de lecturas por identidad: lo que Driver lee y no cambia en segundos (resumen 15 s, avisos
 *    15 s, perfil 5 min, lo secundario 1 min) sale de aquí sin tocar la base. La clave lleva la huella
 *    de la sesión, la ruta, la app con su versión, el idioma y la celda: nunca se mezcla gente. Una
 *    escritura de esa sesión borra lo suyo. Lo que decide viajes, ofertas, pedidos y dinero (estado,
 *    ofertas, viaje actual, billetera, panel de servicios) NUNCA pasa por aquí.
 * 3. Con la base caliente: lo secundario sin copia contesta 503 «base ocupada» con Retry-After al azar,
 *    sin tocar D1; el resumen y los avisos sirven su última copia (hasta 5 min) en vez de leer.
 * 4. Los errores de saturación no se escriben en la base saturada: se cuentan aquí y salen en UNA fila
 *    de resumen por minuto, cuando la base ya se enfrió (`resumenSaturaciones`).
 *
 * La memoria es por copia del servidor y nunca dura más que su clase. En las pruebas está apagada,
 * salvo en las del escudo.
 */
import type { MiddlewareHandler } from 'hono';
import { CODIGO_BASE_OCUPADA, MENSAJE_BASE_OCUPADA } from './baseOcupada';
import { esMenor, leerCabeceraApp, plataformaDeCabeceraApp } from './versionApp';

// ---------------------------------------------------------------------------------------------------
// 1. El termómetro
// ---------------------------------------------------------------------------------------------------

/** Cuánto dura caliente la base después de la última saturación vista en esta copia. */
export const MS_BASE_CALIENTE = 20_000;
let ultimaSaturacion = -Infinity;
let reloj = () => Date.now();

/** Solo las pruebas: reloj de mentira y termómetro en frío. */
export function _probarEscudo(op: { reloj?: () => number; enfriar?: boolean; encender?: boolean }) {
  if (op.reloj) reloj = op.reloj;
  if (op.enfriar) {
    ultimaSaturacion = -Infinity;
    msCalmaMedia = MS_CALMA_MEDIA;
    memoria.clear();
    pendientes.clear();
    ultimoResumen = -Infinity;
  }
  if (op.encender !== undefined) forzado = op.encender;
}

export function anotarSaturacion() {
  const ahora = reloj();
  const hace = ahora - ultimaSaturacion;
  // Recaída: la base se volvió a saturar al poco de soltar la calma (con 5 s no da abasto). La próxima
  // calma dura el doble, hasta una hora. Si pasó un buen rato limpia en el ritmo normal, vuelve a 10 min.
  if (hace >= msCalmaMedia && hace < msCalmaMedia + MS_RECAIDA) {
    msCalmaMedia = Math.min(msCalmaMedia * 2, MS_CALMA_MEDIA_TOPE);
  } else if (hace >= msCalmaMedia + MS_RECAIDA) {
    msCalmaMedia = MS_CALMA_MEDIA;
  }
  ultimaSaturacion = ahora;
}
export const baseCaliente = () => reloj() - ultimaSaturacion < MS_BASE_CALIENTE;

// ---------------------------------------------------------------------------------------------------
// 2. Las clases de lectura
// ---------------------------------------------------------------------------------------------------

export type ClaseLectura = 'resumen' | 'avisos' | 'perfil' | 'secundaria' | 'vivoViejo';

/**
 * Cuánto vale la copia de cada clase (plan V4: resumen 10 a 20 s, avisos 15 s). «perfil» quedó en 1 min,
 * no 5: lo cambia también otra persona (el Gerente que asignan, la flota, el grupo de la zona) y esa
 * escritura no borra la copia de quien lo mira.
 */
export const MS_CLASE: ReadonlyMap<ClaseLectura, number> = new Map([
  ['resumen', 15_000],
  ['avisos', 15_000],
  ['perfil', 60_000],
  ['secundaria', 60_000],
  ['vivoViejo', 10_000],
]);

/**
 * Las versiones de Driver sin pregunta corta (Android antes de la 0.1.116, del 16 dic) piden TODO lo vivo
 * cada 5 s y no obedecen el ritmo del servidor: en la prueba de carga, uno de cada diez teléfonos así
 * bastaba para saturar la base. A ellas (y solo a ellas) lo vivo les sale de una copia de 10 s; toda
 * escritura suya la borra (aceptar, llegar, terminar se ven en el acto) y las ofertas les siguen llegando
 * por el aviso al celular. El iPhone no entra: su cabecera siempre dice 0.1.0.
 */
export const VERSION_CON_PREGUNTA_CORTA = [0, 1, 116] as const;
export const RUTAS_VIVAS: ReadonlySet<string> = new Set([
  '/datos/repartidor/estado',
  '/datos/repartidor/ofertas',
  '/datos/conductor/operaciones/actual',
  '/datos/conductor/operaciones/ofertas',
  '/datos/v1/flex/conductor/rutas',
  '/datos/billetera',
  '/datos/conductor/panel-servicios',
]);
export function esDriverSinPreguntaCorta(cabecera: string | undefined): boolean {
  const cab = leerCabeceraApp(cabecera);
  if (!cab || cab.app !== 'repartidor') return false;
  const plataforma = plataformaDeCabeceraApp(cabecera);
  if (plataforma === 'ios' || plataforma === 'web') return false;
  return esMenor(cab.version, VERSION_CON_PREGUNTA_CORTA);
}
/** Con la base caliente, el resumen y los avisos sirven su última copia hasta esto. */
export const MS_COPIA_VIEJA = 300_000;

/**
 * Lista cerrada. Lo que no está aquí no se toca (pasa directo, como siempre). Nunca agregar rutas que
 * deciden viajes, ofertas, pedidos o dinero: el estado, las ofertas, el viaje actual, la billetera y el
 * panel de servicios se piden cuando la pregunta corta avisa que algo cambió y tienen que ser frescos.
 */
export const CLASE_DE_RUTA: ReadonlyMap<string, ClaseLectura> = new Map([
  ['/datos/repartidor/saldo-prepago', 'resumen'],
  ['/datos/conductor/que-te-falta', 'resumen'],
  ['/datos/conductor/verificacion', 'resumen'],
  ['/datos/repartidor/ganancias', 'resumen'],
  ['/datos/repartidor/avisos', 'avisos'],
  // `/datos/cuentas/perfil` NUNCA va aquí: las puertas del correo y del celular lo miran cada pocos
  // segundos esperando la confirmación, que llega desde el enlace del correo (otra sesión). Con copia, el
  // cliente que ya confirmó se quedaba esperando (recorrido «sin canal para el código», 18 dic).
  ['/datos/cuentas/lugar', 'perfil'],
  ['/datos/cuentas/grupo-zona', 'perfil'],
  ['/datos/repartidor/mi-gerente', 'perfil'],
  ['/datos/conductor/fundador', 'perfil'],
  ['/datos/repartidor/flota', 'perfil'],
  ['/datos/repartidor/accesibilidad', 'perfil'],
  ['/datos/cuentas/pais-sugerido', 'perfil'],
  ['/datos/anuncios-internos', 'perfil'],
  ['/datos/cuentas/yo/regalo', 'secundaria'],
  ['/datos/repartidor/clientes', 'secundaria'],
  ['/datos/conductor/mediciones', 'secundaria'],
  ['/datos/repartidor/llamados', 'secundaria'],
  ['/datos/v1/flex/conductor/invitaciones', 'secundaria'],
  ['/datos/repartidor/destino', 'secundaria'],
  ['/datos/repartidor/regreso', 'secundaria'],
  ['/datos/repartidor/demanda', 'secundaria'],
  ['/datos/banners', 'secundaria'],
]);

// ---------------------------------------------------------------------------------------------------
// 3. La memoria de lecturas
// ---------------------------------------------------------------------------------------------------

type Copia = { hasta: number; viejaHasta: number; estado: number; cuerpo: string; tipo: string };
const memoria = new Map<string, Copia>();
const TOPE_COPIAS = 5_000;

const enPruebas = () =>
  typeof process !== 'undefined' &&
  Boolean((process as { env?: Record<string, string> }).env?.VITEST);
let forzado: boolean | null = null;
const encendido = () => forzado ?? !enPruebas();

async function huella(texto: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(b)]
    .slice(0, 12)
    .map((x) => x.toString(16).padStart(2, '0'))
    .join('');
}

function tokenDe(req: Request): string | null {
  const a = req.headers.get('authorization');
  if (a?.startsWith('Bearer ')) return a.slice(7).trim() || null;
  const galleta = req.headers.get('cookie') ?? '';
  const m = /(?:^|;\s*)tumbite_sesion=([^;]+)/.exec(galleta);
  return m?.[1] ?? null;
}

/** Borra todo lo guardado de una sesión (cualquier escritura suya). */
function olvidarSesion(prefijo: string) {
  for (const k of memoria.keys()) if (k.startsWith(prefijo)) memoria.delete(k);
}

/** Cuántas copias hay (para la salud y las pruebas). */
export const copiasGuardadas = () => memoria.size;

const segundosAlAzar = (min: number, max: number) =>
  String(min + Math.floor(Math.random() * (max - min + 1)));

/**
 * El escudo de lecturas. Va antes del esquema y de la sesión: una copia válida no toca la base.
 * `celda` dice en qué base vive la persona (la clave la lleva: tras una mudanza no se mezcla).
 */
export function escudoLecturas(
  celda: (c: Parameters<MiddlewareHandler>[0]) => string | undefined,
): MiddlewareHandler {
  return async (c, next) => {
    if (!encendido()) return next();
    const token = tokenDe(c.req.raw);
    if (!token) return next();
    const prefijo = `${await huella(token)}|`;
    if (c.req.method !== 'GET') {
      // Lo que la persona hace se ve en el acto: su copia se borra antes y después de escribir. La
      // ubicación llega cada pocos segundos y no cambia ninguna de estas lecturas.
      const url = new URL(c.req.url);
      if (!/^\/datos\/repartidor\/ubicacion(es)?$/.test(url.pathname)) {
        olvidarSesion(prefijo);
        await next();
        olvidarSesion(prefijo);
        return;
      }
      return next();
    }
    const url = new URL(c.req.url);
    const clase: ClaseLectura | undefined =
      CLASE_DE_RUTA.get(url.pathname) ??
      (RUTAS_VIVAS.has(url.pathname) && esDriverSinPreguntaCorta(c.req.header('x-tumbite-app'))
        ? 'vivoViejo'
        : undefined);
    if (!clase) return next();
    const clave = [
      prefijo,
      url.pathname + url.search,
      c.req.header('x-tumbite-app') ?? '',
      c.req.header('x-idioma') ?? '',
      celda(c) ?? '',
    ].join('|');
    const ahora = reloj();
    const copia = memoria.get(clave);
    const servir = (x: Copia, de: 'si' | 'vieja') =>
      new Response(x.cuerpo, {
        status: x.estado,
        headers: { 'content-type': x.tipo, 'cache-control': 'private, no-store', 'x-memoria': de },
      });
    const caliente = baseCaliente();
    // «resumen» (saldo, ganancias, verificación, lo que falta) lo cambia también otra persona: la recarga
    // del Gerente, la aprobación del robot. Con la base tranquila sale SIEMPRE fresco; la copia solo se
    // sirve con la base saturada (recorrido del Agente Divoox, 18 dic: el conductor veía el saldo viejo).
    if (copia && copia.hasta > ahora && (clase !== 'resumen' || caliente))
      return servir(copia, 'si');
    if (caliente && copia && copia.viejaHasta > ahora) return servir(copia, 'vieja');
    if (caliente && (clase === 'secundaria' || clase === 'perfil')) {
      // Lo secundario espera a que la base se enfríe: ni una lectura mientras está saturada.
      c.header('retry-after', segundosAlAzar(10, 30));
      return c.json(
        { error: MENSAJE_BASE_OCUPADA, codigo: CODIGO_BASE_OCUPADA, escudo: true },
        503,
      );
    }
    // C-SIN-PROMESA-COMPARTIDA: entre peticiones se comparte la copia, nunca una promesa (dos pantallas
    // que piden lo mismo a la vez ya las junta el teléfono, C-BASE-CARGA).
    await next();
    const res = c.res;
    const tipo = res.headers.get('content-type') ?? '';
    if (res.status !== 200 || !tipo.includes('application/json') || res.headers.get('set-cookie'))
      return;
    const cuerpo = await res.clone().text();
    const ms = MS_CLASE.get(clase) ?? 15_000;
    const vieja = clase === 'resumen' || clase === 'avisos' ? MS_COPIA_VIEJA : ms;
    if (memoria.size >= TOPE_COPIAS) memoria.clear();
    memoria.set(clave, {
      hasta: reloj() + ms,
      viejaHasta: reloj() + vieja,
      estado: 200,
      cuerpo,
      tipo,
    });
  };
}

// ---------------------------------------------------------------------------------------------------
// 4. Los errores de saturación, fuera de la base saturada
// ---------------------------------------------------------------------------------------------------

const pendientes = new Map<string, number>();
let ultimoResumen = -Infinity;
/** Como mucho una fila de resumen por minuto y por copia, y nunca con la base caliente. */
export const MS_RESUMEN_SATURACIONES = 60_000;

/** Una saturación: se cuenta aquí (no se escribe en la base). */
export function contarSaturacion(metodo: string, ruta: string) {
  anotarSaturacion();
  const k = `${metodo} ${ruta}`;
  pendientes.set(k, (pendientes.get(k) ?? 0) + 1);
  if (pendientes.size > 200) pendientes.clear();
}

/**
 * La fila de resumen, si toca: base fría, al menos un minuto desde el último resumen y algo contado.
 * El mensaje dice «D1 DB is overloaded» (las consultas de siempre lo siguen encontrando) y cuántas.
 */
export function resumenSaturaciones(): { mensaje: string; pila: string; total: number } | null {
  if (!pendientes.size || baseCaliente()) return null;
  if (reloj() - ultimoResumen < MS_RESUMEN_SATURACIONES) return null;
  ultimoResumen = reloj();
  const lista = [...pendientes.entries()].sort((a, b) => b[1] - a[1]);
  pendientes.clear();
  const total = lista.reduce((s, [, n]) => s + n, 0);
  return {
    total,
    mensaje: `D1 DB is overloaded (resumen del escudo: ${total} en esta copia del servidor)`,
    pila: lista
      .slice(0, 20)
      .map(([r, n]) => `${n} · ${r}`)
      .join('\n')
      .slice(0, 1500),
  };
}

// ---------------------------------------------------------------------------------------------------
// 5. El ritmo que el servidor le pide a Driver (también a las versiones instaladas)
// ---------------------------------------------------------------------------------------------------

/**
 * Con la base caliente, la pregunta corta pide calma a TODAS las apps que la usan (también las
 * versiones instaladas, que obedecen `cadaMs` y `completoCadaMs`): preguntar cada 15 s y la carga
 * completa de respaldo cada 5 min. Las ofertas siguen llegando al instante por el aviso al celular.
 * En frío no cambia nada (5 s y lo de siempre, C-PREGUNTA-CORTA).
 */
export const CADA_MS_CALIENTE = 15_000;
export const COMPLETO_CALIENTE_MS = 300_000;
/**
 * La calma dura más que el calor y se suelta de a poco (prueba de carga del 18 dic: con la calma de solo
 * 20 s, los 300 teléfonos volvían juntos a preguntar cada 5 s y la base se saturaba otra vez, una y otra
 * vez). Hasta 90 s después de la última saturación: cada 15 s; hasta 10 min: cada 10 s (con 300 teléfonos,
 * cada 10 s la base quedó limpia y cada 5 s volvía a saturarse); después, normal. Si al volver a 5 s
 * se satura otra vez (recaída), la próxima calma media dura el doble, hasta una hora. Sin saturaciones, nada cambia.
 */
export const MS_CALMA = 90_000;
export const MS_CALMA_MEDIA = 600_000;
/** Una saturación hasta 15 min después de soltar la calma es una recaída: la próxima calma, el doble. */
export const MS_RECAIDA = 900_000;
export const MS_CALMA_MEDIA_TOPE = 3_600_000;
let msCalmaMedia = MS_CALMA_MEDIA;
export const CADA_MS_MEDIA = 10_000;
export const COMPLETO_MEDIA_MS = 120_000;
/** El ritmo de la pregunta corta según cuánto hace de la última saturación; null = el de siempre. */
export function ritmoDeCalma(): { cadaMs: number; completoCadaMs: number } | null {
  const hace = reloj() - ultimaSaturacion;
  if (hace < MS_CALMA) return { cadaMs: CADA_MS_CALIENTE, completoCadaMs: COMPLETO_CALIENTE_MS };
  if (hace < msCalmaMedia) return { cadaMs: CADA_MS_MEDIA, completoCadaMs: COMPLETO_MEDIA_MS };
  return null;
}

/** Los segundos del Retry-After de una base ocupada: al azar, para que no vuelvan todos juntos. */
export const reintentarEnSegundos = () => segundosAlAzar(2, 8);

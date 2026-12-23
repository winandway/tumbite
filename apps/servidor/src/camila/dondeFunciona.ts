import { type Entorno, entornoDeHost } from '@tumbite/compartido';
import type { Env } from '../env';
import type { IdiomaCamila } from './identidad';

/**
 * C-CAMILA-CIUDADES-DE-LA-BASE (23 dic 2026, Gerencia: Camila le dijo por WhatsApp a conductores de
 * Valencia «En Valencia todavía no hay servicio», con 35 viajes terminados allá) — todos los países.
 *
 * Dónde funciona Divoox lo dice la BASE, nunca un texto escrito a mano: la misma pieza con que la web
 * dice qué ciudades tienen algo abierto (`abiertosParaLaWeb`: zona activa, servicio encendido y con
 * quien lo tome, sin zonas de pruebas). Una zona activa sin ningún servicio abierto no cuenta.
 * Si la persona tiene cuenta con ciudad, se usa SU ciudad. Camila NUNCA niega el servicio de una
 * ciudad por su cuenta: si no la ve en la lista, dice que la app muestra lo que hay en esa dirección.
 * NO volver a escribir nombres de ciudades en los textos de Camila.
 */
export type CiudadAbierta = {
  pais: string;
  clave: string;
  nombre: string;
  servicios: { id: string; es: string; en: string }[];
};

/** Diez minutos de memoria: la lectura pasa por cada servicio y ciudad (con su propia caché). */
export const MEMORIA_CIUDADES_MS = 10 * 60_000;
const memoria = new WeakMap<D1Database, { hasta: number; ciudades: CiudadAbierta[] }>();

/** El entorno del sitio (pruebas no exige la apertura de pasajeros por país), sin petición a mano. */
function entornoDelSitio(env: Pick<Env, 'SITIO_URL'>): Entorno | null {
  try {
    return env.SITIO_URL ? entornoDeHost(new URL(env.SITIO_URL).host) : null;
  } catch {
    console.error('camila/dondeFunciona: SITIO_URL no es una dirección');
    return null;
  }
}

/** Las ciudades con algo abierto hoy, con su nombre público. Una lectura (y la de la pieza). */
export async function ciudadesAbiertas(
  db: D1Database,
  env: Pick<Env, 'SITIO_URL'>,
  ahora = Date.now(),
): Promise<CiudadAbierta[]> {
  const ya = memoria.get(db);
  if (ya && ya.hasta > ahora) return ya.ciudades;
  // Se carga al usarla: las rutas importan a Camila y Camila no puede importar las rutas al arrancar.
  const { abiertosParaLaWeb, claveCiudadPublica } = await import('../rutas/servicios');
  const [abiertos, { results: zonas }] = await Promise.all([
    abiertosParaLaWeb(db, entornoDelSitio(env)),
    db
      .prepare('SELECT nombre, pais FROM zonas WHERE activa = 1 ORDER BY nombre')
      .all<{ nombre: string; pais: string }>(),
  ]);
  const nombreDe = new Map(
    zonas.map((z) => [`${z.pais.toUpperCase()}|${claveCiudadPublica(z.nombre)}`, z.nombre]),
  );
  const ciudades: CiudadAbierta[] = [];
  for (const [pais, cs] of Object.entries(abiertos.ciudades))
    for (const [clave, servicios] of Object.entries(cs)) {
      const nombre = nombreDe.get(`${pais.toUpperCase()}|${clave}`);
      if (nombre && servicios.length) ciudades.push({ pais, clave, nombre, servicios });
    }
  memoria.set(db, { hasta: ahora + MEMORIA_CIUDADES_MS, ciudades });
  return ciudades;
}

const nombrePais = (pais: string, idioma: IdiomaCamila) => {
  try {
    return new Intl.DisplayNames([idioma], { type: 'region' }).of(pais.toUpperCase()) ?? pais;
  } catch {
    return pais;
  }
};

const enLista = (xs: string[], idioma: IdiomaCamila) =>
  xs.length < 2
    ? (xs[0] ?? '')
    : `${xs.slice(0, -1).join(', ')} ${idioma === 'en' ? 'and' : 'y'} ${xs.at(-1)}`;

/** La ciudad de la cuenta (por su zona), si tiene algo abierto. */
async function ciudadDeLaZona(db: D1Database, zonaId: string | null, ciudades: CiudadAbierta[]) {
  if (!zonaId) return null;
  const { claveCiudadPublica } = await import('../rutas/servicios');
  const z = await db
    .prepare('SELECT nombre, pais FROM zonas WHERE id = ?')
    .bind(zonaId)
    .first<{ nombre: string; pais: string }>();
  if (!z) return null;
  const clave = claveCiudadPublica(z.nombre);
  return (
    ciudades.find((c) => c.pais.toUpperCase() === z.pais.toUpperCase() && c.clave === clave) ?? {
      pais: z.pais,
      clave,
      nombre: z.nombre,
      servicios: [],
    }
  );
}

export type DondeFunciona = {
  /** Lo que recibe el modelo (en español, como el resto de sus instrucciones). */
  paraElModelo: string;
  /** La frase para contestar sin IA, en el idioma de la persona. */
  paraLaPersona: string;
};

/** El botón con el nombre que tiene en la app de esa persona (el modelo lo copia tal cual). */
const botonAvisame = (idioma: IdiomaCamila) =>
  idioma === 'en' ? '«Notify me when it arrives»' : '«Avísame cuando llegue»';

export const sinDatoModelo = (idioma: IdiomaCamila) =>
  `- Dónde funciona hoy: en varias ciudades de Venezuela, y abre ciudad por ciudad. Ahora no tienes la lista de ciudades: NUNCA digas que una ciudad no tiene servicio; di que la app muestra lo que hay en su dirección y, si todavía no llegamos, le ofrece ${botonAvisame(idioma)}. Cualquier persona puede crear su cuenta en cualquier país.`;

/** Dónde funciona Divoox, leído de la base, con la ciudad de la cuenta si la hay. */
export async function dondeFunciona(
  db: D1Database,
  env: Pick<Env, 'SITIO_URL'>,
  zonaDeLaCuenta: string | null,
  idioma: IdiomaCamila,
): Promise<DondeFunciona> {
  let ciudades: CiudadAbierta[];
  try {
    ciudades = await ciudadesAbiertas(db, env);
  } catch (e) {
    console.error('camila/dondeFunciona: no se pudo leer las ciudades abiertas', e);
    ciudades = [];
  }
  const suya = await ciudadDeLaZona(db, zonaDeLaCuenta, ciudades).catch((e: unknown) => {
    console.error('camila/dondeFunciona: no se pudo leer la ciudad de la cuenta', e);
    return null;
  });
  const avisame =
    idioma === 'en'
      ? 'The app shows what is available at your address and, if we are not there yet, offers “Notify me when it arrives.”'
      : 'La app te muestra lo que hay en tu dirección y, si todavía no llegamos, te ofrece «Avísame cuando llegue».';
  if (!ciudades.length)
    return {
      paraElModelo: sinDatoModelo(idioma),
      paraLaPersona:
        idioma === 'en'
          ? `We are opening city by city. ${avisame}`
          : `Abrimos ciudad por ciudad. ${avisame}`,
    };
  const porPais = new Map<string, string[]>();
  for (const c of ciudades) porPais.set(c.pais, [...(porPais.get(c.pais) ?? []), c.nombre]);
  // Cada ciudad con lo que tiene abierto: sin eso el modelo sumaba servicios que ahí no hay.
  const listaModelo = [...porPais.keys()]
    .map(
      (p) =>
        `${nombrePais(p, 'es')}: ${ciudades
          .filter((c) => c.pais === p)
          .map((c) => `${c.nombre} (${c.servicios.map((x) => x.es).join(', ')})`)
          .join(', ')}`,
    )
    .join('; ');
  const listaPersona = [...porPais]
    .map(([p, ns]) =>
      idioma === 'en'
        ? `in ${nombrePais(p, 'en')}: ${enLista(ns, 'en')}`
        : `en ${nombrePais(p, 'es')}: ${enLista(ns, 'es')}`,
    )
    .join('; ');
  const servicios = (c: CiudadAbierta, i: IdiomaCamila) =>
    enLista(
      c.servicios.map((s) => (i === 'en' ? s.en : s.es)),
      i,
    );
  const deLaCuentaModelo = suya
    ? suya.servicios.length
      ? ` La ciudad de la cuenta de esta persona es ${suya.nombre}: ahí ya funcionan ${servicios(suya, 'es')}. Usa esa ciudad.`
      : ` La ciudad de la cuenta de esta persona es ${suya.nombre}; no la ves en la lista: no le digas que no hay servicio, dile que la app le muestra lo que hay en su dirección.`
    : '';
  const deLaCuentaPersona = suya?.servicios.length
    ? idioma === 'en'
      ? ` In your city, ${suya.nombre}, you can already use ${servicios(suya, 'en')}.`
      : ` En tu ciudad, ${suya.nombre}, ya funcionan ${servicios(suya, 'es')}.`
    : '';
  return {
    paraElModelo: `- Dónde funciona hoy (leído ahora de la base; es la única lista válida): ${listaModelo}. Abre ciudad por ciudad. Cualquier persona puede crear su cuenta en cualquier país. NUNCA digas que una ciudad no tiene servicio: si no la ves en la lista, di que la app muestra lo que hay en su dirección y, si todavía no llegamos, le ofrece ${botonAvisame(idioma)}. Si hablas de una ciudad, nombra SOLO los servicios que tiene entre paréntesis; no sumes otros.${deLaCuentaModelo}`,
    paraLaPersona: `${idioma === 'en' ? `Today we are ${listaPersona}.` : `Hoy estamos ${listaPersona}.`}${deLaCuentaPersona} ${avisame}`,
  };
}

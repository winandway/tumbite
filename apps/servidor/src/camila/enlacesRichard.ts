import { telefonoCanonico } from '@tumbite/compartido';
import type { Env } from '../env';
import { esDueno } from '../accesoInterno';

/**
 * C-CAMILA-ENLACES-RICHARD (30 nov 2026, pedido de Richard por Gerencia) — todos los países.
 *
 * Cuando Richard le pide a Camila por WhatsApp un enlace del panel que usa seguido («pásame el link
 * de las ciudades», «dónde agrego una ciudad», «mis enlaces»), Camila se lo pasa al momento, completo y
 * con https, sin pasar por la IA. SOLO a Richard: el número que escribe tiene que ser el celular de una
 * cuenta del equipo (rol admin, activa) cuyo correo está en ADMIN_CORREOS (el dueño del sitio). A
 * cualquier otro número nunca se le da un enlace del panel: su mensaje sigue a Camila como siempre, y
 * Camila no conoce la dirección privada (la arma solo esta pieza, con la semilla del sitio).
 *
 * Los enlaces son los CORTOS del panel (`/panel/zones`…, lista única RUTAS_CORTAS_ADMIN): piden entrar a
 * la cuenta y, con la sesión del equipo, saltan a la pantalla bajo la dirección privada. La dirección
 * privada (C-SUPERADMIN) nunca viaja por WhatsApp: sin sesión, ella dice «Esta página no existe».
 * La lista es fija: una pantalla nueva entra aquí con su clave, su nombre y sus palabras.
 */
export type EnlaceRichard = {
  clave: string;
  nombre: { es: string; en: string };
  /** Dirección corta del panel (`/panel` + esto) o una dirección completa. */
  panel?: string;
  url?: string;
  /** Palabras que lo piden (sin acentos, en minúsculas). */
  palabras: RegExp;
};

export const ENLACES_RICHARD: readonly EnlaceRichard[] = [
  {
    clave: 'agregar-ciudad',
    nombre: {
      es: 'Agregar o abrir una ciudad (Zonas, «Nueva zona»)',
      en: 'Add or open a city (Zones, “New zone”)',
    },
    panel: '/zones',
    palabras: /\b(ciudad|ciudades|zona|zonas|city|cities|zone|zones)\b/,
  },
  {
    clave: 'abrir-servicio',
    nombre: {
      es: 'Abrir un servicio de viajes en una ciudad (Países y servicios)',
      en: 'Open a ride service in a city (Countries and services)',
    },
    panel: '/moto',
    palabras: /\b(ciudad|ciudades|city|cities|pais|paises|servicio|servicios|country|countries)\b/,
  },
  {
    clave: 'ciudades',
    nombre: { es: 'Ver las ciudades abiertas', en: 'See the open cities' },
    panel: '/cities',
    palabras: /\b(ciudad|ciudades|city|cities)\b/,
  },
  {
    clave: 'verificaciones',
    nombre: { es: 'Verificaciones', en: 'Verifications' },
    panel: '/verifications',
    palabras:
      /\b(verificacion|verificaciones|verificar|papeles|documentos|verification|verifications)\b/,
  },
  {
    clave: 'agentes',
    nombre: { es: 'Agentes y su caja', en: 'Agents and their cash' },
    panel: '/agents',
    palabras: /\b(agente|agentes|caja|agent|agents|cash)\b/,
  },
  {
    clave: 'gerentes',
    nombre: {
      es: 'Gerentes de Zona y su equipo',
      en: 'Zone Managers and their team',
    },
    panel: '/zone-managers',
    palabras: /\b(gerente|gerentes|lider|lideres|mi equipo|equipos?|manager|managers|team)\b/,
  },
  {
    clave: 'buscador',
    nombre: {
      es: 'Buscador de fichas (arriba, en el panel)',
      en: 'Record search (at the top of the panel)',
    },
    panel: '',
    palabras: /\b(buscador|buscar|fichas?|panel|search)\b/,
  },
  {
    clave: 'progreso',
    nombre: { es: 'Página de progreso', en: 'Progress page' },
    url: 'https://divoox-progreso.sitios.dev',
    palabras: /\b(progreso|progress)\b/,
  },
];

/** Pide un enlace: «link», «enlace», «dónde agrego…», «pásame…», «mis enlaces». */
const PIDE_ENLACE =
  /\b(link|links|enlace|enlaces|url|direccion|donde|pasame|mandame|enviame|dame|agrego|agregar|abro|abrir|where|send me|add)\b/;
const TODOS =
  /\b(mis (links|enlaces)|todos los (links|enlaces)|lista de (links|enlaces)|my links|all links)\b/;

const normal = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Qué enlaces pide el texto (vacío: no pide ninguno). */
export function enlacesPedidos(texto: string): EnlaceRichard[] {
  // «Gerente de Zona» es una sola cosa: su «zona» no pide el enlace de las zonas.
  const t = normal(texto).replace(/\b(gerentes?) de zonas?\b/g, '$1');
  if (!t) return [];
  if (TODOS.test(t)) return [...ENLACES_RICHARD];
  if (!PIDE_ENLACE.test(t)) return [];
  const hay = ENLACES_RICHARD.filter((e) => e.palabras.test(t));
  // «el link del panel» o «mándame los links» sin tema: la lista entera.
  if (!hay.length && /\b(links|enlaces)\b/.test(t)) return [...ENLACES_RICHARD];
  // «panel» solo pide el buscador cuando no pidió otra cosa.
  const temas = hay.filter((e) => e.clave !== 'buscador');
  return temas.length ? temas : hay;
}

/** ¿Este número es el de Richard (el dueño del sitio con su cuenta del equipo)? */
export async function esNumeroDeRichard(
  env: Pick<Env, 'ADMIN_CORREOS'>,
  db: D1Database,
  telefono: string,
): Promise<boolean> {
  const canonico = telefonoCanonico(telefono) ?? telefono.replace(/\D/g, '');
  if (!canonico) return false;
  const filas = await db
    .prepare(
      "SELECT correo FROM usuarios WHERE telefono_canonico IN (?1, ?2) AND rol = 'admin' AND activo = 1",
    )
    .bind(canonico, telefono)
    .all<{ correo: string }>();
  return (filas.results ?? []).some((f) => esDueno(env, f.correo));
}

/**
 * La respuesta con los enlaces, o null si no corresponde (no es Richard o no pidió un enlace).
 * Nunca lanza: ante cualquier duda, el mensaje sigue a Camila como siempre.
 */
export async function respuestaEnlacesRichard(
  env: Env,
  db: D1Database,
  telefono: string,
  texto: string,
  idioma: 'es' | 'en' = 'es',
): Promise<string | null> {
  const pedidos = enlacesPedidos(texto);
  if (!pedidos.length) return null;
  if (!(await esNumeroDeRichard(env, db, telefono))) return null;
  const sitio = (env.SITIO_URL ?? 'https://divoox.com').replace(/\/+$/, '');
  const lineas = pedidos.map(
    (e) =>
      `${idioma === 'en' ? e.nombre.en : e.nombre.es}:\n${e.url ?? `${sitio}/panel${e.panel ?? ''}`}`,
  );
  const cabeza =
    idioma === 'en'
      ? pedidos.length === 1
        ? 'Here is the link:'
        : 'Here are the links:'
      : pedidos.length === 1
        ? 'Aquí tienes el enlace:'
        : 'Aquí tienes los enlaces:';
  return `${cabeza}\n\n${lineas.join('\n\n')}`;
}

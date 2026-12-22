/**
 * C-DOMINIO-DIVISIONES (21 dic 2026, Richard por Gerencia; cambiado el 22 dic) — todos los países.
 * El panel de empresas de Divoox Flex es software APARTE, en su propia carpeta y su propio sitio
 * (flex.divoox.com), por seguridad: el sitio de divoox.com nunca sirve ese subdominio.
 *
 * Es la ÚNICA pieza que dice el dominio de cada división:
 * - `sitioDeDivision`: la raíz de los enlaces al panel de la división (invitaciones del dueño y de los
 *   miembros). Sale de la variable del servidor `FLEX_SITIO_URL`; sin ella, los enlaces se quedan en
 *   el sitio principal (divoox.com/panel/business). Encender el sitio aparte es poner la variable.
 * - `destinoEnDivision`: si el subdominio llega al sitio principal (porque todavía apunta aquí), cada
 *   página se manda a la misma dirección en divoox.com. La API, fotos y archivos no se mueven.
 * El seguimiento (/track), la ubicación (/deliver) y la invitación del conductor son páginas de
 * divoox.com y se quedan ahí.
 */

export const DOMINIO_DIVOOX = 'divoox.com';

export const DIVISIONES = {
  flex: { host: 'flex.divoox.com' },
} as const;

export type Division = keyof typeof DIVISIONES;

/** Adónde lleva la raíz del subdominio mientras llega al sitio principal: el panel de empresas. */
const RAIZ_DE_DIVISION = '/panel/business';
const HOSTS = new Map<string, Division>(
  (Object.entries(DIVISIONES) as [Division, { host: string }][]).map(([n, d]) => [d.host, n]),
);

const sinPuerto = (host: string) => (host.toLowerCase().split(':')[0] ?? '').trim();

/** La división dueña de un subdominio, o null si el host no es de ninguna. */
export function divisionDeHost(host: string): Division | null {
  return HOSTS.get(sinPuerto(host)) ?? null;
}

/**
 * La raíz de los enlaces al panel de una división: su sitio propio si está encendido (una dirección
 * https válida en la variable del servidor), y si no, el sitio principal donde corre el servidor.
 */
export function sitioDeDivision(
  _division: Division,
  sitio: string,
  propio?: string | null,
): string {
  const limpio = sitio.replace(/\/$/, '');
  const p = propio?.trim();
  if (!p) return limpio;
  try {
    const u = new URL(p);
    if (u.protocol !== 'https:' && u.hostname !== 'localhost') return limpio;
    return `${u.origin}${u.pathname}`.replace(/\/$/, '');
  } catch {
    return limpio;
  }
}

/**
 * En el sitio principal, una página pedida en el subdominio de una división va a la misma dirección
 * en divoox.com (302). null si no hay que mover nada.
 */
export function destinoEnDivision(url: URL, metodo: string): string | null {
  if (metodo !== 'GET' && metodo !== 'HEAD') return null;
  if (!divisionDeHost(url.hostname)) return null;
  const ruta = url.pathname;
  if (ruta === '/datos' || ruta.startsWith('/datos/') || ruta.startsWith('/media/')) return null;
  // Un archivo (tiene extensión: .js, .css, .webp, .txt…) se sirve tal cual.
  if (/\.[a-z0-9]{2,5}$/i.test(ruta)) return null;
  // La raíz del subdominio es el panel de la división (como en su sitio aparte), nunca la portada.
  const destino = !ruta || ruta === '/' ? RAIZ_DE_DIVISION : ruta;
  return `https://${DOMINIO_DIVOOX}${destino}${url.search}`;
}

/**
 * El origen (https://host) del sitio propio de una división, si está encendido; null si no. Es el
 * ÚNICO origen ajeno al que el servidor abre su API con la sesión (CORS con credenciales).
 */
export function origenDeDivision(propio?: string | null): string | null {
  const p = propio?.trim();
  if (!p) return null;
  try {
    const u = new URL(p);
    if (u.protocol !== 'https:') return null;
    // Solo un subdominio conocido de una división: nunca un sitio ajeno aunque la variable lo diga.
    return divisionDeHost(u.host) ? u.origin : null;
  } catch {
    return null;
  }
}

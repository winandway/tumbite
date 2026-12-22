/**
 * C-DOMINIO-DIVISIONES (21 dic 2026, Richard por Gerencia) — todos los países. Cada división de Divoox
 * puede tener su propio subdominio. La primera es Divoox Flex, en flex.divoox.com: ahí abren su página
 * pública, el panel de empresas (/panel/business), el seguimiento (/track) y la confirmación de la
 * ubicación (/deliver). divoox.com/panel/business y divoox.com/flex siguen vivos: nada se rompe para
 * quien ya tiene el enlace.
 *
 * Es la ÚNICA pieza que dice el dominio de cada división. El servidor y el panel la leen para armar
 * los enlaces (invitaciones, seguimiento, ubicación, botones de la página pública) y para decidir qué
 * se sirve en cada subdominio. Fuera de producción (pruebas, vistas previas, la computadora) los
 * enlaces se quedan en el sitio donde se está: así nunca se manda a nadie a producción desde pruebas.
 */

export const DOMINIO_DIVOOX = 'divoox.com';

export const DIVISIONES = {
  flex: {
    host: 'flex.divoox.com',
    /** La página pública de la división: la raíz del subdominio lleva aquí. */
    portada: '/flex',
    /** Las páginas que viven en el subdominio (con o sin /es delante). El resto va a divoox.com. */
    prefijos: ['/flex', '/panel', '/track', '/deliver/', '/driver/join/'],
  },
} as const;

export type Division = keyof typeof DIVISIONES;
type DatosDivision = (typeof DIVISIONES)[Division];
const PORNOMBRE = new Map<Division, DatosDivision>(
  Object.entries(DIVISIONES) as [Division, DatosDivision][],
);
const datos = (d: Division): DatosDivision => PORNOMBRE.get(d) ?? DIVISIONES.flex;

const sinPuerto = (host: string) => (host.toLowerCase().split(':')[0] ?? '').trim();

/** La división dueña de un subdominio, o null si el host no es de ninguna. */
export function divisionDeHost(host: string): Division | null {
  const h = sinPuerto(host);
  for (const [nombre, d] of PORNOMBRE) if (d.host === h) return nombre;
  return null;
}

/**
 * La raíz de los enlaces de una división, a partir del sitio donde corre el servidor: en producción
 * (divoox.com, o un subdominio suyo) es el subdominio de la división; en cualquier otro sitio, el mismo
 * sitio.
 */
export function sitioDeDivision(division: Division, sitio: string): string {
  const limpio = sitio.replace(/\/$/, '');
  let host: string;
  try {
    host = new URL(limpio).hostname.toLowerCase();
  } catch {
    return limpio;
  }
  const produccion = host === DOMINIO_DIVOOX || host.endsWith(`.${DOMINIO_DIVOOX}`);
  return produccion ? `https://${datos(division).host}` : limpio;
}

/** ¿Esta ruta (con o sin /es) se sirve en el subdominio de la división? */
export function rutaDeDivision(division: Division, ruta: string): boolean {
  const sinEs = ruta === '/es' ? '/' : ruta.startsWith('/es/') ? ruta.slice(3) : ruta;
  if (sinEs === '/') return true;
  return datos(division).prefijos.some((p) =>
    p.endsWith('/') ? sinEs.startsWith(p) : sinEs === p || sinEs.startsWith(`${p}/`),
  );
}

/**
 * Qué hacer con una página pedida en el subdominio de una división: null si se sirve ahí mismo, o la
 * dirección a la que se manda (la raíz, a la portada de la división; lo que no es de la división, a
 * divoox.com con la misma ruta). Lo que no es una página (la API, fotos, archivos) nunca se mueve.
 */
export function destinoEnDivision(url: URL, metodo: string): string | null {
  if (metodo !== 'GET' && metodo !== 'HEAD') return null;
  const division = divisionDeHost(url.hostname);
  if (!division) return null;
  const ruta = url.pathname;
  if (ruta === '/datos' || ruta.startsWith('/datos/') || ruta.startsWith('/media/')) return null;
  // Un archivo (tiene extensión: .js, .css, .webp, .txt…) se sirve tal cual.
  if (/\.[a-z0-9]{2,5}$/i.test(ruta)) return null;
  const d = datos(division);
  if (ruta === '/' || ruta === '') return `${d.portada}${url.search}`;
  if (ruta === '/es' || ruta === '/es/') return `/es${d.portada}${url.search}`;
  if (rutaDeDivision(division, ruta)) return null;
  return `https://${DOMINIO_DIVOOX}${ruta}${url.search}`;
}

/**
 * El enlace a una página de una división desde el sitio público: absoluto al subdominio cuando se
 * está en producción (divoox.com), y relativo en cualquier otro sitio (pruebas, la computadora) o
 * cuando ya se está en el subdominio.
 */
export function enlaceDivision(division: Division, ruta: string, hostActual: string): string {
  const h = sinPuerto(hostActual);
  if (h === DOMINIO_DIVOOX || h === `www.${DOMINIO_DIVOOX}`)
    return `https://${datos(division).host}${ruta}`;
  return ruta;
}

/**
 * C-IPHONE-SOLO-VIAJES: las únicas pantallas de la variante «viajes». Un enlace, un aviso o una
 * dirección vieja que apunte a otra cosa (comida, tiendas, paquetes…) cae en el inicio.
 */
const PANTALLAS = [
  '/ride',
  '/rides',
  '/fixed-ride',
  '/fixed-rides',
  '/trusted-drivers',
  '/account',
  '/wallet',
  '/notifications',
  '/sign-in',
] as const;

/** Las páginas compartidas que se ven dentro de la app: solo el seguimiento de un viaje. */
export function paginaDeViaje(ruta: string | undefined | null): boolean {
  if (typeof ruta !== 'string') return false;
  const camino = ruta.split('?')[0] ?? '';
  return /^\/(ride|driver-trip)\/[\w-]{4,80}$/.test(camino);
}

/** La ruta interna a la que se entra, o «/» si no es de esta variante. */
export function rutaDeViajes(interna: string): string {
  const [camino = '/', consulta = ''] = interna.split('?');
  const limpio = camino.replace(/\/+$/, '') || '/';
  if (limpio === '/') return '/';
  if ((PANTALLAS as readonly string[]).includes(limpio)) return interna;
  if (limpio === '/pagina') {
    const ruta = new URLSearchParams(consulta).get('ruta');
    return paginaDeViaje(ruta) ? interna : '/';
  }
  return '/';
}

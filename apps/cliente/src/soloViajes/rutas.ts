import { PANTALLAS_VIAJES_IPHONE } from '@tumbite/compartido';
import { viajeDeEstaApp } from '../variante';
import { AVISO_OTRO_SERVICIO } from '../viajes/rutaDelViaje';

/**
 * C-IPHONE-SOLO-VIAJES: las únicas pantallas de la variante «viajes». Un enlace, un aviso o una
 * dirección vieja que apunte a otra cosa (comida, tiendas, paquetes…) cae en el inicio.
 */
const PANTALLAS = PANTALLAS_VIAJES_IPHONE;
const MOTO_Y_CARRO = ['moto', 'carro'] as const;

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
  // Un enlace que pide otro servicio no abre un viaje de moto por error: va al inicio, que lo dice.
  if (
    limpio === '/ride' &&
    !viajeDeEstaApp(new URLSearchParams(consulta).get('servicio'), MOTO_Y_CARRO)
  )
    return `/?aviso=${AVISO_OTRO_SERVICIO}`;
  if ((PANTALLAS as readonly string[]).includes(limpio)) return interna;
  if (limpio === '/pagina') {
    const ruta = new URLSearchParams(consulta).get('ruta');
    return paginaDeViaje(ruta) ? interna : '/';
  }
  return '/';
}

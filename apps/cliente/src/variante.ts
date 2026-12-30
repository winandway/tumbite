/**
 * C-IPHONE-SOLO-VIAJES (11 dic 2026, Richard por Gerencia; condiciones del auditor de tiendas).
 * La app se compila en una de dos variantes:
 *   · «completa»: todos los servicios (la de siempre; Android y la web).
 *   · «viajes»: solo viajes en Moto y en Carro. Sus rutas viven en `src/app-viajes` y el paquete NO
 *     lleva comida, tiendas, Plus, tarjetas de regalo, referidos ni envíos.
 * La variante se fija AL COMPILAR (`EXPO_PUBLIC_DIVOOX_VARIANTE=viajes`), nunca al usar la app: aquí
 * no se pregunta por el aparato, la tienda ni la cuenta. La app declara al servidor qué servicios
 * pinta y el servidor responde igual a todo el que declare lo mismo (C-APP-DECLARA-LO-QUE-PINTA).
 */
export const SOLO_VIAJES = process.env.EXPO_PUBLIC_DIVOOX_VARIANTE === 'viajes';

/** Los servicios que pinta esta compilación, en su orden (null: todos los del catálogo). */
export const SERVICIOS_QUE_PINTA: readonly string[] | null = SOLO_VIAJES ? ['moto', 'carro'] : null;

/**
 * ¿Ese viaje es de los que muestra esta compilación? En la completa, todos. En la variante «viajes»,
 * solo Moto y Carro: un enlace o un aviso de otro servicio no se abre aquí. Sin el dato (un servidor
 * viejo), es un viaje de los de siempre.
 */
export function viajeDeEstaApp(
  servicio: string | null | undefined,
  pinta: readonly string[] | null = SERVICIOS_QUE_PINTA,
): boolean {
  return !pinta || !servicio || pinta.includes(servicio);
}

/**
 * Los servicios de un viaje fijo en esta compilación. La variante «viajes» no ofrece envíos: ni el
 * botón en el formulario ni los viajes fijos de envío en la lista.
 */
export const SERVICIOS_FIJOS: readonly ('moto' | 'carro' | 'envios')[] = SOLO_VIAJES
  ? ['moto', 'carro']
  : ['moto', 'carro', 'envios'];

/** Lo que se le declara al servidor en la dirección («pinta=moto,carro»), o vacío. */
export const DECLARA_PINTA = SERVICIOS_QUE_PINTA ? `pinta=${SERVICIOS_QUE_PINTA.join(',')}` : '';

/** Agrega la declaración a una dirección del servidor (no la toca en la variante completa). */
export function conLoQuePinta(ruta: string): string {
  if (!DECLARA_PINTA) return ruta;
  return `${ruta}${ruta.includes('?') ? '&' : '?'}${DECLARA_PINTA}`;
}

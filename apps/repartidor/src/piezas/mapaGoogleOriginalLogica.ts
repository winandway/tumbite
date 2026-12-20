import type { AjusteTemaMapa } from '@tumbite/compartido/src/temaMapa';

/**
 * C-DRIVER-MAPA-GOOGLE (20 dic 2026, orden de Richard) — todos los países · solo Driver.
 *
 * Los conductores piden el mapa de Google «de siempre»: con sus colores, los nombres de los negocios
 * (la farmacia, la panadería, la iglesia: por ahí se ubican para llegar al pasajero) y los edificios
 * en relieve. El estilo propio de Divoox (gris claro, sin puntos de interés ni edificios) se queda en
 * las demás apps y en la web; en el mapa principal de Driver se quita.
 *
 * Esta es la parte pura: qué tema toca y qué propiedades se le ponen al `<MapView>` ENCIMA de las de
 * la pieza única (`usePropsMapaDivoox`), que no se toca.
 */
export type TemaMapaDriver = 'dia' | 'noche';

/**
 * «Claro» y «Oscuro» mandan siempre. En «Automático» el mapa sigue al teléfono: oscuro si el teléfono
 * está en modo oscuro. (La app de hoy va fija en claro en `app.json`, así que el teléfono siempre
 * contesta «claro» hasta que la app admita el modo oscuro; el interruptor de la cuenta sí funciona.)
 */
export function temaMapaDriver(
  ajuste: AjusteTemaMapa,
  sistemaOscuro: boolean | null | undefined,
): TemaMapaDriver {
  if (ajuste === 'oscuro') return 'noche';
  if (ajuste === 'claro') return 'dia';
  return sistemaOscuro ? 'noche' : 'dia';
}

/**
 * Lo que pisa a `coloresMapa`: sin estilo propio (el mapa de Google tal como viene), con puntos de
 * interés y edificios en relieve. De noche, el modo oscuro del propio mapa, no una paleta nuestra.
 * Los planos interiores siguen apagados: en la calle no sirven y gastan datos.
 */
export function propsMapaGoogleOriginal(tema: TemaMapaDriver) {
  return {
    customMapStyle: undefined,
    userInterfaceStyle: tema === 'noche' ? ('dark' as const) : ('light' as const),
    showsPointsOfInterests: true,
    showsBuildings: true,
    showsIndoors: false,
  };
}

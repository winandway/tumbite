/**
 * C-OFERTA-15-SEGUNDOS (15 dic 2026, emergencia en Ciudad Guayana; decidido por Gerencia según el
 * estándar del mercado) — todos los países, solo servidor. Cuánto dura la oferta de un viaje o envío
 * antes de pasar al siguiente conductor, en UNA sola pieza por servicio y país.
 *
 * Por qué 15 segundos en Moto y Carro: Uber y DiDi ofrecen el viaje a un conductor a la vez, el más
 * cercano, con una ventana corta (unos 15 segundos [INF], fuentes públicas en
 * docs/investigaciones-rea/2026-12-15-desconexiones-conductor.md). Con 30 segundos, un pasajero que
 * cancela al minuto o a los tres solo alcanzaba a dos o cuatro conductores (Guayana, 15 dic: 16
 * viajes de Carro, cancelados entre 5 y 323 segundos). Driver no cuenta el tiempo por su lado: usa
 * los segundos que le da el servidor (C-OFERTA-TIEMPO-REAL), así que no hace falta otra versión.
 *
 * Envíos, Carga y lo demás siguen con 30 segundos: el conductor lee la carga, el tamaño y el
 * destino antes de aceptar.
 *
 * Las tres ofertas vencidas seguidas que desconectan (C-OFERTAS-SIN-RESPUESTA) se quedan en 3: la
 * regla cuenta ofertas, no segundos, igual que Uber, que desconecta a quien deja pasar varias
 * solicitudes seguidas (C-OFERTAS-SIN-RESPUESTA). Con 15 segundos, tres vencidas son 45 segundos de silencio en tres viajes
 * distintos, y eso sigue siendo la señal de un teléfono que no suena. El número se puede cambiar en
 * el panel (C-TRABADAS-AUTO) si la práctica muestra lo contrario.
 */

/** Lo de siempre: la oferta de un viaje o envío sin ajuste propio. */
export const SEGUNDOS_OFERTA_OPERACION = 30;

/** Por servicio (todos los países). Lo que no está aquí dura SEGUNDOS_OFERTA_OPERACION. */
const POR_SERVICIO: ReadonlyMap<string, number> = new Map([
  ['moto', 15],
  ['carro', 15],
]);

/**
 * Por país y servicio, si un país necesita otro tiempo (clave «PAÍS:servicio», p. ej. «VE:moto»).
 * Hoy ninguno: todos siguen el estándar del mercado.
 */
const POR_PAIS: ReadonlyMap<string, number> = new Map();

/** Los segundos que dura la oferta de este servicio en este país. */
export function segundosOfertaOperacion(servicio: string, pais: string | null | undefined): number {
  const propio = pais ? POR_PAIS.get(`${pais.toUpperCase()}:${servicio}`) : undefined;
  return propio ?? POR_SERVICIO.get(servicio) ?? SEGUNDOS_OFERTA_OPERACION;
}

/**
 * C-OFERTA-30-SEGUNDOS (16 dic 2026, emergencia por orden de Richard) — todos los países, solo
 * servidor. Cuánto dura la oferta de un viaje o envío antes de pasar al siguiente conductor, en UNA
 * sola pieza por servicio y país.
 *
 * Moto y Carro duran 30 segundos, como todo lo demás. El 15 dic se bajaron a 15 segundos diciendo
 * que era el estándar de Uber y DiDi: eso era [INF], una inferencia, no un dato verificado. El dato
 * real de producción lo desmintió: de 190 ofertas ACEPTADAS en 14 días con 30 segundos, solo 130
 * (68 %) se aceptaron dentro de los 15 segundos; el promedio fue 13,2 s y 31 tardaron más de 20 s.
 * Con 15 segundos se perdía una de cada tres aceptaciones: la gente no alcanza a sacar el teléfono
 * del bolsillo. Richard lo revirtió el 16 dic.
 *
 * NO se cambia este tiempo otra vez sin el estudio con REA (duración de la oferta en las apps
 * grandes con fuentes [DOC]/[OBS] más nuestra distribución real de tiempos de aceptación por
 * servicio y ciudad, en docs/investigaciones-rea/) y sin el visto bueno de Gerencia.
 *
 * Driver no cuenta el tiempo por su lado: usa los segundos que le da el servidor
 * (C-OFERTA-TIEMPO-REAL). Las tres ofertas vencidas seguidas que desconectan
 * (C-OFERTAS-SIN-RESPUESTA) siguen en 3 y se pueden cambiar en el panel (C-TRABADAS-AUTO).
 */

/** Lo de siempre: la oferta de un viaje o envío sin ajuste propio. */
export const SEGUNDOS_OFERTA_OPERACION = 30;

/** Por servicio (todos los países). Lo que no está aquí dura SEGUNDOS_OFERTA_OPERACION. */
const POR_SERVICIO: ReadonlyMap<string, number> = new Map();

/**
 * Por país y servicio, si un país necesita otro tiempo (clave «PAÍS:servicio», p. ej. «VE:moto»).
 * Hoy ninguno.
 */
const POR_PAIS: ReadonlyMap<string, number> = new Map();

/** Los segundos que dura la oferta de este servicio en este país. */
export function segundosOfertaOperacion(servicio: string, pais: string | null | undefined): number {
  const propio = pais ? POR_PAIS.get(`${pais.toUpperCase()}:${servicio}`) : undefined;
  return propio ?? POR_SERVICIO.get(servicio) ?? SEGUNDOS_OFERTA_OPERACION;
}

import { z } from 'zod';
import { SERVICIOS_VIAJE, type ServicioViaje } from './viajes';

/**
 * C-RADIO-OFERTA-PRECIO (17 dic 2026, Richard por Gerencia) — todos los países, todos los servicios de
 * viaje y envío (la Comida va por su lado). Hasta qué distancia de la recogida se le ofrece un viaje a
 * un conductor. LA regla vive aquí, en una sola pieza: la usan el despacho, la cotización («¿hay
 * conductores cerca?») y el llamado de Camila a los desconectados.
 *
 * Por qué: antes el radio era fijo, 15 km para todo. El 17 dic un viaje de Moto en Valencia que le
 * dejaba 1,58 al conductor se ofreció en cadena a doce conductores, los últimos a 7,7, 8,6, 11,3 y
 * 13,6 km; nadie lo tomó y quedó «sin conductor». En Guayana, un viaje de Unare al centro de Puerto
 * Ordaz de dos o tres dólares les llegaba a conductores en San Félix.
 *
 * Cómo lo hacen los grandes (ficha docs/investigaciones-rea/2026-12-17-radio-oferta-precio.md):
 * - [DOC] El radio máximo de búsqueda es proporcional al largo del viaje y las ampliaciones las corta
 *   la espera máxima aceptable (Duan et al., ICCCN 2019, con datos de DiDi).
 * - [DOC] Uber trata la recogida larga como un costo aparte (Long Pickup Premium, por tiempo hasta la
 *   recogida); sin ese pago, una recogida larga para un viaje corto no le conviene a nadie.
 * - [DOC] Bolt ofrece primero dentro del radio del conductor; fuera de él, solo marcado y sin castigo.
 * - [DOC] MATSim DRT rechaza la solicitud si nadie llega dentro de la espera máxima (`maxWaitTime`).
 * - [DOC] El precio de un viaje sale de su largo (tarifa = base + por km + por minuto, con mínimo):
 *   atar el tope al largo del viaje es atarlo al precio, en cualquier moneda, sin tabla por moneda.
 *
 * La regla, por servicio (y si hace falta por servicio y país):
 * - tope = el largo del viaje × `kmPorKmViaje`, nunca menos que `inicialKm` ni más que `techoKm`.
 *   Sin destino (no hay largo ni precio), el techo.
 * - radio de ahora = `inicialKm` + `porMinutoKm` por cada minuto que lleva buscando, sin pasar del tope.
 *   Primero los cercanos; el radio crece por rondas mientras el viaje sigue buscando (como DiDi y Bolt), en segundos y no en
 *   minutos (C-RADIO-RAPIDO).
 * - Si nadie dentro del tope lo toma, no se le ofrece a nadie más lejos: el pasajero ve «no hay
 *   conductores cerca» al minuto (C-SIN-CONDUCTORES-CERCA) y, a los 10 minutos, el viaje se cierra sin
 *   cobrarle nada.
 */

/** El techo absoluto que puede ponerse en el panel (Carga es la que más lejos va). */
export const RADIO_OFERTA_TECHO_MAX_KM = 30;

const km = (min: number, max: number) =>
  z
    .number()
    .min(min)
    .max(max)
    .refine((n) => Math.round(n * 10) === n * 10, { message: 'Un decimal como mucho.' });

/** Los cuatro números de la regla de un servicio. */
export const esquemaReglaRadioOferta = z
  .object({
    /** Radio de la primera ronda, y el mínimo del tope. */
    inicialKm: km(0.5, 15),
    /** Cuánto crece el radio por cada minuto que el viaje sigue buscando. */
    porMinutoKm: km(0, 10),
    /** Kilómetros de recogida que se aceptan por cada kilómetro de viaje. */
    kmPorKmViaje: km(0, 5),
    /** El tope más alto, por largo que sea el viaje. */
    techoKm: km(1, RADIO_OFERTA_TECHO_MAX_KM),
  })
  .refine((r) => r.inicialKm <= r.techoKm, {
    message: 'El radio inicial no puede pasar del techo.',
    path: ['inicialKm'],
  });

export type ReglaRadioOferta = z.infer<typeof esquemaReglaRadioOferta>;

/** Un ajuste propio: un servicio en todos los países (`pais` null) o en un país. */
export const esquemaAjusteRadioOferta = z
  .object({
    servicio: z.enum(SERVICIOS_VIAJE),
    pais: z
      .string()
      .regex(/^[A-Za-z]{2}$/)
      .transform((p) => p.toUpperCase())
      .nullable(),
    inicialKm: km(0.5, 15),
    porMinutoKm: km(0, 10),
    kmPorKmViaje: km(0, 5),
    techoKm: km(1, RADIO_OFERTA_TECHO_MAX_KM),
  })
  .refine((r) => r.inicialKm <= r.techoKm, {
    message: 'El radio inicial no puede pasar del techo.',
    path: ['inicialKm'],
  });

export const esquemaRadioOferta = z
  .object({ ajustes: z.array(esquemaAjusteRadioOferta).max(60) })
  .refine(
    (a) =>
      new Set(a.ajustes.map((x) => `${x.pais ?? '*'}:${x.servicio}`)).size === a.ajustes.length,
    { message: 'Hay dos ajustes para el mismo servicio y país.', path: ['ajustes'] },
  );

export type AjusteRadioOferta = z.infer<typeof esquemaAjusteRadioOferta>;
export type RadioOferta = z.infer<typeof esquemaRadioOferta>;

/**
 * De fábrica, por servicio. Moto y Carro: 3 y 4 km de primera ronda, un km de recogida por km de viaje y
 * techos de 7 y 10 km. Carga va más lejos (vale más y hay menos vehículos). Se cambian por país en
 * Configuración sin publicar nada.
 *
 * C-RADIO-RAPIDO (18 dic 2026, lanzamiento de Valencia): el radio crece 6 km por minuto (8 en Carga) y
 * llega a su tope en menos de un minuto. Con 1 km por minuto, la primera oferta de Carro tardó 4, 6 y 7
 * minutos (justo cuando el radio alcanzó al conductor más cercano, a 6 o 7 km) y 4 viajes de Moto se
 * cancelaron a los 12-50 segundos sin ninguna oferta: el pasajero no espera minutos. Lo que protege al
 * conductor y al viaje barato es el TECHO (7 y 10 km) y el tope por precio, no la lentitud.
 */
export const RADIO_OFERTA_DE_FABRICA: Record<ServicioViaje, ReglaRadioOferta> = {
  moto: { inicialKm: 3, porMinutoKm: 6, kmPorKmViaje: 1, techoKm: 7 },
  carro: { inicialKm: 4, porMinutoKm: 6, kmPorKmViaje: 1, techoKm: 10 },
  envios: { inicialKm: 3, porMinutoKm: 6, kmPorKmViaje: 1, techoKm: 8 },
  motocarga: { inicialKm: 3, porMinutoKm: 6, kmPorKmViaje: 1, techoKm: 8 },
  motocarro: { inicialKm: 3, porMinutoKm: 6, kmPorKmViaje: 1, techoKm: 8 },
  carga: { inicialKm: 5, porMinutoKm: 10, kmPorKmViaje: 1, techoKm: 15 },
};

/** Para un servicio fuera del catálogo de viajes: lo de Carro. */
const REGLA_POR_DEFECTO = RADIO_OFERTA_DE_FABRICA.carro;

export const RADIO_OFERTA_FABRICA: RadioOferta = { ajustes: [] };

/** La regla de este servicio en este país: manda el ajuste del país, luego el del servicio, luego fábrica. */
export function reglaRadioOferta(
  cfg: RadioOferta,
  servicio: string,
  pais: string | null | undefined,
): ReglaRadioOferta {
  const p = pais ? pais.toUpperCase() : null;
  const delPais = p ? cfg.ajustes.find((a) => a.servicio === servicio && a.pais === p) : null;
  const delServicio = cfg.ajustes.find((a) => a.servicio === servicio && a.pais === null);
  const elegido = delPais ?? delServicio;
  if (elegido) {
    const { inicialKm, porMinutoKm, kmPorKmViaje, techoKm } = elegido;
    return { inicialKm, porMinutoKm, kmPorKmViaje, techoKm };
  }
  return new Map(Object.entries(RADIO_OFERTA_DE_FABRICA)).get(servicio) ?? REGLA_POR_DEFECTO;
}

const unDecimal = (n: number) => Math.round(n * 10) / 10;

/**
 * C-DESPACHO-POR-RONDAS (17 dic 2026, emergencia de El Vigía: un cliente pidió Carro cuatro veces y nadie
 * respondió con conductores conectados). Como Uber y DiDi, la búsqueda se AMPLÍA por rondas: si en este
 * tiempo nadie tomó el viaje, el tope del viaje deja de ser el largo del viaje y crece por minuto
 * (`porMinutoKm`) hasta el techo del servicio. Nunca más allá del techo: el caso de Valencia (doce
 * conductores, hasta 13,6 km) sigue cerrado.
 */
export const MINUTOS_ANTES_DE_AMPLIAR_TOPE = 2;

/**
 * El radio de la oferta de ESTE viaje ahora: `topeKm` (lo más lejos que llegará nunca) y `radioKm`
 * (hasta dónde se ofrece en esta ronda). `kmViaje` null = sin destino: el techo.
 */
export function radioDeLaOferta(
  cfg: RadioOferta,
  v: {
    servicio: string;
    pais: string | null | undefined;
    kmViaje: number | null | undefined;
    minutosBuscando: number;
  },
): { radioKm: number; topeKm: number } {
  const r = reglaRadioOferta(cfg, v.servicio, v.pais);
  const largo = v.kmViaje != null && Number.isFinite(v.kmViaje) ? Math.max(0, v.kmViaje) : null;
  const minutos = Number.isFinite(v.minutosBuscando) ? Math.max(0, v.minutosBuscando) : 0;
  const topeViaje =
    largo == null ? r.techoKm : Math.min(r.techoKm, Math.max(r.inicialKm, largo * r.kmPorKmViaje));
  // C-DESPACHO-POR-RONDAS: pasados MINUTOS_ANTES_DE_AMPLIAR_TOPE sin que nadie lo tome, el tope crece.
  const tope = Math.min(
    r.techoKm,
    topeViaje + r.porMinutoKm * Math.max(0, minutos - MINUTOS_ANTES_DE_AMPLIAR_TOPE),
  );
  const radio = Math.min(tope, r.inicialKm + r.porMinutoKm * minutos);
  return { radioKm: unDecimal(radio), topeKm: unDecimal(tope) };
}

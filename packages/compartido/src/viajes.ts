import type { Idioma } from './idiomas';
import { carroceriaRecibePasajeros } from './carrocerias';
import { z } from 'zod';
import { distanciaKm } from './catalogo';
import { AYUDANTES_MAXIMOS, MERCANCIAS_FRIO, RANGOS_FRIO, VEHICULOS_CARGA } from './carga';

/**
 * Divoox Moto · Fase M1 (C-VIAJE-PRECIO-FIJO): tarifa de un servicio de pasajeros en una ciudad y
 * su cotización con PRECIO FIJO antes de pedir, como Uber Moto, DiDi Moto y los demás
 * (docs/PLAN-MOTO-PASAJEROS.md §2). Ninguna cifra vive en el código: todas salen de la tarifa que
 * guarda el superadmin. Puro: lo usan el servidor, las apps y las pruebas.
 *
 * Montos SIEMPRE en la unidad menor de la moneda de la ciudad, enteros. Porcentajes en puntos base.
 */

/** Servicios de pasajeros que se cotizan con tarifa (Carro viene después con lo mismo). */
/** C-CARGA (8 dic 2026): Carga (fletes y mudanzas) se cotiza igual, con su vehículo y ayudantes. */
/** C-MOTOCARGA (13 dic 2026): Motocarga (moto de tres ruedas con cajón) se cotiza igual, con su tarifa. */
/** C-MOTOCARRO (13 dic 2026): Motocarro (tres ruedas cerrada, con techo) lleva pasajeros con su tarifa. */
export const SERVICIOS_VIAJE = [
  'moto',
  'carro',
  'envios',
  'carga',
  'motocarga',
  'motocarro',
] as const;
export type ServicioViaje = (typeof SERVICIOS_VIAJE)[number];

const monto = z.number().int().min(0).max(100_000_000);
const segundos = (max: number) => z.number().int().min(0).max(max);

export const esquemaTarifaViaje = z
  .object({
    base: monto,
    /** Por kilómetro recorrido. */
    porKm: monto,
    /** Por minuto de viaje. */
    porMinuto: monto,
    /** Lo menos que cuesta un viaje. */
    minimo: monto,
    /** Espera gratis desde que el conductor llega; después se cobra por minuto. */
    esperaGratisS: segundos(1800).default(300),
    porMinutoEspera: monto.default(0),
    /** Ventana en la que el pasajero cancela gratis desde que pidió. */
    cancelacionGratisS: segundos(1800).default(120),
    cargoCancelacion: monto.default(0),
    cargoNoSePresento: monto.default(0),
    /** Tope del precio dinámico (10 000 = sin recargo; 20 000 = hasta el doble). */
    topeDinamicoPb: z.number().int().min(10_000).max(30_000).default(10_000),
    /** El total se redondea a este paso (100 = de cien en cien pesos). */
    redondeo: z.number().int().min(1).max(100_000).default(1),
    /**
     * Cargo fijo por viaje, aparte del precio del recorrido (Uber lo llama tarifa de operación; aquí
     * también cubre el seguro del pasajero). No cuenta para el mínimo ni lleva recargo dinámico.
     */
    cargoFijo: monto.default(0),
    /**
     * Carro grande (XL, 6 plazas o más), como «Extra room» de Uber: su precio es el del carro normal por
     * este factor (15 000 = × 1,5). Sin él, la ciudad no ofrece XL.
     */
    xlPb: z.number().int().min(10_000).max(30_000).optional(),
    /**
     * C-CARRO-CATEGORIAS (14 nov 2026): Comfort y Premium, como Uber Comfort y Uber Black. Su precio es
     * el del carro normal por este factor (12 500 = × 1,25). Sin el factor, la ciudad no ofrece esa
     * categoría.
     */
    comfortPb: z.number().int().min(10_000).max(40_000).optional(),
    premiumPb: z.number().int().min(10_000).max(40_000).optional(),
    /**
     * C-VIAJE-PARADAS (14 nov 2026): espera gratis en cada parada intermedia; después se cobra por
     * minuto empezado con `porMinutoEspera`, como la espera en la recogida.
     */
    esperaParadaGratisS: segundos(1800).default(120),
    /** C-ENVIOS: valor declarado máximo de un paquete (unidad menor). */
    valorMaximo: monto.optional(),
    /**
     * C-CARGA (8 dic 2026): en la tarifa de Carga, la base es la pick-up y cada vehículo más grande va
     * por su factor (12 500 = × 1,25). Sin el factor, la ciudad no ofrece ese vehículo.
     */
    cargaVanPb: z.number().int().min(10_000).max(60_000).optional(),
    carga350Pb: z.number().int().min(10_000).max(60_000).optional(),
    cargaCerradoPb: z.number().int().min(10_000).max(60_000).optional(),
    /** C-CARGA-REFRIGERADA (13 dic 2026): el camión refrigerado; sin factor, la ciudad no lo ofrece. */
    cargaRefrigeradoPb: z.number().int().min(10_000).max(60_000).optional(),
    /** Su mínimo por viaje, en centavos (vacío = el del factor). */
    cargaRefrigeradoMinimo: z.number().int().min(0).max(1_000_000).optional(),
    cargaMudanzaPb: z.number().int().min(10_000).max(60_000).optional(),
    /** C-CARGA: lo que suma cada ayudante pedido (es del conductor, que trae a sus ayudantes). */
    cargoAyudante: monto.optional(),
    /** Sin mapa de rutas: distancia por calle = línea recta × este factor (13 000 = × 1,3). [INF] */
    factorCallePb: z.number().int().min(10_000).max(20_000).default(13_000),
    /** Sin mapa de rutas: velocidad media para estimar el tiempo, por ciudad. [INF] */
    velocidadKmh: z.number().int().min(5).max(80).default(24),
    /**
     * C-DESTINO-EN-EL-PAIS (25 nov 2026): tope de seguridad de distancia de ESTA ciudad y servicio, en
     * km. Sin él vale DISTANCIA_MAXIMA_KM (alto: el destino puede estar en cualquier punto del país y
     * el conductor ve la distancia antes de aceptar).
     */
    kmMaximo: z.number().int().min(5).max(5000).optional(),
    /**
     * C-PRECIO-ZONA (24 nov 2026): el precio de la zona (etiqueta de ruta) reemplaza al calculado solo
     * si es más barato por AL MENOS esta diferencia, en puntos básicos (1000 = 10 %). Sin él, 10 %.
     */
    umbralPrecioZonaPb: z.number().int().min(0).max(9000).optional(),
    /**
     * C-RECARGO-NOCHE (25 nov 2026, Richard): recargo de noche, en puntos básicos (3000 = +30 %), sobre
     * el precio del viaje (el fijo de la zona o el calculado, el que gane). Sin él, 0 (sin recargo).
     */
    recargoNochePb: z.number().int().min(0).max(10_000).optional(),
    /** C-RECARGO-NOCHE: hora local en que empieza y termina la noche (sin ellas, 21 a 6). */
    nocheDesdeH: z.number().int().min(0).max(23).optional(),
    nocheHastaH: z.number().int().min(0).max(23).optional(),
    /**
     * C-TARIFA-MADRUGADA (17 dic 2026, Richard): la madrugada de la ciudad y el servicio (tabla
     * `tarifas_madrugada`, la cotización la copia aquí). Recargo en puntos básicos en vez del de la
     * noche (sin él, la madrugada cobra la noche de siempre) y sus horas (sin ellas, 0 a 5).
     */
    recargoMadrugadaPb: z.number().int().min(0).max(20_000).optional(),
    madrugadaDesdeH: z.number().int().min(0).max(23).optional(),
    madrugadaHastaH: z.number().int().min(0).max(23).optional(),
  })
  .refine((t) => t.minimo <= 100_000_000, { path: ['minimo'] });
export type TarifaViaje = z.infer<typeof esquemaTarifaViaje>;

/*
 * Sin mapa de rutas todavía (la llave de Google Maps está pendiente), la distancia por calle se
 * estima con la línea recta por un factor y el tiempo con una velocidad urbana media, los dos
 * guardados en la tarifa de cada ciudad. [INF]: son supuestos nuestros (Namma Yatri usa rutas
 * reales; Picap publica 33 km/h para la moto en trancón), y se reemplazan por la ruta real cuando
 * haya mapa (docs/investigaciones-rea/2026-10-28-moto-rea.md).
 */
/**
 * C-DESTINO-EN-EL-PAIS (25 nov 2026, Richard): tope de seguridad de un viaje, alto a propósito. El
 * destino puede estar en cualquier punto del país (Tucaní a Caja Seca o a Caracas); la tarifa es la
 * de siempre por km y minuto y el conductor ve la distancia antes de aceptar. Cada ciudad lo puede
 * bajar en su tarifa (`kmMaximo`, en el panel).
 */
export const DISTANCIA_MAXIMA_KM: Record<ServicioViaje, number> = {
  moto: 1500,
  carro: 1500,
  envios: 1500,
  carga: 1500,
  motocarga: 1500,
  motocarro: 1500,
};
/** El tope de un viaje con la tarifa de su ciudad. */
export const kmMaximoDe = (servicio: ServicioViaje, t: { kmMaximo?: number }) =>
  t.kmMaximo ??
  new Map(Object.entries(DISTANCIA_MAXIMA_KM)).get(servicio) ??
  DISTANCIA_MAXIMA_KM.carro;

/**
 * C-ENVIOS (30 oct 2026), como Uber Courier: lo que el cliente dice del paquete al pedir. El valor
 * declarado tiene tope por ciudad (`valorMaximo` de la tarifa; sin él, 100 en la moneda local) y quien
 * envía confirma que no manda nada prohibido.
 */
/**
 * C-ENVIO-TAMANO (14 nov 2026, todos los países): el tamaño del paquete, con categorías simples como
 * el mercado (Uber Connect y DoorDash Package Pickup piden que quepa en el vehículo y ponen un tope de
 * peso [DOC]). Cada tamaño dice qué vehículos lo llevan: el envío solo se ofrece a quien puede.
 */
export const TAMANOS_PAQUETE = ['sobre', 'pequeno', 'mediano', 'grande'] as const;
export type TamanoPaquete = (typeof TAMANOS_PAQUETE)[number];
/** Peso máximo de cada tamaño, en kilos. */
export const PAQUETE_MAX_KG: Record<TamanoPaquete, number> = {
  sobre: 1,
  pequeno: 5,
  mediano: 15,
  grande: 30,
};
/** ¿Este vehículo lleva un paquete de ese tamaño? Mediano: carro o moto con cajón. Grande: carro. */
export function vehiculoLlevaPaquete(
  tamano: TamanoPaquete,
  vehiculo: { tipo: string; conCajon?: boolean; carroceria?: string | null },
): boolean {
  // C-MOTOCARGA y C-MOTOCARRO: las de tres ruedas llevan su cajón o su cabina: cualquier tamaño.
  if (
    vehiculo.tipo === 'moto' &&
    (vehiculo.carroceria === 'motocarga' || vehiculo.carroceria === 'motocarro')
  )
    return true;
  if (tamano === 'grande') return vehiculo.tipo === 'carro';
  if (tamano === 'mediano')
    return vehiculo.tipo === 'carro' || (vehiculo.tipo === 'moto' && Boolean(vehiculo.conCajon));
  return vehiculo.tipo !== 'a_pie';
}

export const esquemaPaqueteEnvio = z.object({
  descripcion: z.string().trim().min(3).max(120),
  tamano: z.enum(TAMANOS_PAQUETE).default('pequeno'),
  valorDeclarado: z.number().int().min(0).max(100_000_000),
  destinatario: z.object({
    nombre: z.string().trim().min(2).max(60),
    telefono: z.string().trim().min(7).max(20),
  }),
  sinProhibidos: z.literal(true),
  /**
   * C-ENVIO-A-NOMBRE-DE (17 dic 2026): nombre y apellido de la persona a cuyo nombre está la compra o
   * el paquete que se busca. El conductor lo dice en la tienda y lo ve en Driver. Opcional para que las
   * apps viejas sigan pidiendo; la app nueva lo exige en su formulario.
   */
  aNombreDe: z.string().trim().min(2).max(60).optional(),
  /**
   * C-CARGA-REFRIGERADA (13 dic 2026): a qué temperatura va la carga y qué es. Obligatorio cuando se
   * pide un camión refrigerado (lo exige el servidor); en lo demás no se manda.
   */
  frio: z.object({ rango: z.enum(RANGOS_FRIO), mercancia: z.enum(MERCANCIAS_FRIO) }).optional(),
});
export type PaqueteEnvio = z.infer<typeof esquemaPaqueteEnvio>;
/** Sin tope en la tarifa de la ciudad: 100 en la unidad mayor de la moneda. */
export const VALOR_MAXIMO_ENVIO_POR_DEFECTO = 10_000;
/** Cuánto dura la cotización: después hay que volver a cotizar (precio fijo, no eterno). */
export const VIGENCIA_COTIZACION_S = 300;

type Punto = { lat: number; lng: number };

export function estimarRuta(
  t: Pick<TarifaViaje, 'factorCallePb' | 'velocidadKmh'>,
  origen: Punto,
  destino: Punto,
): { distanciaM: number; duracionS: number } {
  const km = (distanciaKm(origen, destino) * t.factorCallePb) / 10_000;
  return {
    distanciaM: Math.round(km * 1000),
    duracionS: Math.max(60, Math.round((km / t.velocidadKmh) * 3600)),
  };
}

export type DesgloseViaje = {
  base: number;
  distancia: number;
  tiempo: number;
  /** Lo que se suma para llegar al mínimo (0 si no hace falta). */
  ajusteMinimo: number;
  /** Recargo dinámico (0 sin recargo). */
  dinamico: number;
  cargoFijo: number;
  /** Lo que mueve el redondeo de la ciudad (puede ser negativo); así el desglose suma el total. */
  redondeo: number;
  total: number;
  /**
   * C-QUIEN-PAGA-VIAJES: el precio del viaje sin la tarifa de servicio (sobre él se calcula la
   * comisión), la «Tarifa de servicio de Divoox» que paga el pasajero en una línea aparte (ya sumada
   * en `total`) y quién paga la comisión en este viaje. Sin estos campos: viaje de antes (conductor).
   */
  precioViaje?: number;
  tarifaServicio?: number;
  quienPaga?: import('./quienPaga').QuienPaga;
  /**
   * C-PRECIO-ZONA (24 nov 2026): el viaje va con el precio fijo de la zona (etiqueta de ruta). Las
   * piezas del cálculo quedan en 0, `precioZona` es el precio y `calculado` lo que habría salido por
   * km y minuto (solo para el equipo). Sin estos campos: precio calculado de siempre.
   */
  precioZona?: number;
  calculado?: number;
  precioZonaId?: string;
  /** C-PRECIO-ZONA: el viaje es de ida y vuelta (la vuelta es una parada en el destino). */
  idaVuelta?: number;
  /**
   * C-RECARGO-NOCHE: lo que suma la tarifa nocturna (ya dentro de `total`) y su porcentaje en puntos
   * básicos. Sin estos campos: viaje de día o ciudad sin recargo.
   */
  recargoNoche?: number;
  especial?: { id: string; porcentaje: number; monto: number };
  recargoNochePb?: number;
  /**
   * C-TARIFA-MADRUGADA: la franja con que se cotizó cuando la madrugada cuenta en el viaje (la ciudad
   * tiene recargo de madrugada o la ruta su precio de madrugada), y `conMadrugada` = la ruta tenía precio
   * de madrugada. Sirven para la línea del recibo y para comprobar la reserva al pedir.
   */
  franjaPrecio?: FranjaPrecio;
  conMadrugada?: number;
  /**
   * C-RECARGO-NOCHE: la hora reservada con que se cotizó (solo si la app la declaró). Sin ella, la
   * cotización vale como se mostró (apps de antes, o un viaje para ahora).
   */
  horaPrecio?: string;
  /**
   * C-CARGA: el vehículo de Carga pedido, cuántos ayudantes y lo que suman (ya dentro de `total`). Sin
   * estos campos: no es Carga.
   */
  vehiculoCarga?: string;
  ayudantesN?: number;
  ayudantes?: number;
  /**
   * C-ESPERA-PUNTOS: los puntos de espera pagan el «Servicio Divoox» (ya descontados de
   * `tarifaServicio` y de `total`; `precioViaje` no cambia). Sin el campo: el viaje no usó puntos.
   */
  puntosEspera?: import('./esperaPuntos').PuntosEsperaDelViaje;
};

/** Redondeo de la mitad hacia arriba al paso de la tarifa. */
function alPaso(valor: number, paso: number): number {
  return Math.round(valor / paso) * paso;
}

/**
 * El precio fijo de un viaje: base + km + minutos, nunca menos que el mínimo, con el recargo
 * dinámico acotado por el tope de la tarifa, redondeado al paso de la ciudad.
 */
export function cotizarViaje(
  t: TarifaViaje,
  ruta: { distanciaM: number; duracionS: number },
  multiplicadorPb = 10_000,
): DesgloseViaje {
  if (!Number.isInteger(ruta.distanciaM) || ruta.distanciaM < 0)
    throw new Error('cotizarViaje: distancia inválida');
  if (!Number.isInteger(ruta.duracionS) || ruta.duracionS < 0)
    throw new Error('cotizarViaje: duración inválida');
  const mult = Math.min(Math.max(Math.round(multiplicadorPb), 10_000), t.topeDinamicoPb);
  const distancia = Math.round((t.porKm * ruta.distanciaM) / 1000);
  const tiempo = Math.round((t.porMinuto * ruta.duracionS) / 60);
  const subtotal = t.base + distancia + tiempo;
  const ajusteMinimo = Math.max(0, t.minimo - subtotal);
  const conMinimo = subtotal + ajusteMinimo;
  const dinamico = Math.round((conMinimo * (mult - 10_000)) / 10_000);
  const sinRedondeo = conMinimo + dinamico + t.cargoFijo;
  const total = Math.max(alPaso(sinRedondeo, t.redondeo), t.minimo + t.cargoFijo);
  return {
    base: t.base,
    distancia,
    tiempo,
    ajusteMinimo,
    dinamico,
    cargoFijo: t.cargoFijo,
    redondeo: total - sinRedondeo,
    total,
  };
}

/** C-RECARGO-NOCHE: la noche por defecto, la misma de la seguridad del viaje (21:00 a 06:00). */
export const NOCHE_DESDE_H = 21;
export const NOCHE_HASTA_H = 6;

/** La hora (0 a 23) en la zona horaria de la ciudad; si la zona no existe, la de UTC. */
export function horaLocal(cuando: Date, zonaHoraria: string): number {
  try {
    return (
      Number(
        new Intl.DateTimeFormat('en-US', {
          hour: 'numeric',
          hourCycle: 'h23',
          timeZone: zonaHoraria,
        })
          .format(cuando)
          .replace(/\D/g, ''),
      ) % 24
    );
  } catch {
    return cuando.getUTCHours();
  }
}

/** ¿Es de noche a esa hora en la ciudad? La noche va de `desdeH` (incluida) a `hastaH` (sin incluir). */
export function esHoraDeNoche(
  cuando: Date,
  zonaHoraria: string,
  desdeH: number = NOCHE_DESDE_H,
  hastaH: number = NOCHE_HASTA_H,
): boolean {
  if (desdeH === hastaH) return false;
  const h = horaLocal(cuando, zonaHoraria);
  return desdeH > hastaH ? h >= desdeH || h < hastaH : h >= desdeH && h < hastaH;
}

/**
 * C-TARIFA-MADRUGADA (17 dic 2026, Richard: «en el día 3 dólares y después de las 12 de la noche 5»):
 * la madrugada por defecto va de 0:00 a 5:00, el estándar del mercado (Uber cobra la noche de 23:00 a
 * 5:00 y la regla de India sube el tope de medianoche a 5:00; Bogotá termina su recargo nocturno a las
 * 5:00): docs/investigaciones-rea/2026-12-17-tarifa-madrugada.md.
 */
export const MADRUGADA_DESDE_H = 0;
export const MADRUGADA_HASTA_H = 5;

export type FranjaPrecio = 'dia' | 'noche' | 'madrugada';

type HorasFranja = Pick<
  TarifaViaje,
  'nocheDesdeH' | 'nocheHastaH' | 'madrugadaDesdeH' | 'madrugadaHastaH'
>;

/** ¿Es madrugada a esa hora en la ciudad? (desde incluida, hasta sin incluir; sin horas, 0 a 5). */
export function esHoraDeMadrugada(
  cuando: Date,
  zonaHoraria: string,
  t: Pick<TarifaViaje, 'madrugadaDesdeH' | 'madrugadaHastaH'>,
): boolean {
  return esHoraDeNoche(
    cuando,
    zonaHoraria,
    t.madrugadaDesdeH ?? MADRUGADA_DESDE_H,
    t.madrugadaHastaH ?? MADRUGADA_HASTA_H,
  );
}

/**
 * C-TARIFA-MADRUGADA: la franja de precio de esa hora. La madrugada solo cuenta si el viaje la usa
 * (`conMadrugada`: la ciudad tiene recargo de madrugada o la ruta su precio): si no, la madrugada es
 * noche, como siempre.
 */
export function franjaDePrecio(
  cuando: Date,
  zonaHoraria: string,
  t: HorasFranja,
  conMadrugada: boolean,
): FranjaPrecio {
  if (conMadrugada && esHoraDeMadrugada(cuando, zonaHoraria, t)) return 'madrugada';
  return esHoraDeNoche(cuando, zonaHoraria, t.nocheDesdeH, t.nocheHastaH) ? 'noche' : 'dia';
}

/**
 * C-TARIFA-MADRUGADA: el recargo (puntos básicos) de la ciudad a esa hora: el de madrugada si la ciudad
 * lo tiene y es madrugada; si no, el de la noche si es de noche; si no, 0.
 */
export function recargoPbDeLaHora(
  cuando: Date,
  zonaHoraria: string,
  t: HorasFranja & Pick<TarifaViaje, 'recargoNochePb' | 'recargoMadrugadaPb'>,
): number {
  if (t.recargoMadrugadaPb != null && esHoraDeMadrugada(cuando, zonaHoraria, t))
    return t.recargoMadrugadaPb;
  return esHoraDeNoche(cuando, zonaHoraria, t.nocheDesdeH, t.nocheHastaH)
    ? (t.recargoNochePb ?? 0)
    : 0;
}

/**
 * C-RECARGO-NOCHE (25 nov 2026, Richard): de noche, el precio del viaje (el que ganó entre el fijo de
 * la zona y el calculado) sube el porcentaje de la tarifa. El recargo se redondea HACIA ABAJO al paso de
 * la ciudad: de noche el precio nunca pasa el de día × (1 + recargo). Sin recargo o de día, igual.
 */
export function conRecargoNoche(
  dg: DesgloseViaje,
  t: HorasFranja & Pick<TarifaViaje, 'recargoNochePb' | 'recargoMadrugadaPb' | 'redondeo'>,
  cuando: Date,
  zonaHoraria: string,
): DesgloseViaje {
  // C-TARIFA-MADRUGADA: en la madrugada, el recargo de madrugada de la ciudad si lo tiene.
  const pb = recargoPbDeLaHora(cuando, zonaHoraria, t);
  const recargo = recargoNocheDe(dg.total, { recargoNochePb: pb, redondeo: t.redondeo });
  if (recargo <= 0) return dg;
  return { ...dg, total: dg.total + recargo, recargoNoche: recargo, recargoNochePb: pb };
}

/**
 * C-RECARGO-NOCHE: un precio que se RECALCULA a mitad de viaje (paradas, espera al cerrar) lleva el
 * recargo con que nació el viaje (`pb` guardado en su desglose; 0 = viaje de día), nunca el de la hora
 * del recálculo: la noche la decidió la hora de la cotización o de la reserva.
 */
export function conRecargoDelViaje(
  dg: DesgloseViaje,
  pb: number,
  t: Pick<TarifaViaje, 'redondeo'>,
): DesgloseViaje {
  const recargo = recargoNocheDe(dg.total, { recargoNochePb: pb, redondeo: t.redondeo });
  if (recargo <= 0) return dg;
  return { ...dg, total: dg.total + recargo, recargoNoche: recargo, recargoNochePb: pb };
}

/** C-RECARGO-NOCHE: cuánto suma la noche a un precio (redondeado hacia abajo al paso de la ciudad). */
export function recargoNocheDe(
  precio: number,
  t: Pick<TarifaViaje, 'recargoNochePb' | 'redondeo'>,
): number {
  const pb = t.recargoNochePb ?? 0;
  if (pb <= 0 || precio <= 0) return 0;
  const paso = Math.max(1, t.redondeo);
  return Math.floor(Math.floor((precio * pb) / 10_000) / paso) * paso;
}

/** Lo que cuesta la espera: gratis hasta el límite y después por minuto empezado. */
export function cargoEspera(t: TarifaViaje, segundosEsperando: number): number {
  const extra = Math.max(0, Math.floor(segundosEsperando) - t.esperaGratisS);
  return extra === 0 ? 0 : Math.ceil(extra / 60) * t.porMinutoEspera;
}

const punto = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  direccion: z.string().trim().min(3).max(200),
  /** C-PUNTO-EXACTO: punto de referencia del punto de encuentro o del destino (opcional). */
  referencia: z.string().trim().max(160).optional(),
});
/**
 * C-CARRO-CATEGORIAS: las categorías de un viaje. «estandar» es el económico; «comfort» y «premium»
 * piden un carro mejor (requisitos del perfil del país); «xl» es el carro grande (C-CARRO-XL). Solo
 * Carro tiene categorías distintas de la estándar.
 */
export const CATEGORIAS_VIAJE = ['estandar', 'comfort', 'premium', 'xl'] as const;
export type CategoriaViaje = (typeof CATEGORIAS_VIAJE)[number];
/** Las categorías que puede tener un CARRO (el XL no es categoría del carro: son sus plazas). */
export const CATEGORIAS_CARRO = ['estandar', 'comfort', 'premium'] as const;
export type CategoriaCarro = (typeof CATEGORIAS_CARRO)[number];

/** C-VIAJE-PARADAS: lo más que acepta el servidor; cada país pone su máximo en el perfil. */
export const PARADAS_MAXIMAS_ABSOLUTO = 5;

export const esquemaPuntoViaje = punto;
export type PuntoViaje = z.infer<typeof punto>;

export const esquemaCotizarViaje = z.object({
  servicio: z.enum(SERVICIOS_VIAJE),
  categoria: z.enum(CATEGORIAS_VIAJE).default('estandar'),
  origen: punto,
  /** C-VIAJE-PARADAS: paradas intermedias, en orden, entre la recogida y el destino. */
  paradas: z.array(punto).max(PARADAS_MAXIMAS_ABSOLUTO).default([]),
  destino: punto,
  /**
   * C-QUIEN-PAGA-VIAJES: la app (o la web) sabe mostrar la «Tarifa de servicio de Divoox» en una
   * línea aparte. Sin esto (apps de antes), el viaje sigue como siempre (la paga el conductor): nunca
   * se le cobra al pasajero una tarifa que su app no le muestra.
   */
  tarifaServicio: z.boolean().optional(),
  /**
   * C-ESPERA-PUNTOS: la app sabe mostrar «Tus puntos pagan el servicio». Sin esto (apps de antes), los
   * puntos no se usan y quedan guardados: nunca cambia un precio que la app no sabe explicar.
   */
  puntosEspera: z.boolean().optional(),
  /**
   * C-PRECIO-ZONA: el pasajero eligió el precio de ida y vuelta de la ruta (la vuelta va como una
   * parada en el destino y el viaje termina donde empezó). Las apps de antes no lo mandan.
   */
  idaVuelta: z.boolean().optional(),
  /**
   * C-RECARGO-NOCHE: la hora reservada de un viaje programado: la tarifa nocturna se decide con ESA
   * hora, no con la de ahora. Las apps de antes no lo mandan (se cotiza con la hora de ahora).
   */
  programadoPara: z.iso.datetime().optional(),
  /** C-CARGA: el vehículo de Carga (solo en Carga; sin él, la pick-up). */
  vehiculo: z.enum(VEHICULOS_CARGA).optional(),
  /** C-CARGA: cuántos ayudantes (0 a 3), solo en Carga. */
  ayudantes: z.number().int().min(0).max(AYUDANTES_MAXIMOS).default(0),
});

/** C-CARRO-XL: plazas mínimas del vehículo para un viaje XL. */
export const PLAZAS_XL = 6;

/** La tarifa del XL: los montos del recorrido por el factor de la ciudad (la espera y los cargos, iguales). */
export function tarifaXl<
  T extends { base: number; porKm: number; porMinuto: number; minimo: number; xlPb?: number },
>(t: T): T | null {
  if (!t.xlPb) return null;
  const f = (n: number) => Math.round((n * (t.xlPb ?? 10_000)) / 10_000);
  return {
    ...t,
    base: f(t.base),
    porKm: f(t.porKm),
    porMinuto: f(t.porMinuto),
    minimo: f(t.minimo),
  };
}
export type PedidoCotizacion = z.infer<typeof esquemaCotizarViaje>;

/**
 * C-CARRO-CATEGORIAS: la tarifa de una categoría de Carro en la ciudad (null = la ciudad no la ofrece).
 * Los montos del recorrido van por el factor de la categoría; la espera y los cargos, iguales.
 */
export function tarifaDeCategoria<
  T extends {
    base: number;
    porKm: number;
    porMinuto: number;
    minimo: number;
    xlPb?: number;
    comfortPb?: number;
    premiumPb?: number;
  },
>(t: T, categoria: CategoriaViaje): T | null {
  if (categoria === 'estandar') return t;
  if (categoria === 'xl') return tarifaXl(t);
  const factor = categoria === 'comfort' ? t.comfortPb : t.premiumPb;
  if (!factor) return null;
  const f = (n: number) => Math.round((n * factor) / 10_000);
  return {
    ...t,
    base: f(t.base),
    porKm: f(t.porKm),
    porMinuto: f(t.porMinuto),
    minimo: f(t.minimo),
  };
}

/** Las categorías que una ciudad ofrece con esa tarifa de Carro, en el orden en que se muestran. */
export function categoriasOfrecidas(t: {
  xlPb?: number;
  comfortPb?: number;
  premiumPb?: number;
}): CategoriaViaje[] {
  return CATEGORIAS_VIAJE.filter(
    (c) =>
      c === 'estandar' ||
      (c === 'comfort' && Boolean(t.comfortPb)) ||
      (c === 'premium' && Boolean(t.premiumPb)) ||
      (c === 'xl' && Boolean(t.xlPb)),
  );
}

const RANGO_CARRO: Record<CategoriaCarro, number> = { estandar: 0, comfort: 1, premium: 2 };
export const rangoCategoria = (c: string | null | undefined): number =>
  c === 'premium' ? RANGO_CARRO.premium : c === 'comfort' ? RANGO_CARRO.comfort : 0;

/**
 * C-CARRO-CATEGORIAS: ¿este carro recibe un viaje de esa categoría? Como en Uber: un carro Premium o
 * Comfort también puede recibir los viajes de las categorías de abajo, si su conductor no lo apagó
 * («aceptaMenores»); nunca recibe los de una categoría de arriba. El XL va por plazas.
 */
export function carroRecibeCategoria(
  carro: {
    categoria: string | null;
    plazas: number | null;
    aceptaMenores: boolean;
    /** C-CAMIONETA: sin carrocería (vehículos de antes) cuenta como auto. */
    carroceria?: string | null;
  },
  categoriaViaje: string | null,
): boolean {
  // C-CAMIONETA: un vehículo de carga (pick-up o camión) no lleva pasajeros.
  if (!carroceriaRecibePasajeros(carro.carroceria)) return false;
  if (categoriaViaje === 'xl') return (carro.plazas ?? 0) >= PLAZAS_XL;
  const mio = rangoCategoria(carro.categoria);
  const pedido = rangoCategoria(categoriaViaje);
  return mio === pedido || (mio > pedido && carro.aceptaMenores);
}

/** Requisitos del carro para una categoría (viven en el perfil del país). */
export type RequisitosCategoria = {
  /** Años de antigüedad como máximo (año de hoy − año del carro). */
  antiguedadMaxima: number;
  plazasMinimas: number;
  /** Además de cumplir, una persona del equipo la aprueba (Premium: modelo, interior, estado). */
  revisionManual: boolean;
};

/** ¿El carro cumple los requisitos medibles de la categoría? (La revisión manual va aparte.) */
export function carroCumpleCategoria(
  r: RequisitosCategoria,
  carro: { anio: number | null; plazas: number | null },
  anioDeHoy: number,
): boolean {
  if (carro.anio == null || anioDeHoy - carro.anio > r.antiguedadMaxima) return false;
  return (carro.plazas ?? 0) >= r.plazasMinimas;
}

/**
 * C-CARRO-DINAMICA (14 nov 2026): tarifa dinámica por zona, como el «surge» de Uber y la tarifa
 * dinámica de DiDi. El multiplicador sale de cuántos viajes buscan conductor frente a cuántos
 * conductores libres hay, por escalones, y NUNCA pasa del tope (el de la tarifa de la ciudad y el del
 * país, el menor). Por debajo de `demandaMinima` solicitudes no hay recargo: en una ciudad que
 * empieza, un solo pedido no dispara el precio.
 */
export type ConfigDinamica = {
  /** Tope del país (10 000 = sin recargo). El de la tarifa de la ciudad nunca lo supera. */
  topePb: number;
  demandaMinima: number;
  /** Escalones: desde esta razón demanda/oferta (× 100), este multiplicador. En orden creciente. */
  escalones: readonly { razonPc: number; multPb: number }[];
};

export function multiplicadorPorDemanda(
  cfg: ConfigDinamica,
  demanda: number,
  oferta: number,
  topeTarifaPb: number,
): number {
  const tope = Math.max(10_000, Math.min(cfg.topePb, topeTarifaPb));
  if (tope <= 10_000 || demanda < cfg.demandaMinima) return 10_000;
  const razonPc = Math.round((demanda * 100) / Math.max(1, oferta));
  let mult = 10_000;
  for (const e of cfg.escalones) if (razonPc >= e.razonPc) mult = Math.max(mult, e.multPb);
  return Math.min(mult, tope);
}

/** «× 1,5» («× 1.5» en inglés) para mostrar el multiplicador: una cifra decimal, sin ceros de más. */
export function textoMultiplicador(pb: number, idioma: 'es' | 'en' = 'es'): string {
  const d = String(Math.round(pb / 1000) / 10);
  return `× ${idioma === 'en' ? d : d.replace('.', ',')}`;
}

/**
 * C-VIAJE-PARADAS: lo más que se cobra de espera en UNA parada, después de la gratis (10 minutos). Una
 * parada es corta (Uber pide menos de 3 minutos [DOC]); sin este tope, un «Seguir» olvidado le cobraría
 * al pasajero horas de espera. [INF]
 */
export const ESPERA_PARADA_COBRABLE_MAX_S = 600;

/**
 * C-VIAJE-PARADAS: la espera cobrada en las paradas. Cada parada tiene su espera gratis; después,
 * por minuto empezado, hasta el tope cobrable por parada.
 */
export function cargoEsperaParadas(
  t: Pick<TarifaViaje, 'esperaParadaGratisS' | 'porMinutoEspera'>,
  segundosPorParada: readonly number[],
): number {
  return segundosPorParada.reduce((suma, s) => {
    const extra = Math.min(
      ESPERA_PARADA_COBRABLE_MAX_S,
      Math.max(0, Math.floor(s) - t.esperaParadaGratisS),
    );
    return suma + (extra === 0 ? 0 : Math.ceil(extra / 60) * t.porMinutoEspera);
  }, 0);
}

/** Estados de una parada intermedia. */
export const ESTADOS_PARADA = ['pendiente', 'en_parada', 'visitada', 'quitada'] as const;
export type EstadoParada = (typeof ESTADOS_PARADA)[number];
export type ParadaViaje = {
  orden: number;
  lat: number;
  lng: number;
  direccion: string;
  estado: EstadoParada;
};

/** C-VIAJE-PARADAS: lo que manda la app para cambiar las paradas pendientes de un viaje. */
export const esquemaCambiarParadas = z.object({
  /** Las paradas que QUEDAN por hacer, en orden (las ya visitadas no se tocan). */
  paradas: z.array(punto).max(PARADAS_MAXIMAS_ABSOLUTO),
  /** false = solo dime cuánto costaría; true = aplícalo. */
  confirmar: z.boolean().default(false),
  /** El total que la persona vio al confirmar: si cambió, se le vuelve a mostrar. */
  totalVisto: z.number().int().min(0).optional(),
});

/**
 * C-CAMBIAR-DESTINO: lo que manda la app para cambiar el destino de un viaje ya pedido. Nunca un
 * precio: el servidor lo calcula con la tarifa de la cotización.
 */
export const esquemaCambiarDestino = z.object({
  destino: punto,
  /** false = solo dime cuánto costaría; true = aplícalo (con el total que la persona vio). */
  confirmar: z.boolean().default(false),
  totalVisto: z.number().int().min(0).optional(),
});

/** C-CAMBIAR-DESTINO: el último cambio de destino que ve el conductor en la pantalla del viaje. */
export type DestinoCambiado = {
  id: string;
  antes: string;
  despues: string;
  totalAntes: number;
  totalDespues: number;
  en: string;
};

/**
 * C-MOVER-RECOGIDA (9 dic 2026): el pasajero mueve el punto de recogida después de pedir, como
 * «Edit pickup» de Uber: una sola vez, dentro de un círculo alrededor del punto con que pidió, y solo
 * antes de que el conductor toque «Llegué». El precio no cambia.
 */
export const RADIO_MOVER_RECOGIDA_M = 500;
/** Uber: «Podrás ajustar el punto de partida una única vez» (docs/investigaciones-rea/2026-12-09-mover-recogida.md). */
export const CAMBIOS_RECOGIDA_MAXIMOS = 1;
/** Estados del viaje en que se puede mover la recogida (con «Llegué» el pin queda fijo). */
export const ESTADOS_MOVER_RECOGIDA = ['buscando', 'asignado'] as const;

export const esquemaMoverRecogida = z.object({ recogida: punto });

/** C-MOVER-RECOGIDA: el último cambio de recogida que ve el conductor en la pantalla del viaje. */
export type RecogidaCambiada = { id: string; antes: string; despues: string; en: string };

/** Lo que devuelve POST /datos/viajes/cotizar. */
export type CotizacionViaje = {
  id: string;
  /** C-FOTO-RECOGIDA: si la recogida cae en una dirección guardada del pasajero y si esa tiene fotos. */
  recogida?: { guardada: boolean; conFotos: boolean; direccionId?: string | null };
  servicio: ServicioViaje;
  categoria?: CategoriaViaje;
  /** C-VIAJE-PARADAS: las paradas intermedias de la cotización, en orden. */
  paradas?: PuntoViaje[];
  /** C-CARRO-DINAMICA: el multiplicador aplicado (10 000 = precio normal). */
  multiplicadorPb?: number;
  /** C-VIAJE-PARADAS: cuántas paradas admite un viaje en esa ciudad (perfil del país). */
  paradasMaximas?: number;
  /** C-CARRO-CATEGORIAS: el precio de cada categoría que la ciudad ofrece para este trayecto. */
  opciones?: { categoria: CategoriaViaje; total: number; tarifaServicio?: number }[];
  /** C-CARGA: el vehículo de Carga pedido y cuántos ayudantes; el precio de cada vehículo de la ciudad. */
  vehiculoCarga?: string;
  ayudantes?: number;
  opcionesCarga?: { vehiculo: string; total: number }[];
  /** C-QUIEN-PAGA-VIAJES: la tarifa de servicio de Divoox de este viaje (ya sumada en `total`). */
  tarifaServicio?: number;
  quienPaga?: import('./quienPaga').QuienPaga;
  zona: { id: string; nombre: string };
  moneda: string;
  distanciaM: number;
  duracionS: number;
  /** C-RUTA-POR-CALLES: 'calles' (distancia real por calles) o 'estimada' (fórmula). */
  fuenteDistancia?: 'calles' | 'estimada';
  desglose: DesgloseViaje;
  total: number;
  venceEn: string;
  /** La tarifa es de prueba (sitio de pruebas): no es un precio comercial aprobado. */
  dePrueba: boolean;
  /** C-PAGO-MOVIL-VIAJE: con qué se puede pagar en esa ciudad (perfil del país). */
  metodosPago?: import('./perfilPasajeros').MetodoPagoViaje[];
  /** C-BS-REFERENCIA: el equivalente en la moneda local (solo informativo; null sin tasa vigente). */
  referencia?: import('./tasaReferencia').Referencia | null;
  /** C-BS-EN-MANO: la tasa fijada con la cotización (null si no aplica o no hay tasa vigente). */
  tasaLocal?: import('./tasaReferencia').TasaFijada | null;
  /** C-BS-EN-MANO: lo que se pagaría en mano (precio menos regalo), en dólares y en bolívares. */
  enMano?: import('./tasaReferencia').MontoEnMano | null;
  /**
   * C-RUTA-POR-CALLES: el pasajero ya veía otro precio para este mismo trayecto (unos 50 m, últimos
   * minutos) y cambió. La app lo dice en una línea discreta antes de pedir.
   */
  precioCambio?: boolean;
  totalAnterior?: number;
  /** C-CUPON-DIVOOX: el regalo que paga Divoox en este viaje si se paga en mano (o null). */
  regalo?: import('./regaloDivoox').RegaloDivoox | null;
  /**
   * C-PROMO-CONDUCTOR-FUNDADOR: el cliente tiene su primera carrera invitada, pero ahora no hay un
   * Conductor Fundador libre cerca. La invitación lo espera (no la pierde) y puede viajar normal.
   */
  primeraCarreraEspera?: boolean;
  /**
   * C-SALDO-CLIENTE: el Saldo Divoox disponible del pasajero (solo donde el país lo tiene encendido;
   * null o ausente = la tarjeta del saldo no aparece en la pantalla «Método de pago»).
   */
  saldoDivoox?: import('./saldoDivoox').SaldoDivooxCotizacion | null;
  /**
   * C-PAGO-MOVIL-DISPONIBLE: por cada método del país, si se puede usar en ESTE viaje (Pago Móvil
   * solo si en la zona hay un conductor conectado que lo tenga cargado). Ausente = todos disponibles.
   */
  disponibles?: Partial<Record<import('./perfilPasajeros').MetodoPagoViaje, boolean>>;
  /**
   * C-SIN-CONDUCTORES-CERCA: Moto y Carro. `hay`: al menos un conductor de este servicio conectado
   * cerca de la recogida (el radio y la frescura del despacho). Sin nadie, `otro` es el servicio
   * (Moto ↔ Carro) que sí tiene a alguien cerca, o null. Ausente (envíos o apps viejas) = no se dice nada.
   */
  conductoresCerca?: { hay: boolean; otro: 'moto' | 'carro' | null } | null;
  /** C-PRECIO-ZONA: el precio es el fijo de la zona (etiqueta de ruta), no el calculado. */
  precioZona?: boolean;
  /** C-PRECIO-ZONA: el lugar de destino de la ruta («hasta»), para decirlo en la app. */
  lugarZona?: string;
  /** C-PRECIO-ZONA: la cotización es de ida y vuelta. */
  idaVuelta?: boolean;
  /** C-PRECIO-ZONA: la ruta tiene precio de ida y vuelta y se puede elegir (total con su tarifa). */
  ofertaIdaVuelta?: { total: number } | null;
  /** C-RECARGO-NOCHE: la cotización lleva la tarifa nocturna (porcentaje en puntos básicos). */
  recargoNoche?: { pb: number; monto: number } | null;
  /**
   * C-ESPERA-PUNTOS: los puntos de espera de la persona (solo apps que los muestran y viajes donde se
   * ganan y se usan). `usados` es lo que pagan en ESTE viaje (o null); `quedan` lo que sigue guardado.
   */
  puntosEspera?: {
    saldo: number;
    /** Lo que valen todos sus puntos, en centavos de dólar (cada punto guarda su valor). */
    valor: number;
    usados: import('./esperaPuntos').PuntosEsperaDelViaje | null;
    quedan: number;
    /** Lo que valen los que quedan, en centavos de dólar. */
    quedanMonto: number;
  } | null;
};

/**
 * Lo que paga el pasajero si cancela ahora (estándar del mercado, verificado con REA en Namma
 * Yatri): gratis mientras se busca conductor; con conductor asignado, gratis durante la ventana de
 * la tarifa contada DESDE LA ASIGNACIÓN; después, el cargo de cancelación. Un viaje en curso no se
 * cancela desde la app (null).
 */
export function cargoCancelacionViaje(
  t: Pick<TarifaViaje, 'cancelacionGratisS' | 'cargoCancelacion'>,
  estado: string,
  segundosDesdeAsignacion: number | null,
): number | null {
  if (estado === 'pago_pendiente' || estado === 'buscando') return 0;
  if (estado !== 'asignado' && estado !== 'conductor_llego') return null;
  return (segundosDesdeAsignacion ?? 0) <= t.cancelacionGratisS ? 0 : t.cargoCancelacion;
}

/**
 * C-CANCELACION-JUSTA (2 dic 2026, Richard: «si el cliente cancela, se le cobra al cliente como saldo
 * deudor y se le suma directamente al mototaxista… no tenemos plata para quemarla») — todos los
 * países. Como Uber, DiDi y Bolt: gratis en los primeros minutos o si el conductor no avanzó; después,
 * lo que el conductor ya se acercó a la recogida (según su GPS) por la tarifa por km de la ciudad, con
 * el cargo de cancelación de la ciudad como mínimo y el mínimo de un viaje como tope.
 */
export const AVANCE_MINIMO_KM = 0.3;
/** «No se presentó»: el conductor espera al menos esto en el punto (5 minutos). */
export const ESPERA_NO_SE_PRESENTO_S = 300;
/** Cancelaciones cobrables por conductor por día (lo demás es gratis para el cliente: anti-abuso). */
export const TOPE_CANCELACIONES_COBRABLES_DIA = 3;
export type MotivoCargoCancelacion =
  'antes_de_asignar' | 'a_tiempo' | 'sin_avance' | 'recorrido' | 'tope_diario';
export function cargoCancelacionJusto(
  t: Pick<TarifaViaje, 'cancelacionGratisS' | 'cargoCancelacion' | 'porKm' | 'minimo'> &
    Partial<Pick<TarifaViaje, 'porMinuto'>>,
  p: {
    estado: string;
    segundosDesdeAsignacion: number | null;
    /** Km del conductor a la recogida cuando aceptó (la oferta). */
    kmAlAceptar: number | null;
    /** Km del conductor a la recogida ahora, por su GPS (null sin lectura reciente). */
    kmAhora: number | null;
    /** Cancelaciones ya cobradas a favor de este conductor hoy. */
    cobradasHoy: number;
    /**
     * C-CANCELACION-TIEMPO-Y-DISTANCIA: el precio del viaje para el conductor (sin la tarifa de servicio
     * de Divoox). Es el tope: el pasajero nunca paga por cancelar más que el viaje. Sin él, el tope es
     * el mínimo de la ciudad (como antes).
     */
    precioViaje?: number | null;
  },
): { cargo: number; km: number; motivo: MotivoCargoCancelacion } | null {
  if (p.estado === 'pago_pendiente' || p.estado === 'buscando')
    return { cargo: 0, km: 0, motivo: 'antes_de_asignar' };
  if (p.estado !== 'asignado' && p.estado !== 'conductor_llego') return null;
  if ((p.segundosDesdeAsignacion ?? 0) <= t.cancelacionGratisS)
    return { cargo: 0, km: 0, motivo: 'a_tiempo' };
  const inicial = Math.max(0, p.kmAlAceptar ?? 0);
  // Ya llegó: recorrió todo; si no, lo que se acercó (sin GPS reciente, nada comprobado).
  const km =
    p.estado === 'conductor_llego'
      ? inicial
      : p.kmAhora == null
        ? 0
        : Math.max(0, inicial - p.kmAhora);
  const kmRedondo = Math.round(km * 100) / 100;
  if (km < AVANCE_MINIMO_KM) return { cargo: 0, km: kmRedondo, motivo: 'sin_avance' };
  if (p.cobradasHoy >= TOPE_CANCELACIONES_COBRABLES_DIA)
    return { cargo: 0, km: kmRedondo, motivo: 'tope_diario' };
  const cargo = cargoPorTiempoYDistancia(t, {
    km,
    segundos: p.segundosDesdeAsignacion ?? 0,
    minimo: t.cargoCancelacion,
    precioViaje: p.precioViaje,
  });
  return { cargo, km: kmRedondo, motivo: 'recorrido' };
}

/**
 * C-CANCELACION-TIEMPO-Y-DISTANCIA (7 dic 2026, Richard: «que la aplicación sepa cuánto rodó, a dónde
 * fue, si los minutos pasaron… hacer justicia») — todos los países. Como Uber [DOC: ayuda de
 * conductores]: el conductor recibe lo MAYOR entre el cargo fijo de la ciudad y el tiempo y la
 * distancia que manejó hacia la recogida (la tarifa por km y por minuto de la ciudad). El tope es el
 * precio del viaje (antes era el mínimo de la ciudad: Raúl manejó 5 km y 14 minutos en Guayana y
 * recibió 1,00 de un viaje de 2,43).
 */
export function cargoPorTiempoYDistancia(
  t: Pick<TarifaViaje, 'porKm' | 'minimo'> & Partial<Pick<TarifaViaje, 'porMinuto'>>,
  p: { km: number; segundos: number; minimo: number; precioViaje?: number | null },
): number {
  const minimo = Math.max(0, p.minimo);
  const precio = p.precioViaje != null && p.precioViaje > 0 ? p.precioViaje : t.minimo;
  const tope = Math.max(minimo, precio);
  const minutos = Math.max(0, p.segundos) / 60;
  const recorrido = Math.round(t.porKm * Math.max(0, p.km) + (t.porMinuto ?? 0) * minutos);
  return Math.min(tope, Math.max(minimo, recorrido));
}

/**
 * «No se presentó»: el tiempo y la distancia hasta llegar y la espera (con su mínimo) o el cargo de la
 * ciudad, lo que sea mayor, hasta el precio del viaje.
 */
export function cargoNoSePresentoJusto(
  t: Pick<TarifaViaje, 'cargoNoSePresento' | 'cargoCancelacion' | 'porKm' | 'minimo'> &
    Partial<Pick<TarifaViaje, 'porMinuto'>>,
  p: {
    kmAlAceptar: number | null;
    cobradasHoy: number;
    /** Desde que aceptó hasta ahora (camino y espera). Sin dato, solo la distancia. */
    segundosDesdeAsignacion?: number | null;
    precioViaje?: number | null;
  },
): number {
  if (p.cobradasHoy >= TOPE_CANCELACIONES_COBRABLES_DIA) return 0;
  return cargoPorTiempoYDistancia(t, {
    km: Math.max(0, p.kmAlAceptar ?? 0),
    segundos: p.segundosDesdeAsignacion ?? 0,
    minimo: Math.max(t.cargoNoSePresento, t.cargoCancelacion),
    precioViaje:
      p.precioViaje != null && p.precioViaje > 0
        ? p.precioViaje
        : Math.max(t.cargoNoSePresento, t.minimo),
  });
}

/**
 * El número de emergencias de cada país (M6). El botón de emergencia de las dos apps llama aquí
 * y además avisa al equipo de Divoox con la ubicación. Uber Moto Colombia lleva al 123 [OBS].
 */
const NUMEROS_EMERGENCIA = new Map<string, string>([
  ['US', '911'],
  ['CO', '123'],
  ['VE', '911'],
  ['MX', '911'],
  // C-PERFIL-PERU: la central de la Policía Nacional del Perú.
  ['PE', '105'],
]);
export function numeroEmergencia(pais: string | null | undefined): string {
  return NUMEROS_EMERGENCIA.get((pais ?? '').toUpperCase()) ?? '911';
}
/** El botón que abre el marcador: siempre con el número escrito, por si el marcador no se abre. */
export const textoLlamarAl = (numero: string, idioma: Idioma): string =>
  idioma === 'en' ? `Call ${numero}` : `Llamar al ${numero}`;

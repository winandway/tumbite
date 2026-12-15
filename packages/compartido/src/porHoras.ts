/**
 * C-POR-HORAS (14 dic 2026, aprobado por Richard: «lo de los carros queda aprobado para comenzar a
 * trabajar ya») — todos los países; se enciende por ciudad y por vehículo desde el panel (arranca en
 * El Vigía). El cliente alquila un vehículo con conductor por horas enteras, como «Hourly Rentals» de
 * Uber, «Ride by hour» de Bolt y «Cabify por horas» (investigación:
 * docs/investigacion/carro-por-horas-referentes-2026-12-14.md).
 *
 * Aquí viven las reglas puras (sin base de datos), las mismas para el servidor y las apps:
 * - de 1 a 8 horas, con precio cerrado al pedir;
 * - cada hora se cobra con la tarifa de la franja (día o noche) en que EMPIEZA esa hora;
 * - el reloj arranca cuando el cliente sube, o al minuto 11 de la llegada del conductor;
 * - aviso a los 15 minutos del final;
 * - pasado el final sin agregar hora: 5 minutos de cortesía y luego cobro por minuto (la hora entre 60);
 * - si termina antes, se cobran las horas pedidas.
 *
 * Los precios NUNCA se escriben aquí: vienen de la tarifa de cada ciudad y vehículo (tabla
 * `tarifas_por_horas`, editable en el panel). Todo el dinero va en centavos enteros.
 */

import { horaLocal } from './viajes';

/**
 * C-POR-HORAS: lo que la app de Driver dice que sabe mostrar (cabecera `x-funciones` al pedir sus
 * ofertas). El servidor solo ofrece el servicio por horas a un Driver que lo dijo.
 */
export const FUNCION_DRIVER_POR_HORAS = 'por-horas';
export const FUNCIONES_DRIVER = [FUNCION_DRIVER_POR_HORAS].join(',');

export const SERVICIOS_POR_HORAS = ['carro', 'moto'] as const;
export type ServicioPorHoras = (typeof SERVICIOS_POR_HORAS)[number];
export const esServicioPorHoras = (s: unknown): s is ServicioPorHoras =>
  SERVICIOS_POR_HORAS.some((x) => x === s);

/** Los límites del código: el panel nunca los pasa. */
export const LIMITES_POR_HORAS = {
  horasMin: 1,
  /** El techo del código para una ciudad (el panel puede bajar el máximo, nunca subirlo). */
  horasMaxTecho: 8,
  /** Lo más que se paga al conductor por hora (centavos): un tope contra un dedo de más en el panel. */
  gananciaHoraTecho: 20_000,
} as const;

export type FranjaPorHoras = 'dia' | 'noche';

/** La tarifa por horas de una ciudad y un vehículo (lo que se edita en el panel). */
export type TarifaPorHoras = {
  servicio: ServicioPorHoras;
  /** Encendido en esta ciudad para este vehículo. */
  activo: boolean;
  moneda: string;
  /** Lo que recibe el conductor por hora de día y de noche (centavos). Igual = una sola tarifa. */
  gananciaDia: number;
  gananciaNoche: number;
  /** La noche va de `nocheDesdeH` a `nocheHastaH`, hora local de la ciudad (22 a 6). */
  nocheDesdeH: number;
  nocheHastaH: number;
  /** Lo más que se pide de una vez, contando las horas agregadas (1 a 8). */
  horasMax: number;
  /** Minutos de cortesía al pasar el final sin agregar hora. */
  cortesiaMin: number;
  /** Minutos antes del final en que llega el aviso. */
  avisoMin: number;
  /** Minutos de espera desde «Llegué» tras los cuales el reloj arranca solo (10 = al minuto 11). */
  esperaMin: number;
};

/** Valores de arranque de una tarifa nueva (lo que no es precio). Los precios los pone el panel. */
export const TARIFA_POR_HORAS_REGLAS = {
  nocheDesdeH: 22,
  nocheHastaH: 6,
  horasMax: 8,
  cortesiaMin: 5,
  avisoMin: 15,
  esperaMin: 10,
} as const;

/** El precio de una hora en una franja: lo del conductor y lo que paga el cliente (con el servicio). */
export type PrecioHora = { conductor: number; cliente: number };
export type PreciosPorHoras = Record<FranjaPorHoras, PrecioHora>;

/** El precio de una hora en su franja (día o noche). */
export const precioDeFranja = (precios: PreciosPorHoras, franja: FranjaPorHoras): PrecioHora =>
  franja === 'noche' ? precios.noche : precios.dia;

/** ¿En qué franja cae este instante? (la noche puede cruzar la medianoche: 22 a 6). */
export function franjaDe(
  cuando: Date,
  zonaHoraria: string,
  t: Pick<TarifaPorHoras, 'nocheDesdeH' | 'nocheHastaH'>,
): FranjaPorHoras {
  const desde = t.nocheDesdeH;
  const hasta = t.nocheHastaH;
  if (desde === hasta) return 'dia';
  const h = horaLocal(cuando, zonaHoraria);
  const noche = desde > hasta ? h >= desde || h < hasta : h >= desde && h < hasta;
  return noche ? 'noche' : 'dia';
}

export type HoraCobrada = {
  /** 1, 2, 3… en el orden del servicio. */
  numero: number;
  /** Cuándo empieza (ISO). */
  empieza: string;
  franja: FranjaPorHoras;
  conductor: number;
  cliente: number;
};

/**
 * Las horas de un servicio desde `inicio`: cada una con la franja en que EMPIEZA y su precio. `desde`
 * = cuántas horas ya hay antes (para «Agregar 1 hora»: la nueva empieza donde terminaba el servicio).
 */
export function horasCobradas(
  p: {
    inicio: Date;
    horas: number;
    desde?: number;
    zonaHoraria: string;
    precios: PreciosPorHoras;
  } & { tarifa: Pick<TarifaPorHoras, 'nocheDesdeH' | 'nocheHastaH'> },
): HoraCobrada[] {
  const desde = p.desde ?? 0;
  return Array.from({ length: p.horas }, (_, i) => {
    const empieza = new Date(p.inicio.getTime() + (desde + i) * 3_600_000);
    const franja = franjaDe(empieza, p.zonaHoraria, p.tarifa);
    return {
      numero: desde + i + 1,
      empieza: empieza.toISOString(),
      franja,
      conductor: precioDeFranja(p.precios, franja).conductor,
      cliente: precioDeFranja(p.precios, franja).cliente,
    };
  });
}

/** La suma de unas horas: lo del conductor y lo del cliente. */
export function sumaHoras(horas: readonly HoraCobrada[]): { conductor: number; cliente: number } {
  return horas.reduce(
    (a, h) => ({ conductor: a.conductor + h.conductor, cliente: a.cliente + h.cliente }),
    { conductor: 0, cliente: 0 },
  );
}

/** ¿Se pueden pedir estas horas? (enteras, entre 1 y el máximo de la ciudad, nunca sobre el techo). */
export function horasValidas(horas: number, horasMax: number): boolean {
  const tope = Math.min(LIMITES_POR_HORAS.horasMaxTecho, Math.max(1, Math.floor(horasMax)));
  return Number.isInteger(horas) && horas >= LIMITES_POR_HORAS.horasMin && horas <= tope;
}

/**
 * Cuándo arranca el reloj: cuando el cliente sube (el conductor toca «Empezar»), o al cumplirse
 * `esperaMin` minutos desde «Llegué» (el minuto 11 con 10), lo que pase primero. Sin «Llegué» ni
 * «Empezar», no ha arrancado (null).
 */
export function inicioDelReloj(p: {
  llegoEn: Date | null;
  iniciadoEn: Date | null;
  esperaMin: number;
}): Date | null {
  const porEspera = p.llegoEn ? new Date(p.llegoEn.getTime() + p.esperaMin * 60_000) : null;
  if (p.iniciadoEn && porEspera)
    return p.iniciadoEn.getTime() <= porEspera.getTime() ? p.iniciadoEn : porEspera;
  return p.iniciadoEn ?? porEspera;
}

export type EstadoReloj = {
  /** Cuándo arrancó (ISO) o null si todavía no. */
  inicio: string | null;
  /** Cuándo termina lo pagado (ISO) o null si no ha arrancado. */
  fin: string | null;
  /** Segundos que quedan de lo pagado (0 si ya pasó; las horas enteras si no ha arrancado). */
  restanteS: number;
  /** Segundos pasados del final (0 si no ha pasado). */
  pasadoS: number;
  /** Faltan `avisoMin` minutos o menos. */
  porTerminar: boolean;
  /** Pasó el final y sigue en la cortesía. */
  enCortesia: boolean;
  /** Pasó la cortesía: corre el cobro por minuto. */
  cobrandoExtra: boolean;
};

export function estadoDelReloj(p: {
  ahora: Date;
  inicio: Date | null;
  horasTotales: number;
  avisoMin: number;
  cortesiaMin: number;
}): EstadoReloj {
  const total = p.horasTotales * 3600;
  if (!p.inicio)
    return {
      inicio: null,
      fin: null,
      restanteS: total,
      pasadoS: 0,
      porTerminar: false,
      enCortesia: false,
      cobrandoExtra: false,
    };
  const fin = new Date(p.inicio.getTime() + total * 1000);
  const dif = Math.floor((fin.getTime() - p.ahora.getTime()) / 1000);
  const restanteS = Math.max(0, dif);
  const pasadoS = Math.max(0, -dif);
  return {
    inicio: p.inicio.toISOString(),
    fin: fin.toISOString(),
    restanteS,
    pasadoS,
    porTerminar: restanteS > 0 && restanteS <= p.avisoMin * 60,
    enCortesia: pasadoS > 0 && pasadoS <= p.cortesiaMin * 60,
    cobrandoExtra: pasadoS > p.cortesiaMin * 60,
  };
}

/**
 * El tiempo pasado del final sin agregar hora: la cortesía no se cobra; cada minuto después de ella
 * (empezado = entero) se cobra a la hora de la franja en que terminó el servicio, entre 60.
 */
export function cargoTiempoExtra(p: {
  pasadoS: number;
  cortesiaMin: number;
  precioHora: PrecioHora;
}): { minutos: number; conductor: number; cliente: number } {
  const minutos = Math.max(0, Math.ceil(p.pasadoS / 60) - p.cortesiaMin);
  if (minutos === 0) return { minutos: 0, conductor: 0, cliente: 0 };
  return {
    minutos,
    conductor: Math.round((minutos * p.precioHora.conductor) / 60),
    cliente: Math.round((minutos * p.precioHora.cliente) / 60),
  };
}

/** «1:24:36» (o «24:36» con menos de una hora). */
export function relojTexto(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const dos = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${dos(m)}:${dos(ss)}` : `${m}:${dos(ss)}`;
}

/**
 * Lo que el servidor manda a las apps del servicio por horas en curso (cliente y conductor ven el
 * mismo reloj).
 */
export type ServicioPorHorasVivo = {
  horas: number;
  horasAgregadas: number;
  horasTotales: number;
  horasMax: number;
  moneda: string;
  reloj: EstadoReloj;
  /** Lo que costaría agregar una hora más ahora (null si ya llegó al máximo). */
  agregarHora: (PrecioHora & { franja: FranjaPorHoras }) | null;
  /** El cobro por minuto que corre pasada la cortesía (precio de la hora entre 60). */
  extra: { minutos: number; conductor: number; cliente: number };
  cortesiaMin: number;
  avisoMin: number;
  /** El total que el conductor ya cobró en mano al subir (null: no se cobró en mano al subir). */
  cobradoAlSubir: number | null;
};

/**
 * Lo que falta cobrar en mano de un servicio por horas: lo de ahora menos lo que ya se cobró al subir
 * (con el mismo regalo y saldo descontados de los dos). Nunca negativo.
 */
export function faltaEnManoPorHoras(enManoAhora: number, enManoAlSubir: number | null): number {
  return enManoAlSubir == null ? enManoAhora : Math.max(0, enManoAhora - enManoAlSubir);
}

/** Lo que la cotización por horas guarda y muestra (va dentro del desglose de la cotización). */
export type CotizacionPorHoras = {
  horas: number;
  detalle: HoraCobrada[];
  precios: PreciosPorHoras;
  franjaAhora: FranjaPorHoras;
  conductor: number;
  cliente: number;
  nocheDesdeH: number;
  nocheHastaH: number;
  horasMax: number;
  cortesiaMin: number;
  avisoMin: number;
  esperaMin: number;
};

/** Lo que la app pide para mostrar la opción y sus precios antes de cotizar. */
export type OpcionesPorHoras = {
  disponible: boolean;
  servicio: ServicioPorHoras;
  moneda: string;
  precios: PreciosPorHoras;
  franjaAhora: FranjaPorHoras;
  nocheDesdeH: number;
  nocheHastaH: number;
  horasMax: number;
  cortesiaMin: number;
  avisoMin: number;
  zonaHoraria: string;
};

/**
 * C-ESPERA-PUNTOS (13 dic 2026, aprobado por Richard; candados de Gerencia) — los viajes de personas
 * (Moto, Carro y sus categorías) donde el viaje lleva la línea «Servicio Divoox» y va en dólares
 * (Venezuela hoy). Premia la espera para que el pasajero no cancele a los pocos segundos.
 *
 * Es una PROMOCIÓN configurable desde el superadmin por país y por ciudad (orden de Richard por
 * Gerencia, 13 dic 2026): encendida o apagada, los minutos sin puntos al inicio, los puntos por minuto,
 * cuántos puntos hacen falta y cuánto valen, y el tope por viaje. La regla de fábrica es la aprobada:
 *
 * - Los primeros 2 minutos buscando conductor no dan puntos. Desde ahí, 1 punto por cada minuto
 *   completo, hasta 10 por viaje. La espera va desde que pidió hasta que un conductor aceptó.
 * - Solo se acreditan si el viaje TERMINA. Si cancela o nadie llega, esa espera no cuenta.
 * - 10 puntos = 1 USD. Los puntos SOLO pagan el «Servicio Divoox» de un viaje siguiente: el descuento
 *   lo pone Divoox de su parte y el conductor cobra SIEMPRE su viaje completo. Lo que sobra se guarda.
 *
 * Cada viaje guarda la regla con que nació (un cambio vale solo para esperas nuevas) y cada punto ganado
 * guarda lo que valía (cambiar el valor no toca los puntos que ya tienen las personas).
 */

/** La regla de una promoción de espera (por país o por ciudad). */
export type ReglaEsperaPuntos = {
  /** Apagada: no se muestra la tarjeta verde ni se ganan puntos (los ganados se siguen usando). */
  activa: boolean;
  /** Minutos del inicio de la espera que no dan puntos. */
  minutosSinPuntos: number;
  /** Puntos por cada minuto completo después de esos minutos. */
  puntosPorMinuto: number;
  /** Cuántos puntos hacen falta… */
  puntosUnidad: number;
  /** …para valer estos centavos de dólar (10 puntos = 100 centavos = 1 USD). */
  centavosUnidad: number;
  /** Tope de puntos por viaje. */
  tope: number;
};

/** La regla aprobada por Richard el 13 dic 2026: la de fábrica cuando nadie la cambió. */
export const REGLA_ESPERA_PUNTOS: ReglaEsperaPuntos = {
  activa: true,
  minutosSinPuntos: 2,
  puntosPorMinuto: 1,
  puntosUnidad: 10,
  centavosUnidad: 100,
  tope: 10,
};

/** Los límites de lo que se puede poner en el panel (el servidor los exige). */
export const LIMITES_REGLA_ESPERA = {
  minutosSinPuntos: { min: 0, max: 30 },
  puntosPorMinuto: { min: 1, max: 10 },
  puntosUnidad: { min: 1, max: 1000 },
  centavosUnidad: { min: 1, max: 10_000 },
  tope: { min: 1, max: 100 },
} as const;

/** Los puntos se ganan y se usan en viajes en esta moneda. */
export const MONEDA_PUNTOS_ESPERA = 'USD';

const entero = (n: number) => Math.max(0, Math.floor(Number.isFinite(n) ? n : 0));

/** Los puntos que da una espera de `segundos` buscando conductor con esta regla. */
export function puntosPorEspera(
  segundos: number,
  r: ReglaEsperaPuntos = REGLA_ESPERA_PUNTOS,
): number {
  if (!r.activa) return 0;
  const s = entero(segundos);
  const sin = entero(r.minutosSinPuntos) * 60;
  if (s < sin) return 0;
  const n = Math.floor((s - sin) / 60) * Math.max(1, entero(r.puntosPorMinuto));
  return Math.max(0, Math.min(entero(r.tope), n));
}

/**
 * Cuántos segundos faltan para los próximos puntos (null si ya llegó al tope o está apagada). Antes de
 * los minutos sin puntos, lo que falta para los primeros.
 */
export function segundosParaProximoPunto(
  segundos: number,
  r: ReglaEsperaPuntos = REGLA_ESPERA_PUNTOS,
): number | null {
  if (!r.activa) return null;
  const s = entero(segundos);
  if (puntosPorEspera(s, r) >= entero(r.tope)) return null;
  const sin = entero(r.minutosSinPuntos) * 60;
  if (s < sin) return sin + 60 - s;
  return 60 - ((s - sin) % 60);
}

/** Avance (0 a 1) hacia los próximos puntos, para la barra del reloj. */
export function avanceHaciaProximoPunto(
  segundos: number,
  r: ReglaEsperaPuntos = REGLA_ESPERA_PUNTOS,
): number {
  if (!r.activa) return 0;
  const s = entero(segundos);
  if (puntosPorEspera(s, r) >= entero(r.tope)) return 1;
  const sin = entero(r.minutosSinPuntos) * 60;
  if (s < sin) return s / (sin + 60);
  return ((s - sin) % 60) / 60;
}

/** Centavos de dólar que valen `puntos` con esta regla (hacia abajo: nunca de más). */
export function valorPuntosEspera(
  puntos: number,
  r: Pick<ReglaEsperaPuntos, 'puntosUnidad' | 'centavosUnidad'> = REGLA_ESPERA_PUNTOS,
): number {
  const pu = Math.max(1, entero(r.puntosUnidad));
  return Math.floor((entero(puntos) * entero(r.centavosUnidad)) / pu);
}

/**
 * El ejemplo en vivo del panel: lo que gana quien espera `minutos` con esta regla.
 * «Con esto, un cliente que espera 7 minutos gana 5 puntos = 0,25 USD».
 */
export function ejemploEspera(
  minutos: number,
  r: ReglaEsperaPuntos,
): { puntos: number; centavos: number } {
  const puntos = puntosPorEspera(entero(minutos) * 60, r);
  return { puntos, centavos: valorPuntosEspera(puntos, r) };
}

/**
 * Cuánto del «Servicio Divoox» (`servicio`, centavos de dólar) pagan los puntos de la persona. El saldo
 * tiene puntos y un valor en dinero (cada punto ganado guarda lo que valía): se paga hasta el servicio
 * entero con ese valor, y se usan los puntos en proporción (hacia arriba, nunca más de los que tiene).
 * Si el valor alcanza justo, se usan todos. Sin servicio, sin puntos o sin valor, nada.
 */
export function puntosParaElServicio(
  saldoPuntos: number,
  saldoValor: number,
  servicio: number,
): { puntos: number; monto: number } {
  const tiene = entero(saldoPuntos);
  const valor = entero(saldoValor);
  const s = entero(servicio);
  if (tiene === 0 || valor === 0 || s === 0) return { puntos: 0, monto: 0 };
  const monto = Math.min(s, valor);
  const puntos =
    monto === valor ? tiene : Math.min(tiene, Math.max(1, Math.ceil((tiene * monto) / valor)));
  return { puntos, monto };
}

/**
 * Lo que la cotización guarda cuando los puntos pagan el servicio (dentro del desglose). La tarifa de
 * servicio que paga la persona ya viene rebajada (`tarifaServicio = servicio - monto`); el precio del
 * viaje del conductor no cambia.
 */
export type PuntosEsperaDelViaje = {
  /** Los puntos que se usan en este viaje. */
  puntos: number;
  /** Lo que pagan, en centavos de dólar (nunca más que el servicio). */
  monto: number;
  /** El «Servicio Divoox» entero de este viaje, antes de los puntos. */
  servicio: number;
};

/** Reloj «2:37» (minutos y segundos). */
export function relojEspera(segundos: number): string {
  const s = entero(segundos);
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

type TextosEsperaPuntos = {
  ganando: string;
  /** «+1 punto cada minuto · 10 puntos = $1 para tus próximos viajes» (`valor` ya con su moneda). */
  regla: (r: ReglaEsperaPuntos, valor: string) => string;
  /** Antes de los minutos sin puntos. */
  antesDe: (r: ReglaEsperaPuntos) => string;
  tope: (n: number) => string;
  puntos: (n: number) => string;
  proximoEn: (reloj: string, porMinuto: number) => string;
  primeroEn: (reloj: string, porMinuto: number) => string;
  cancelar: string;
  yaCasiTitulo: string;
  yaCasiAvisando: string;
  yaCasiLlevas: (n: number) => string;
  yaCasiAntes: (r: ReglaEsperaPuntos) => string;
  yaCasiPierdes: string;
  seguirEsperando: string;
  siCancelar: string;
  tienes: (n: number, m: string) => string;
  viajeConductor: string;
  servicio: string;
  puntosPagan: string;
  pagas: string;
  teQuedan: (n: number, m: string) => string;
  seUsanSolos: string;
  ganaste: (n: number) => string;
};

const puntoEs = (n: number) => (n === 1 ? 'punto' : 'puntos');
const puntoEn = (n: number) => (n === 1 ? 'point' : 'points');

/** Los textos de la espera con puntos (app del pasajero), en los dos idiomas. Ningún número fijo. */
export const TEXTOS_ESPERA_PUNTOS: Record<'es' | 'en', TextosEsperaPuntos> = {
  es: {
    ganando: '¡Estás ganando por esperar!',
    regla: (r, valor) =>
      `+${r.puntosPorMinuto} ${puntoEs(r.puntosPorMinuto)} cada minuto · ${r.puntosUnidad} ${puntoEs(r.puntosUnidad)} = ${valor} para tus próximos viajes`,
    antesDe: (r) =>
      r.minutosSinPuntos > 0
        ? `A partir del minuto ${r.minutosSinPuntos} empiezas a ganar puntos por esperar`
        : 'Desde el primer minuto empiezas a ganar puntos por esperar',
    tope: (n) => `Llegaste al máximo de ${n} ${puntoEs(n)} de este viaje`,
    puntos: (n) => (n === 1 ? 'PUNTO' : 'PUNTOS'),
    proximoEn: (reloj, k) => (k === 1 ? `Próximo punto en ${reloj}` : `+${k} puntos en ${reloj}`),
    primeroEn: (reloj, k) =>
      k === 1 ? `Primer punto en ${reloj}` : `Primeros ${k} puntos en ${reloj}`,
    cancelar: 'Cancelar',
    yaCasiTitulo: '¡Ya casi! No te vayas',
    yaCasiAvisando: 'Estamos avisándoles a los conductores más cerca de ti.',
    yaCasiLlevas: (n) => `Si esperas, ya llevas ${n} ${puntoEs(n)} y sigues sumando.`,
    yaCasiAntes: (r) =>
      r.minutosSinPuntos > 0
        ? `Si esperas un poco más, a partir del minuto ${r.minutosSinPuntos} empiezas a ganar puntos.`
        : 'Si esperas un poco más, ganas puntos por cada minuto.',
    yaCasiPierdes: 'Si cancelas ahora, pierdes los puntos de esta espera.',
    seguirEsperando: 'Seguir esperando',
    siCancelar: 'Sí, cancelar el viaje',
    tienes: (n, m) => `Tienes ${n} ${puntoEs(n)} = ${m}`,
    viajeConductor: 'Viaje (lo cobra el conductor)',
    servicio: 'Servicio Divoox',
    puntosPagan: 'Tus puntos pagan el servicio',
    pagas: 'Pagas',
    teQuedan: (n, m) => `Te quedan ${n} ${puntoEs(n)} (${m})`,
    seUsanSolos: 'Se usan solos en tu próximo viaje.',
    ganaste: (n) =>
      `Ganaste ${n} ${puntoEs(n)} por esperar. Pagan el servicio de tu próximo viaje.`,
  },
  en: {
    ganando: "You're earning for waiting!",
    regla: (r, valor) =>
      `+${r.puntosPorMinuto} ${puntoEn(r.puntosPorMinuto)} every minute · ${r.puntosUnidad} ${puntoEn(r.puntosUnidad)} = ${valor} for your next rides`,
    antesDe: (r) =>
      r.minutosSinPuntos > 0
        ? `Starting at minute ${r.minutosSinPuntos} you begin earning points for waiting`
        : 'From the first minute you earn points for waiting',
    tope: (n) => `You reached the ${n}-point maximum for this ride`,
    puntos: (n) => (n === 1 ? 'POINT' : 'POINTS'),
    proximoEn: (reloj, k) => (k === 1 ? `Next point in ${reloj}` : `+${k} points in ${reloj}`),
    primeroEn: (reloj, k) =>
      k === 1 ? `First point in ${reloj}` : `First ${k} points in ${reloj}`,
    cancelar: 'Cancel',
    yaCasiTitulo: "Almost there! Don't go",
    yaCasiAvisando: "We're letting the drivers closest to you know.",
    yaCasiLlevas: (n) => `If you wait, you already have ${n} ${puntoEn(n)} and you keep adding.`,
    yaCasiAntes: (r) =>
      r.minutosSinPuntos > 0
        ? `If you wait a little longer, you start earning points at minute ${r.minutosSinPuntos}.`
        : 'If you wait a little longer, you earn points every minute.',
    yaCasiPierdes: 'If you cancel now, you lose the points from this wait.',
    seguirEsperando: 'Keep waiting',
    siCancelar: 'Yes, cancel the ride',
    tienes: (n, m) => `You have ${n} ${puntoEn(n)} = ${m}`,
    viajeConductor: 'Ride (paid to the driver)',
    servicio: 'Divoox service fee',
    puntosPagan: 'Your points pay the service fee',
    pagas: 'You pay',
    teQuedan: (n, m) => `You have ${n} ${puntoEn(n)} left (${m})`,
    seUsanSolos: 'They apply automatically on your next ride.',
    ganaste: (n) =>
      `You earned ${n} ${puntoEn(n)} for waiting. They pay the service fee on your next ride.`,
  },
};

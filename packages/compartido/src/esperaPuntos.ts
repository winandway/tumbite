/**
 * C-ESPERA-PUNTOS (13 dic 2026, aprobado por Richard; candados de Gerencia) — los viajes de personas
 * (Moto, Carro y sus categorías) donde el viaje lleva la línea «Servicio Divoox» y va en dólares
 * (Venezuela hoy). Premia la espera para que el pasajero no cancele a los pocos segundos.
 *
 * Es una PROMOCIÓN configurable desde el superadmin por país y por ciudad (orden de Richard por
 * Gerencia, 13 dic 2026): encendida o apagada, los minutos sin puntos al inicio, los puntos por minuto,
 * cuántos puntos hacen falta y cuánto valen, y el tope por viaje. La regla de fábrica es la aprobada:
 *
 * - La espera va desde que el conductor acepta hasta que llega a la recogida (desde el 14 dic 2026;
 *   antes contaba la búsqueda), con el tope de `topeEsperaLlegada`. Los primeros 2 minutos no dan
 *   puntos. Desde ahí, 1 punto por cada minuto completo, hasta 10 por viaje.
 * - Solo se acreditan si el viaje TERMINA. Si cancela o nadie llega, esa espera no cuenta.
 * - 10 puntos = 1 USD. Los puntos SOLO pagan el «Servicio Divoox» de un viaje siguiente: el descuento
 *   lo pone Divoox de su parte y el conductor cobra SIEMPRE su viaje completo. Lo que sobra se guarda.
 *
 * Cada viaje guarda la regla con que nació (un cambio vale solo para esperas nuevas) y cada punto ganado
 * guarda lo que valía (cambiar el valor no toca los puntos que ya tienen las personas).
 */
import { formatearMonto } from './dinero';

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

/**
 * C-COBRA-POR-ESPERAR · la espera que paga (orden de Richard por Gerencia, 14 dic 2026): desde que el
 * conductor ACEPTA («asignado») hasta que LLEGA a la recogida («conductor_llego»). Mientras se busca
 * conductor no se cuenta nada. El fin: que el pasajero no le cancele al conductor que ya va en camino.
 *
 * Protección: si el conductor se detiene o se aleja, la espera que cuenta no pasa de la llegada
 * estimada al aceptar más un margen: la mitad de esa estimación y nunca menos de 3 minutos. Sin
 * estimación (no se supo a cuántos km estaba), se toma una de 10 minutos.
 */
export const MARGEN_ESPERA_LLEGADA = {
  /** 15 000 = la estimación × 1,5. */
  factorPb: 15_000,
  /** Lo menos que se suma a la estimación. */
  minimoS: 180,
  /** La estimación cuando no se sabe. */
  sinEstimacionS: 600,
} as const;

/** Lo más que cuenta la espera de un viaje cuya llegada se estimó en `etaS` segundos. */
export function topeEsperaLlegada(etaS: number | null | undefined): number {
  const eta =
    etaS != null && Number.isFinite(etaS) && etaS > 0
      ? Math.round(etaS)
      : MARGEN_ESPERA_LLEGADA.sinEstimacionS;
  return Math.max(
    Math.round((eta * MARGEN_ESPERA_LLEGADA.factorPb) / 10_000),
    eta + MARGEN_ESPERA_LLEGADA.minimoS,
  );
}

/** Los segundos que cuentan de una espera de `transcurridos` con la llegada estimada en `etaS`. */
export function segundosEsperaQueCuentan(
  transcurridos: number,
  etaS: number | null | undefined,
): number {
  return Math.min(entero(transcurridos), topeEsperaLlegada(etaS));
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
  /** El nombre comercial de la promoción (Richard, 14 dic 2026): «Cobra por esperar». */
  nombre: string;
  /** La línea bajo el nombre: «Desde el minuto tres, cada minuto suma. Diez minutos, un dólar». */
  lema: (r: ReglaEsperaPuntos) => string;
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
  /** «¡Ya casi!» con el conductor en camino (la espera que da puntos). */
  yaCasiEnCamino: string;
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

/**
 * C-COBRA-POR-ESPERAR (14 dic 2026, Richard por Gerencia) — todos los países donde está la promoción.
 * El nombre comercial de los puntos por esperar, en una sola pieza para la app, la web, Docs, los
 * términos, los avisos y Camila. Las reglas no cambian: son las de la promoción.
 */
export const NOMBRE_ESPERA_PUNTOS = { es: 'Cobra por esperar', en: 'Get paid to wait' } as const;

const NUMEROS_ES = [
  'cero',
  'uno',
  'dos',
  'tres',
  'cuatro',
  'cinco',
  'seis',
  'siete',
  'ocho',
  'nueve',
  'diez',
  'once',
  'doce',
  'trece',
  'catorce',
  'quince',
  'dieciséis',
  'diecisiete',
  'dieciocho',
  'diecinueve',
  'veinte',
];
const NUMEROS_EN = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
  'twenty',
];
const enPalabras = (lista: readonly string[], n: number) => lista.at(n) ?? String(n);
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/**
 * La línea bajo el nombre, sacada de la regla (con la de fábrica: «Desde el minuto tres, cada minuto
 * suma. Diez minutos, un dólar»). El primer punto llega al cumplir el minuto siguiente a los minutos
 * sin puntos; «diez minutos» son los que hacen falta para juntar lo que vale un dólar (o la unidad).
 */
export function lemaEsperaPuntos(r: ReglaEsperaPuntos, idioma: 'es' | 'en'): string {
  const desde = entero(r.minutosSinPuntos) + 1;
  const porMinuto = Math.max(1, entero(r.puntosPorMinuto));
  const minutos = Math.max(1, Math.ceil(Math.max(1, entero(r.puntosUnidad)) / porMinuto));
  const c = entero(r.centavosUnidad);
  const dolares = c % 100 === 0 ? c / 100 : null;
  if (idioma === 'en') {
    const valor =
      dolares === 1
        ? 'one dollar'
        : dolares !== null
          ? `${enPalabras(NUMEROS_EN, dolares)} dollars`
          : `${c} cents`;
    const cada =
      porMinuto === 1 ? 'every minute counts' : `every minute is worth ${porMinuto} points`;
    return `From minute ${enPalabras(NUMEROS_EN, desde)}, ${cada}. ${mayuscula(enPalabras(NUMEROS_EN, minutos))} ${minutos === 1 ? 'minute' : 'minutes'}, ${valor}`;
  }
  const valor =
    dolares === 1
      ? 'un dólar'
      : dolares !== null
        ? `${enPalabras(NUMEROS_ES, dolares)} dólares`
        : `${c} centavos`;
  const cada = porMinuto === 1 ? 'cada minuto suma' : `cada minuto suma ${porMinuto} puntos`;
  return `Desde el minuto ${enPalabras(NUMEROS_ES, desde)}, ${cada}. ${mayuscula(enPalabras(NUMEROS_ES, minutos))} ${minutos === 1 ? 'minuto' : 'minutos'}, ${valor}`;
}

const puntoEs = (n: number) => (n === 1 ? 'punto' : 'puntos');
const puntoEn = (n: number) => (n === 1 ? 'point' : 'points');

/** Los textos de la espera con puntos (app del pasajero), en los dos idiomas. Ningún número fijo. */
export const TEXTOS_ESPERA_PUNTOS: Record<'es' | 'en', TextosEsperaPuntos> = {
  es: {
    nombre: NOMBRE_ESPERA_PUNTOS.es,
    lema: (r) => lemaEsperaPuntos(r, 'es'),
    ganando: '¡Estás ganando por esperar!',
    regla: (r, valor) =>
      `+${r.puntosPorMinuto} ${puntoEs(r.puntosPorMinuto)} cada minuto · ${r.puntosUnidad} ${puntoEs(r.puntosUnidad)} = ${valor} para tus próximos viajes`,
    antesDe: (r) =>
      r.minutosSinPuntos > 0
        ? `Desde el minuto ${r.minutosSinPuntos + 1} empiezas a ganar puntos por esperar`
        : 'Desde el primer minuto empiezas a ganar puntos por esperar',
    tope: (n) => `Llegaste al máximo de ${n} ${puntoEs(n)} de este viaje`,
    puntos: (n) => (n === 1 ? 'PUNTO' : 'PUNTOS'),
    proximoEn: (reloj, k) => (k === 1 ? `Próximo punto en ${reloj}` : `+${k} puntos en ${reloj}`),
    primeroEn: (reloj, k) =>
      k === 1 ? `Primer punto en ${reloj}` : `Primeros ${k} puntos en ${reloj}`,
    cancelar: 'Cancelar',
    yaCasiTitulo: '¡Ya casi! No te vayas',
    yaCasiAvisando: 'Estamos avisándoles a los conductores más cerca de ti.',
    yaCasiEnCamino: 'Tu conductor ya va en camino hacia ti.',
    yaCasiLlevas: (n) => `Si esperas, ya llevas ${n} ${puntoEs(n)} y sigues sumando.`,
    yaCasiAntes: (r) =>
      r.minutosSinPuntos > 0
        ? `Si esperas un poco más, desde el minuto ${r.minutosSinPuntos + 1} empiezas a ganar puntos.`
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
      `Cobra por esperar: ganaste ${n} ${puntoEs(n)}. Pagan el servicio de tu próximo viaje.`,
  },
  en: {
    nombre: NOMBRE_ESPERA_PUNTOS.en,
    lema: (r) => lemaEsperaPuntos(r, 'en'),
    ganando: "You're earning for waiting!",
    regla: (r, valor) =>
      `+${r.puntosPorMinuto} ${puntoEn(r.puntosPorMinuto)} every minute · ${r.puntosUnidad} ${puntoEn(r.puntosUnidad)} = ${valor} for your next rides`,
    antesDe: (r) =>
      r.minutosSinPuntos > 0
        ? `From minute ${r.minutosSinPuntos + 1} you start earning points for waiting`
        : 'From the first minute you earn points for waiting',
    tope: (n) => `You reached the ${n}-point maximum for this ride`,
    puntos: (n) => (n === 1 ? 'POINT' : 'POINTS'),
    proximoEn: (reloj, k) => (k === 1 ? `Next point in ${reloj}` : `+${k} points in ${reloj}`),
    primeroEn: (reloj, k) =>
      k === 1 ? `First point in ${reloj}` : `First ${k} points in ${reloj}`,
    cancelar: 'Cancel',
    yaCasiTitulo: "Almost there! Don't go",
    yaCasiAvisando: "We're letting the drivers closest to you know.",
    yaCasiEnCamino: 'Your driver is already on the way to you.',
    yaCasiLlevas: (n) => `If you wait, you already have ${n} ${puntoEn(n)} and you keep adding.`,
    yaCasiAntes: (r) =>
      r.minutosSinPuntos > 0
        ? `If you wait a little longer, you start earning points at minute ${r.minutosSinPuntos + 1}.`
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
      `Get paid to wait: you earned ${n} ${puntoEn(n)}. They pay the service fee on your next ride.`,
  },
};

/**
 * C-COBRA-DOLAR (14 dic 2026, idea de Richard por Gerencia): la tarjeta que sale UNA vez cuando la
 * persona junta cada dólar entero en puntos de «Cobra por esperar» (por lo ganado en total, así usar
 * puntos no la vuelve a mostrar). `dolares` es cuántos dólares enteros lleva ganados; el saldo es lo
 * que le queda hoy.
 */
export function textosDolarPorEsperar(
  dolares: number,
  saldoPuntos: number,
  saldoCentavos: number,
  idioma: 'es' | 'en',
) {
  const monto = formatearMonto(saldoCentavos, 'USD', idioma);
  if (idioma === 'en')
    return {
      etiqueta: NOMBRE_ESPERA_PUNTOS.en,
      titulo:
        dolares === 1 ? 'You earned $1 for waiting!' : `You've earned $${dolares} for waiting!`,
      valor: `$${dolares}`,
      saldo: `Your balance: ${saldoPuntos} ${saldoPuntos === 1 ? 'point' : 'points'} (${monto}).`,
      uso: 'Your points pay the Divoox service fee on your next rides.',
      cerrar: 'Got it',
    };
  return {
    etiqueta: NOMBRE_ESPERA_PUNTOS.es,
    titulo:
      dolares === 1
        ? '¡Ganaste 1 dólar por esperar!'
        : `¡Ya ganaste ${dolares} dólares por esperar!`,
    // Igual que el saldo de abajo («$1.20»): los montos en dólares se escriben con «$».
    valor: `$${dolares}`,
    saldo: `Tu saldo: ${saldoPuntos} ${saldoPuntos === 1 ? 'punto' : 'puntos'} (${monto}).`,
    uso: 'Tus puntos pagan el Servicio Divoox de tus próximos viajes.',
    cerrar: 'Listo',
  };
}

/** Cuántos dólares enteros suma lo ganado (en centavos) con «Cobra por esperar». */
export const dolaresGanadosPorEsperar = (ganadosCentavos: number) =>
  Math.max(0, Math.floor(ganadosCentavos / 100));

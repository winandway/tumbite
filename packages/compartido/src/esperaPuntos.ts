/**
 * C-ESPERA-PUNTOS (13 dic 2026, aprobado por Richard; candados de Gerencia) — los viajes de personas
 * (Moto, Carro y sus categorías) donde el viaje lleva la línea «Servicio Divoox» y va en dólares
 * (Venezuela hoy). Premia la espera para que el pasajero no cancele a los pocos segundos.
 *
 * Es una PROMOCIÓN configurable desde el superadmin por país y por ciudad (orden de Richard por
 * Gerencia, 13 dic 2026): encendida o apagada, los minutos sin puntos al inicio, los puntos por minuto,
 * cuántos puntos hacen falta y cuánto valen, y el tope por viaje. La regla de fábrica es la aprobada:
 *
 * - DECISIÓN FINAL de Richard (14 dic 2026, «Cobra por esperar»): la espera va desde que el conductor
 *   acepta hasta que llega a la recogida (mientras se busca conductor no cuenta), con el tope de
 *   `topeEsperaLlegada`. Los primeros 10 minutos no pagan (es lo que prometemos); desde el minuto 11,
 *   cada minuto completo vale 2 centavos de dólar, hasta 10 minutos (20 centavos) por viaje.
 * - Un punto es UN MINUTO PAGADO (50 minutos = 1 USD); a la persona se le habla en minutos y dinero.
 *   Lo ganado se ACUMULA entre viajes (12 minutos de espera suman 2; 13 suman 3: van 5, 10 centavos).
 * - Solo se acreditan si el viaje TERMINA y el conductor marcó «Llegué» con el GPS en el punto de
 *   recogida. Si cancela o nadie llega, esa espera no cuenta. Tope por ciudad y mes: C-COBRA-PRESUPUESTO.
 * - SOLO pagan el «Servicio Divoox» de los viajes siguientes, nunca en efectivo: el descuento lo pone
 *   Divoox de su parte y el conductor cobra SIEMPRE su viaje completo. Lo que sobra se guarda.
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

/**
 * La regla de fábrica: DECISIÓN FINAL de Richard (14 dic 2026, por Gerencia). Los primeros 10 minutos
 * con el conductor en camino no pagan (es lo que prometemos); desde el minuto 11, cada minuto completo
 * vale 2 centavos de dólar (precio tope, no se sube), hasta 10 minutos extra (20 centavos) por viaje.
 * Un punto es UN MINUTO PAGADO: 50 minutos = 100 centavos. Lo ganado se acumula entre viajes.
 */
export const REGLA_ESPERA_PUNTOS: ReglaEsperaPuntos = {
  activa: true,
  minutosSinPuntos: 10,
  puntosPorMinuto: 1,
  puntosUnidad: 50,
  centavosUnidad: 100,
  tope: 10,
};

/**
 * C-COBRA-PRESUPUESTO (14 dic 2026, decisión final de Richard): lo que se paga en una ciudad en un mes
 * no pasa del 50 % del «Servicio Divoox» que esa ciudad dejó el mes anterior (el primer mes de la
 * promoción en la ciudad, los últimos 30 días). Cuando queda menos del 20 % la app avisa que queda
 * poco; cuando se acaba, que se agotó este mes.
 */
export const PRESUPUESTO_ESPERA = {
  porcentajePb: 5_000,
  avisoPocoPb: 2_000,
  diasPrimerMes: 30,
} as const;

/** Centavos de dólar que vale un minuto de espera pagado con esta regla (de fábrica: 2). */
export function centavosPorMinuto(r: ReglaEsperaPuntos = REGLA_ESPERA_PUNTOS): number {
  const n =
    (Math.max(1, entero(r.puntosPorMinuto)) * entero(r.centavosUnidad)) /
    Math.max(1, entero(r.puntosUnidad));
  return Math.round(n * 100) / 100;
}

/**
 * El contador de lo acumulado (C-COBRA-POR-ESPERAR, decisión final): «Llevas 37 minutos = $0.74. Te
 * faltan 13 minutos para tu primer dólar», con la barra hacia $1, $2 y $3 (y después de tres en tres).
 * `minutos` y `centavos` son lo GANADO en total (usar lo ganado no lo baja).
 */
export function contadorEspera(
  minutos: number,
  centavos: number,
  r: ReglaEsperaPuntos = REGLA_ESPERA_PUNTOS,
): {
  minutos: number;
  centavos: number;
  siguienteDolar: number;
  faltanMinutos: number;
  hitos: [number, number, number];
  avance: number;
} {
  const c = entero(centavos);
  const siguienteDolar = Math.floor(c / 100) + 1;
  const porMinuto = Math.max(0.01, centavosPorMinuto(r));
  const faltanMinutos = Math.max(1, Math.ceil((siguienteDolar * 100 - c) / porMinuto));
  const base = Math.floor((siguienteDolar - 1) / 3) * 3;
  return {
    minutos: entero(minutos),
    centavos: c,
    siguienteDolar,
    faltanMinutos,
    hitos: [base + 1, base + 2, base + 3],
    avance: Math.min(1, Math.max(0, (c - base * 100) / 300)),
  };
}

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
  /** El mensaje: «Si tu conductor tarda más de diez minutos, cobras por esperar». */
  lema: (r: ReglaEsperaPuntos) => string;
  /** «Tu conductor lleva 12 minutos.» */
  lleva: (minutos: number) => string;
  /** «Desde el minuto 11 cobras 2 centavos por minuto.» */
  cobrasDesde: (r: ReglaEsperaPuntos) => string;
  /** «¡Estás ganando por esperar! +2 minutos = 4 centavos» (`monto` ya escrito). */
  ganando: (minutos: number, monto: string) => string;
  /** Lo que gana este viaje, en la insignia redonda. */
  esteViaje: string;
  tope: (n: number) => string;
  proximoEn: (reloj: string) => string;
  primeroEn: (reloj: string) => string;
  /** El contador de lo acumulado: «Llevas 37 minutos = $0.74». */
  acumulado: (minutos: number, monto: string) => string;
  /** «Te faltan 13 minutos para tu primer dólar.» */
  faltanPara: (minutos: number, dolar: number) => string;
  /** El presupuesto del mes en la ciudad (C-COBRA-PRESUPUESTO). */
  poco: string;
  agotada: string;
  cancelar: string;
  yaCasiTitulo: string;
  yaCasiAvisando: string;
  /** «¡Ya casi!» con el conductor en camino (la espera que paga). */
  yaCasiEnCamino: string;
  yaCasiLlevas: (minutos: number, monto: string) => string;
  yaCasiAntes: (r: ReglaEsperaPuntos) => string;
  yaCasiPierdes: string;
  seguirEsperando: string;
  siCancelar: string;
  tienes: (minutos: number, monto: string) => string;
  viajeConductor: string;
  servicio: string;
  puntosPagan: string;
  pagas: string;
  teQuedan: (minutos: number, monto: string) => string;
  seUsanSolos: string;
  ganaste: (minutos: number, monto: string) => string;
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

/**
 * El mensaje bajo el nombre, sacado de la regla (con la de fábrica: «Si tu conductor tarda más de diez
 * minutos, cobras por esperar»). Decisión final de Richard, 14 dic 2026.
 */
export function lemaEsperaPuntos(r: ReglaEsperaPuntos, idioma: 'es' | 'en'): string {
  const sin = entero(r.minutosSinPuntos);
  if (idioma === 'en')
    return sin > 0
      ? `If your driver takes more than ${enPalabras(NUMEROS_EN, sin)} ${sin === 1 ? 'minute' : 'minutes'}, you get paid to wait`
      : 'Every minute your driver takes, you get paid to wait';
  return sin > 0
    ? `Si tu conductor tarda más de ${enPalabras(NUMEROS_ES, sin)} ${sin === 1 ? 'minuto' : 'minutos'}, cobras por esperar`
    : 'Cada minuto que tarde tu conductor, cobras por esperar';
}

/** «2 centavos» / «2 cents» (o «1,5 centavos» si la regla lo da). */
const centavosEs = (c: number) =>
  `${String(c).replace('.', ',')} ${c === 1 ? 'centavo' : 'centavos'}`;
const centavosEn = (c: number) => `${c} ${c === 1 ? 'cent' : 'cents'}`;
const ORDINALES_ES = [
  '',
  'primer',
  'segundo',
  'tercer',
  'cuarto',
  'quinto',
  'sexto',
  'séptimo',
  'octavo',
  'noveno',
  'décimo',
];
const ORDINALES_EN = [
  '',
  'first',
  'second',
  'third',
  'fourth',
  'fifth',
  'sixth',
  'seventh',
  'eighth',
  'ninth',
  'tenth',
];

const minutoEs = (n: number) => (n === 1 ? 'minuto' : 'minutos');
const minutoEn = (n: number) => (n === 1 ? 'minute' : 'minutes');

/**
 * Los textos de «Cobra por esperar» (app del pasajero), en los dos idiomas, sacados de la regla.
 * A la persona se le habla en MINUTOS y en dinero (un punto es un minuto pagado), nunca en «puntos».
 */
export const TEXTOS_ESPERA_PUNTOS: Record<'es' | 'en', TextosEsperaPuntos> = {
  es: {
    nombre: NOMBRE_ESPERA_PUNTOS.es,
    lema: (r) => lemaEsperaPuntos(r, 'es'),
    lleva: (m) => `Tu conductor lleva ${m} ${minutoEs(m)}.`,
    cobrasDesde: (r) =>
      `Desde el minuto ${entero(r.minutosSinPuntos) + 1} cobras ${centavosEs(centavosPorMinuto(r))} por minuto.`,
    ganando: (m, monto) => `¡Estás ganando por esperar! +${m} ${minutoEs(m)} = ${monto}`,
    esteViaje: 'ESTE VIAJE',
    tope: (n) => `Llegaste al máximo de ${n} ${minutoEs(n)} pagados de este viaje`,
    proximoEn: (reloj) => `Próximo minuto pagado en ${reloj}`,
    primeroEn: (reloj) => `Empiezas a cobrar en ${reloj}`,
    acumulado: (m, monto) => `Llevas ${m} ${minutoEs(m)} = ${monto}`,
    faltanPara: (m, d) =>
      `Te faltan ${m} ${minutoEs(m)} para tu ${ORDINALES_ES.at(d) || `dólar número ${d}`}${d <= 10 ? ' dólar' : ''}.`,
    poco: 'Queda poco de Cobra por esperar este mes en tu ciudad.',
    agotada: 'Cobra por esperar ya se agotó este mes en tu ciudad. Vuelve el mes que viene.',
    cancelar: 'Cancelar',
    yaCasiTitulo: '¡Ya casi! No te vayas',
    yaCasiAvisando: 'Estamos avisándoles a los conductores más cerca de ti.',
    yaCasiEnCamino: 'Tu conductor ya va en camino hacia ti.',
    yaCasiLlevas: (m, monto) =>
      `Si esperas, ya llevas ${m} ${minutoEs(m)} pagados (${monto}) y sigues sumando.`,
    yaCasiAntes: (r) =>
      `Si esperas un poco más, desde el minuto ${entero(r.minutosSinPuntos) + 1} cobras ${centavosEs(centavosPorMinuto(r))} por minuto.`,
    yaCasiPierdes: 'Si cancelas ahora, pierdes lo que llevas de esta espera.',
    seguirEsperando: 'Seguir esperando',
    siCancelar: 'Sí, cancelar el viaje',
    tienes: (m, monto) => `Tienes ${m} ${minutoEs(m)} de espera = ${monto}`,
    viajeConductor: 'Viaje (lo cobra el conductor)',
    servicio: 'Servicio Divoox',
    puntosPagan: 'Tu espera paga el servicio',
    pagas: 'Pagas',
    teQuedan: (m, monto) => `Te quedan ${m} ${minutoEs(m)} (${monto})`,
    seUsanSolos: 'Se usan solos en tu próximo viaje.',
    ganaste: (m, monto) =>
      `Cobra por esperar: ganaste ${m} ${minutoEs(m)} = ${monto}. Pagan el servicio de tu próximo viaje.`,
  },
  en: {
    nombre: NOMBRE_ESPERA_PUNTOS.en,
    lema: (r) => lemaEsperaPuntos(r, 'en'),
    lleva: (m) => `Your driver has taken ${m} ${minutoEn(m)}.`,
    cobrasDesde: (r) =>
      `From minute ${entero(r.minutosSinPuntos) + 1} you earn ${centavosEn(centavosPorMinuto(r))} per minute.`,
    ganando: (m, monto) => `You're earning for waiting! +${m} ${minutoEn(m)} = ${monto}`,
    esteViaje: 'THIS RIDE',
    tope: (n) => `You reached the ${n}-minute maximum for this ride`,
    proximoEn: (reloj) => `Next paid minute in ${reloj}`,
    primeroEn: (reloj) => `You start earning in ${reloj}`,
    acumulado: (m, monto) => `You have ${m} ${minutoEn(m)} = ${monto}`,
    faltanPara: (m, d) =>
      `${m} more ${minutoEn(m)} to your ${ORDINALES_EN.at(d) || `dollar number ${d}`}${d <= 10 ? ' dollar' : ''}.`,
    poco: 'Get paid to wait is almost used up this month in your city.',
    agotada: 'Get paid to wait is used up this month in your city. It comes back next month.',
    cancelar: 'Cancel',
    yaCasiTitulo: "Almost there! Don't go",
    yaCasiAvisando: "We're letting the drivers closest to you know.",
    yaCasiEnCamino: 'Your driver is already on the way to you.',
    yaCasiLlevas: (m, monto) =>
      `If you wait, you already have ${m} paid ${minutoEn(m)} (${monto}) and you keep adding.`,
    yaCasiAntes: (r) =>
      `If you wait a little longer, from minute ${entero(r.minutosSinPuntos) + 1} you earn ${centavosEn(centavosPorMinuto(r))} per minute.`,
    yaCasiPierdes: 'If you cancel now, you lose what you have from this wait.',
    seguirEsperando: 'Keep waiting',
    siCancelar: 'Yes, cancel the ride',
    tienes: (m, monto) => `You have ${m} ${minutoEn(m)} of waiting = ${monto}`,
    viajeConductor: 'Ride (paid to the driver)',
    servicio: 'Divoox service fee',
    puntosPagan: 'Your wait pays the service fee',
    pagas: 'You pay',
    teQuedan: (m, monto) => `You have ${m} ${minutoEn(m)} left (${monto})`,
    seUsanSolos: 'They apply automatically on your next ride.',
    ganaste: (m, monto) =>
      `Get paid to wait: you earned ${m} ${minutoEn(m)} = ${monto}. They pay the service fee on your next ride.`,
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
      saldo: `Your balance: ${saldoPuntos} ${minutoEn(saldoPuntos)} of waiting (${monto}).`,
      uso: 'Your wait pays the Divoox service fee on your next rides.',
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
    saldo: `Tu saldo: ${saldoPuntos} ${minutoEs(saldoPuntos)} de espera (${monto}).`,
    uso: 'Tu espera paga el Servicio Divoox de tus próximos viajes.',
    cerrar: 'Listo',
  };
}

/** Cuántos dólares enteros suma lo ganado (en centavos) con «Cobra por esperar». */
export const dolaresGanadosPorEsperar = (ganadosCentavos: number) =>
  Math.max(0, Math.floor(ganadosCentavos / 100));

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, orden de Richard por Gerencia) — Venezuela, visible desde
 * cualquier país. Camiones como avisos clasificados: los camiones registrados de una ciudad se ven
 * siempre (conectados o no); el cliente publica su carga UNA vez y le contestan con su precio los que
 * quieran; hablan por el chat de la app, sin datos de contacto antes del acuerdo; el conductor llena la
 * tarjeta de acuerdo y, cuando el cliente la acepta, queda contratado y corre la franja de cinco pasos.
 * El pago es entre ellos (pago móvil) y Divoox cobra su comisión del saldo prepago del conductor.
 *
 * Plano: docs/PLANO-CAMIONES-CLASIFICADOS.md. Ficha: docs/investigaciones-rea/2026-12-26-camiones-clasificados.md.
 * Sin React ni red: lo leen el servidor, el panel, la app del cliente y Driver.
 */
import { formatearFechaHora } from './formatoHora';
import {
  RANGO_CARGA,
  type VehiculoCarga,
  rangoCargaDeCarroceria,
  textoVehiculoCarga,
} from './carga';
import { CARROCERIAS } from './carrocerias';
import { formatearMonto } from './dinero';
import type { Idioma } from './idiomas';

export const SERVICIO_CAMIONES = 'camiones';

/** Los países donde el servicio puede abrirse. Cada país es su sistema: hoy, solo Venezuela. */
export const PAISES_CAMIONES: readonly string[] = ['VE'];

/** Los cinco pasos de la franja, en orden. El número de paso es la posición más uno. */
export const PASOS_CAMION = ['contratado', 'recogida', 'en_viaje', 'entregado', 'pagado'] as const;
export type PasoCamion = (typeof PASOS_CAMION)[number];

export const TEXTO_PASO_CAMION: Record<PasoCamion, { es: string; en: string }> = {
  contratado: { es: 'Contratado', en: 'Booked' },
  recogida: { es: 'Carga recogida', en: 'Picked up' },
  en_viaje: { es: 'En viaje', en: 'On the way' },
  entregado: { es: 'Entregado', en: 'Delivered' },
  pagado: { es: 'Pagado', en: 'Paid' },
};

export const numeroDePaso = (paso: PasoCamion): number => PASOS_CAMION.indexOf(paso) + 1;

/** El paso que sigue a `paso`, o null si ya es el último. */
export function pasoSiguienteDeCamion(paso: PasoCamion): PasoCamion | null {
  return PASOS_CAMION[PASOS_CAMION.indexOf(paso) + 1] ?? null;
}

export type EstadoCarga = 'abierta' | 'contratada' | 'cerrada' | 'vencida';
export type EstadoAcuerdo = 'propuesto' | 'cambio_pedido' | 'aceptado' | 'cancelado' | 'retirado';

/** Lo que el equipo puede cambiar sin publicar (Países y servicios → Camiones). */
export interface ConfigCamiones {
  /** Días que una carga sigue abierta como mucho (se cierra antes si llega el día del viaje). */
  diasAbierta: number;
  /** Mensajes de texto que puede recibir un camión en un día porque un cliente le avisó a él. */
  smsPorCamionDia: number;
  /** Mensajes de texto que puede disparar un cliente en un día. */
  smsPorClienteDia: number;
  /** Mensajes de texto de Camiones que salen en una ciudad en un día. */
  smsPorCiudadDia: number;
  /** ¿Sale el mensaje de texto de «Avisarle que lo necesito» a un camión desconectado? Publicar nunca manda. */
  smsActivo: boolean;
  /** Hora local desde la que no sale ningún mensaje de texto, y hasta cuál. */
  silencioDesde: number;
  silencioHasta: number;
  /** Cargas que un cliente puede publicar en un día. */
  cargasPorClienteDia: number;
  /** Cargas abiertas a la vez que puede tener un cliente. */
  cargasAbiertasPorCliente: number;
  /** Veces que un conductor puede cambiar su precio en una misma carga. */
  cambiosDePrecio: number;
  /**
   * Kilómetros en línea recta alrededor de la recogida para avisar a camiones de otra ciudad. Es de
   * Venezuela, el único país del servicio. Los 100 de arranque son un punto de partida SIN FUENTE: no
   * sale de un estudio; se ajusta con los fletes reales.
   */
  radioCercaKm: number;
  /** Interruptor: avisar también a los camiones con base en la ciudad de destino (les sirve de regreso). */
  avisarDestino: boolean;
  /** Interruptor de Richard: tapar el celular escrito antes del acuerdo (apagado = solo se avisa). */
  taparCelular: boolean;
  /** Días tras los que una calificación se publica aunque el otro no haya calificado. */
  calificacionDiasCiega: number;
  /** Interruptor: el banner «Contrata camiones» del carrusel del inicio (sale solo donde hay Camiones). */
  bannerInicio: boolean;
  /** Interruptor: el rango de precio de referencia por la ruta (C-CAMIONES-REFERENCIA). Nace apagado. */
  precioReferencia: boolean;
  /**
   * De cuánto a cuánto RECIBE el conductor por kilómetro, en centavos de dólar, sin la comisión de
   * Divoox. De 2 a 3 dólares lo dijo Richard; es un solo rango para 350, cava, refrigerado y mudanza,
   * porque no hay dato para repartirlo. De la pickup y la van no hay dato: no llevan rango.
   */
  refDesde: number;
  refHasta: number;
}

export const CONFIG_CAMIONES_FABRICA: ConfigCamiones = {
  diasAbierta: 7,
  smsPorCamionDia: 3,
  smsPorClienteDia: 10,
  smsPorCiudadDia: 60,
  smsActivo: false,
  silencioDesde: 21,
  silencioHasta: 7,
  cargasPorClienteDia: 5,
  cargasAbiertasPorCliente: 5,
  cambiosDePrecio: 3,
  radioCercaKm: 100,
  avisarDestino: true,
  taparCelular: false,
  calificacionDiasCiega: 14,
  bannerInicio: true,
  precioReferencia: false,
  refDesde: 200,
  refHasta: 300,
};

const ENTEROS: ReadonlyArray<[keyof ConfigCamiones, number, number]> = [
  ['diasAbierta', 1, 30],
  ['smsPorCamionDia', 0, 20],
  ['smsPorClienteDia', 0, 100],
  ['smsPorCiudadDia', 0, 2000],
  ['silencioDesde', 0, 23],
  ['silencioHasta', 0, 23],
  ['cargasPorClienteDia', 1, 50],
  ['cargasAbiertasPorCliente', 1, 50],
  ['cambiosDePrecio', 0, 20],
  ['radioCercaKm', 0, 500],
  ['calificacionDiasCiega', 1, 60],
  ['refDesde', 1, 2000],
  ['refHasta', 1, 2000],
];
const INTERRUPTORES: ReadonlyArray<keyof ConfigCamiones> = [
  'smsActivo',
  'avisarDestino',
  'taparCelular',
  'bannerInicio',
  'precioReferencia',
];

/** La configuración guardada, con la de fábrica en lo que falte y cada número dentro de su rango. */
export function configCamiones(guardada: unknown): ConfigCamiones {
  const g = new Map(
    Object.entries(guardada && typeof guardada === 'object' ? guardada : {}) as [string, unknown][],
  );
  const salida = new Map<string, number | boolean>(Object.entries(CONFIG_CAMIONES_FABRICA));
  for (const [clave, min, max] of ENTEROS) {
    const v = Number(g.get(clave));
    if (Number.isFinite(v)) salida.set(clave, Math.min(max, Math.max(min, Math.round(v))));
  }
  for (const clave of INTERRUPTORES) {
    const v = g.get(clave);
    if (typeof v === 'boolean') salida.set(clave, v);
  }
  return Object.fromEntries(salida) as unknown as ConfigCamiones;
}

/** ¿A esa hora local (0 a 23) no sale ningún mensaje de texto? */
export function enSilencio(hora: number, cfg: ConfigCamiones): boolean {
  const { silencioDesde: d, silencioHasta: h } = cfg;
  if (d === h) return false;
  return d < h ? hora >= d && hora < h : hora >= d || hora < h;
}

/** ¿Esa carrocería entra al directorio de Camiones? (Las de Carga: pick-up, van, 350, cava, frío, mudanza.) */
export function carroceriaEsCamion(carroceria: string | null | undefined): boolean {
  return rangoCargaDeCarroceria(carroceria) > 0 || carroceria === 'van';
}

/** Las carrocerías registradas que entran al directorio (para las consultas del servidor). */
export const CARROCERIAS_CAMION: readonly string[] = CARROCERIAS.filter((c) =>
  carroceriaEsCamion(c),
);

/** C-CAMIONES-ASISTENTE: el camión que pide el cliente, en cuatro palabras. Sin elegir, cualquiera. */
export const TIPOS_DE_CAMION = ['camioneta', 'mediano', 'grande', 'cava'] as const;
export type TipoDeCamion = (typeof TIPOS_DE_CAMION)[number];
const TIPO_DE_CAMION: Record<TipoDeCamion, { es: string; en: string; son: readonly string[] }> = {
  camioneta: { es: 'Camioneta', en: 'Pickup or van', son: ['pickup', 'pickup_doble', 'van'] },
  mediano: { es: 'Camión mediano', en: 'Medium truck', son: ['camion_350', 'camion_cerrado'] },
  grande: { es: 'Camión grande', en: 'Large truck', son: ['camion_mudanza'] },
  cava: { es: 'Cava', en: 'Box truck', son: ['camion_cerrado', 'camion_refrigerado'] },
};
export const nombreDeTipoDeCamion = (tipo: TipoDeCamion, idioma: 'es' | 'en'): string =>
  // eslint-disable-next-line security/detect-object-injection -- `tipo` es una de cuatro palabras fijas
  TIPO_DE_CAMION[tipo][idioma === 'en' ? 'en' : 'es'];
/** Las carrocerías registradas que valen como ese tipo; `null` = cualquiera. */
export const carroceriasDeTipo = (
  tipo: TipoDeCamion | null | undefined,
): readonly string[] | null =>
  // eslint-disable-next-line security/detect-object-injection -- `tipo` es una de cuatro palabras fijas
  tipo ? TIPO_DE_CAMION[tipo].son : null;

/** El vehículo de Carga que corresponde a una carrocería registrada. */
export function vehiculoDeCarroceria(carroceria: string | null | undefined): VehiculoCarga | null {
  if (carroceria === 'pickup_doble') return 'pickup';
  return carroceria && carroceria in RANGO_CARGA ? (carroceria as VehiculoCarga) : null;
}

/** Los kilos de cada tipo de vehículo cuando el conductor no declaró los suyos (los que muestra Carga). */
const CAPACIDAD_KG: Record<VehiculoCarga, number> = {
  pickup: 800,
  van: 1_000,
  camion_350: 3_000,
  camion_cerrado: 3_000,
  camion_refrigerado: 3_000,
  camion_mudanza: 7_000,
};

/** Los kilos que lleva un camión: los que declaró el conductor o, si no, los de su tipo (0 = no es camión). */
export function capacidadKgDeCamion(
  carroceria: string | null | undefined,
  declarada: number | null | undefined,
): number {
  const kg = Math.round(Number(declarada ?? 0));
  if (kg > 0) return kg;
  const v = vehiculoDeCarroceria(carroceria);
  // eslint-disable-next-line security/detect-object-injection -- `v` es de tipo cerrado
  return v ? CAPACIDAD_KG[v] : 0;
}

/** El precio de referencia de una ruta, en centavos: es lo que paga el cliente. Es una guía, no un tope. */
export interface PrecioReferencia {
  km: number;
  desde: number;
  hasta: number;
  moneda: string;
  /** Solo para el conductor: lo que recibe él de cada punta, ya sin la comisión. */
  recibes?: { desde: number; hasta: number };
}

/** Los camiones con dato: de la pickup y la van no se dice nada. */
const CON_REFERENCIA: readonly VehiculoCarga[] = [
  'camion_350',
  'camion_cerrado',
  'camion_refrigerado',
  'camion_mudanza',
];
export const camionConReferencia = (carroceria: string | null | undefined): boolean => {
  const v = vehiculoDeCarroceria(carroceria);
  return v !== null && CON_REFERENCIA.includes(v);
};

/**
 * C-CAMIONES-REFERENCIA — Venezuela. Un solo rango por kilómetro para los camiones. Los montos son lo que
 * recibe el conductor; aquí sale lo que paga el cliente, con la comisión adentro: 200 que recibe él, con
 * el 15 %, son 235 (y no 230, porque la comisión se cobra sobre el precio completo). `null` = no se dice nada.
 */
export function precioDeReferencia(
  a: {
    metros: number | null | undefined;
    pesoKg?: number | null;
    /** La carrocería, si la carga es para un solo camión. */
    carroceria?: string | null;
    /** La comisión de la ciudad, en centésimas de punto (1500 = 15 %). */
    comisionPb: number;
    moneda: string;
  },
  cfg: ConfigCamiones,
): PrecioReferencia | null {
  if (!a.metros || a.metros < 1_000 || a.comisionPb < 0 || a.comisionPb >= 10_000) return null;
  const alguno = a.carroceria
    ? camionConReferencia(a.carroceria)
    : CON_REFERENCIA.some((tipo) => capacidadKgDeCamion(tipo, null) >= (a.pesoKg ?? 0));
  if (!alguno) return null;
  const km = Math.round(a.metros / 1000);
  // En dólares enteros: los centavos dirían una precisión que no tiene.
  const paga = (porKm: number) => Math.round((km * porKm * 100) / (10_000 - a.comisionPb)) * 100;
  return {
    km,
    desde: paga(Math.min(cfg.refDesde, cfg.refHasta)),
    hasta: paga(Math.max(cfg.refDesde, cfg.refHasta)),
    moneda: a.moneda,
  };
}

/** El mismo rango para el conductor, con lo que le queda a él según SU comisión. */
export const referenciaDelConductor = (
  r: PrecioReferencia,
  comisionPb: number,
): PrecioReferencia => {
  const queda = (m: number) => Math.round((m * (10_000 - comisionPb)) / 1_000_000) * 100;
  return { ...r, recibes: { desde: queda(r.desde), hasta: queda(r.hasta) } };
};

const entreMontos = (x: { desde: number; hasta: number }, moneda: string, idioma: 'es' | 'en') => {
  const [desde, hasta] = [x.desde, x.hasta].map((m) => formatearMonto(m, moneda, idioma));
  if (x.desde === x.hasta) return idioma === 'en' ? `around ${desde}` : `cerca de ${desde}`;
  return idioma === 'en' ? `between ${desde} and ${hasta}` : `entre ${desde} y ${hasta}`;
};

/** Lo que le queda al conductor con esa guía. Es una ganancia: la app la pinta en verde, aparte. */
export function textoTeQuedaReferencia(r: PrecioReferencia, idioma: 'es' | 'en'): string | null {
  if (!r.recibes) return null;
  const entre = entreMontos(r.recibes, r.moneda, idioma);
  return idioma === 'en' ? `You keep ${entre}` : `Te quedan ${entre}`;
}

/** Esa guía en palabras. Al cliente no se le habla de comisión. */
export function textoPrecioReferencia(
  r: PrecioReferencia,
  quienMira: 'cliente' | 'conductor',
  idioma: 'es' | 'en',
): string {
  const entre = entreMontos(r, r.moneda, idioma);
  if (idioma === 'en') {
    const base = `Reference price by truck for ${Math.round(r.km * 0.621371)} mi: ${entre}`;
    if (quienMira === 'cliente') return `${base} in total. You two agree on the final price.`;
    return `${base}, paid by the customer. You set your own price.`;
  }
  const base = `Precio de referencia en camión para ${r.km} km: ${entre}`;
  if (quienMira === 'cliente') return `${base} en total. El precio final lo acuerdan ustedes.`;
  return `${base}, que paga el cliente. El precio lo pones tú.`;
}

/** Quien usa la app en inglés lee y escribe libras; el servidor guarda siempre kilos enteros. */
const LIBRAS_POR_KILO = 2.20462;
export type UnidadDePeso = 'kg' | 'lb';
export const unidadDePeso = (idioma: 'es' | 'en'): UnidadDePeso => (idioma === 'en' ? 'lb' : 'kg');

/**
 * Esos kilos en la unidad de quien mira. Un kilo entero son varias libras posibles: sale la más redonda,
 * para que quien escribió 6,000 lb lea 6,000 y no 6,001; volver a guardarla da los mismos kilos.
 */
export function pesoEnUnidad(kg: number, unidad: UnidadDePeso): number {
  const kilos = Math.round(kg);
  if (unidad === 'kg') return kilos;
  const libras = kilos * LIBRAS_POR_KILO;
  for (const paso of [1000, 500, 100, 50, 10, 5]) {
    const n = Math.round(libras / paso) * paso;
    if (n > 0 && Math.round(n / LIBRAS_POR_KILO) === kilos) return n;
  }
  return Math.round(libras);
}

/** Lo que alguien escribió en su unidad, en kilos enteros. Cero si no escribió nada. */
export function kilosDe(escrito: number, unidad: UnidadDePeso): number {
  if (!(escrito > 0)) return 0;
  return unidad === 'kg' ? Math.round(escrito) : Math.max(1, Math.round(escrito / LIBRAS_POR_KILO));
}

/** «5.000 kg» / «11,023 lb», con los miles separados igual en cualquier teléfono. */
export function pesoConUnidad(kg: number, idioma: 'es' | 'en'): string {
  const unidad = unidadDePeso(idioma);
  const n = pesoEnUnidad(kg, unidad);
  const miles = Math.floor(n / 1000);
  const resto = String(n % 1000);
  const separador = idioma === 'en' ? ',' : '.';
  return `${miles ? `${miles}${separador}${resto.padStart(3, '0')}` : resto} ${unidad}`;
}

/**
 * La capacidad que se le muestra al cliente: los kilos que puso el conductor en su aviso; si no puso,
 * la de su tipo de vehículo (la misma que ya muestra Carga).
 */
export function capacidadDeCamion(
  carroceria: string | null | undefined,
  capacidadKg: number | null | undefined,
  idioma: 'es' | 'en',
): string {
  const kg = Math.round(Number(capacidadKg ?? 0));
  if (kg > 0) {
    return `${idioma === 'en' ? 'Up to' : 'Hasta'} ${pesoConUnidad(kg, idioma)}`;
  }
  const v = vehiculoDeCarroceria(carroceria);
  return (v && textoVehiculoCarga(v, idioma)?.capacidad) || '';
}

/** El nombre del tipo de camión para el cliente. */
export function nombreDeCamion(carroceria: string | null | undefined, idioma: 'es' | 'en'): string {
  const v = vehiculoDeCarroceria(carroceria);
  return (v && textoVehiculoCarga(v, idioma)?.nombre) || (idioma === 'en' ? 'Truck' : 'Camión');
}

/** Solo el primer nombre: lo único de la persona que ve la otra parte antes del acuerdo. */
export function primerNombre(nombre: string | null | undefined): string {
  return (
    String(nombre ?? '')
      .trim()
      .split(/\s+/)[0] ?? ''
  );
}

const DIA_MS = 86_400_000;

/** Hasta cuántos días adelante se pone un flete: la comisión queda apartada todo ese tiempo. */
export const DIAS_MAX_FLETE = 90;

/** `AAAA-MM-DD` válido. */
export function esDia(texto: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const t = Date.parse(`${texto}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === texto;
}

/** El día para leerlo una persona: «lunes 28 de diciembre» · «Monday, December 28». */
export function diaLegible(dia: string, idioma: 'es' | 'en'): string {
  if (!esDia(dia)) return dia;
  return new Intl.DateTimeFormat(idioma === 'en' ? 'en-US' : 'es', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
    .format(new Date(`${dia}T12:00:00Z`))
    .replace(/, (?=\d)/, ' ');
}

/** «8:00 a. m.» · «8:00 AM», de una hora «HH:MM»; vacío si no lo es. */
export function horaLegible(hora: string | null | undefined, idioma: 'es' | 'en'): string {
  const [, h = '', m = ''] = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hora ?? '') ?? [];
  if (!h) return '';
  const tarde = Number(h) >= 12;
  const mitad = idioma === 'en' ? (tarde ? 'PM' : 'AM') : tarde ? 'p. m.' : 'a. m.';
  return `${Number(h) % 12 || 12}:${m} ${mitad}`;
}

/**
 * «8», «830», «8:30» o «1430» → «08:00», «08:30», «08:30», «14:30»; vacío si no es una hora. Sin tocar
 * a. m. o p. m. se entiende la hora de trabajo: de 6 a 11 es la mañana; las 12 y de 1 a 5, la tarde.
 */
export function leerHora(texto: string, mitad: '' | 'am' | 'pm' = ''): string {
  const t = texto.trim();
  // Sin dos puntos, las dos últimas cifras de tres o cuatro son los minutos.
  const conPuntos = /^\d{3,4}$/.test(t) ? `${t.slice(0, -2)}:${t.slice(-2)}` : t;
  const [, a = '', b = ''] =
    /^(\d{1,2}):(\d{2})$/.exec(conPuntos) ?? /^(\d{1,2})$/.exec(conPuntos) ?? [];
  if (!a) return '';
  const h = Number(a);
  const m = Number(b || 0);
  if (h > 23 || m > 59) return '';
  const tarde = mitad ? mitad === 'pm' : h === 12 || (h >= 1 && h <= 5);
  const hora = h === 0 || h > 12 ? h : (h % 12) + (tarde ? 12 : 0);
  return `${String(hora).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** «14:30» → «2:30», para la casilla que lleva a. m. y p. m. al lado. */
export const horaEscrita = (hora: string): string => horaLegible(hora, 'en').split(' ')[0] ?? '';

/** El día ya escrito con su hora al lado, si la hay: «lunes 28 de diciembre, 8:00 a. m.». */
export const conHora = (dia: string, hora: string | null | undefined, idioma: 'es' | 'en') =>
  [dia, horaLegible(hora, idioma)].filter(Boolean).join(', ');

/** Días completos que faltan desde `hoy` (AAAA-MM-DD) hasta `dia`. Negativo si ya pasó. */
export function diasParaElViaje(dia: string, hoy: string): number {
  return Math.round((Date.parse(`${dia}T00:00:00Z`) - Date.parse(`${hoy}T00:00:00Z`)) / DIA_MS);
}

/**
 * ¿Sigue abierta la carga? Se cierra sola al pasar el día del viaje o los días de vigencia desde que
 * se publicó, lo que llegue primero. Se calcula al leer: no hay tarea del reloj.
 */
export function cargaVigente(
  c: { dia: string; creadaMs: number },
  ahoraMs: number,
  hoy: string,
  cfg: ConfigCamiones,
): boolean {
  if (diasParaElViaje(c.dia, hoy) < 0) return false;
  return ahoraMs - c.creadaMs <= cfg.diasAbierta * DIA_MS;
}

/** Lo que gana el conductor de un precio acordado, con la comisión de Divoox aparte. */
export function repartoDeAcuerdo(precio: number, comision: number) {
  const c = Math.max(0, Math.min(precio, Math.round(comision)));
  return { precio, comision: c, ganancia: precio - c };
}

/** ¿Ya se ve la calificación? A ciegas: cuando calificaron los dos, o pasados los días de espera. */
export function calificacionPublicada(
  c: { calificaronLosDos: boolean; creadaMs: number },
  ahoraMs: number,
  cfg: ConfigCamiones,
): boolean {
  return c.calificaronLosDos || ahoraMs - c.creadaMs >= cfg.calificacionDiasCiega * DIA_MS;
}

// ---------------------------------------------------------------- lo que viaja a las apps

export interface CamionPublico {
  id: string;
  /** Tipo de camión, ya en el idioma de quien pregunta. */
  nombre: string;
  carroceria: string;
  capacidad: string;
  ciudad: string;
  zonaId: string;
  conectado: boolean;
  /** Metros cúbicos, si el conductor los dijo («27 m³»). */
  volumen?: string;
  /** Dirección de la portada (la primera de `fotos`); vacío = se pinta el dibujo de su tipo. */
  foto: string;
  /** Todas las fotos de su aviso, en orden. */
  fotos?: string[];
  conductor: string;
  nota: string;
  /** Conductor, documentos y vehículo aprobados por Divoox. */
  verificado: boolean;
  /** ROTC aprobado por el equipo y sin vencer. Sin él no se dice nada. */
  rotc?: boolean;
  estrellas: number | null;
  /** De cuántas calificaciones ya publicadas sale ese promedio. */
  calificaciones?: number;
  viajes: number;
}

/** Una ciudad con camiones, para ofrecerla cuando a la carga no le contesta ninguno. */
export interface CiudadConCamiones {
  zonaId: string;
  nombre: string;
  estado: string;
  camiones: number;
}

/** Una carga que se le avisó a un camión y que ya no está abierta. */
export interface CargaPerdida {
  id: string;
  recoger: string;
  entregar: string;
  motivo: 'tomada' | 'vencida';
  cuando: string;
  /** Nombres de las ciudades; vacío = no se sabe a qué ciudad va. */
  ciudadRecoger?: string;
  ciudadEntregar?: string;
  /** Si estaba conectado cuando le llegó el aviso; `null` = no se anotó, no se afirma nada. */
  estabaConectado?: boolean | null;
  /** Lo que él había pedido, si contestó con su precio: ese precio ya venció. */
  miPrecio?: number | null;
  moneda?: string;
}

/** Hasta cuándo vale un precio: el momento en que vence su carga, en la hora de su ciudad. */
export const textoValeHasta = (venceEn: string, zonaHoraria: string, idioma: 'es' | 'en'): string =>
  // Un minuto antes: la que vence a las doce de la noche dice las 11:59 de ese día.
  formatearFechaHora(Date.parse(venceEn) - 60_000, { idioma, formato: '12', zona: zonaHoraria });

/**
 * C-CAMIONES-PERMISOS (26 dic 2026, orden de Richard por Gerencia) — Venezuela. Qué tipo de carga es, de un
 * toque y opcional, con una línea neutra que orienta. Divoox no dice a quién obliga la ley: la fuente y lo
 * que no se pudo confirmar están en `docs/investigaciones-rea/2026-12-26-papeles-mudanza-venezuela.md`.
 */
export const TIPOS_DE_CARGA = [
  'mudanza',
  'mercancia',
  'plantas',
  'animales',
  'alimentos',
  'otra',
] as const;
export type TipoDeCarga = (typeof TIPOS_DE_CARGA)[number];
export const ESTADOS_GUIA = ['tengo', 'sacando', 'no_se'] as const;
export type EstadoGuia = (typeof ESTADOS_GUIA)[number];
export interface PermisosDeCarga {
  tipoCarga?: TipoDeCarga | null;
  guia?: EstadoGuia | null;
}
/** Lo que pide la oficina para dar una guía. La cédula no va: se la da el conductor si quiere. */
export interface DatosParaLaGuia {
  conductor: string;
  modelo: string;
  placa: string;
}

const INSAI = [
  'Suele hacer falta una guía del INSAI. Pregunta en su oficina más cercana a donde sale la carga, antes de escoger el día',
  'An INSAI permit is usually needed. Ask at the office closest to the pickup before choosing the day',
] as const;
/** Nombre y línea de cada tipo: [nombre es, nombre en, línea es, línea en]. */
const TIPO: Record<TipoDeCarga, readonly [string, string, string, string]> = {
  mudanza: [
    'Mudanza del hogar',
    'Home move',
    'Tu alcaldía puede pedirte un permiso de mudanza',
    'Your city hall may ask for a moving permit',
  ],
  mercancia: [
    'Mercancía',
    'Merchandise',
    'Lleva la factura o la guía de despacho',
    'Bring the invoice or the dispatch note',
  ],
  plantas: ['Plantas, frutas o verduras', 'Plants, fruit or vegetables', ...INSAI],
  animales: ['Animales', 'Animals', ...INSAI],
  alimentos: [
    'Alimentos para vender',
    'Food for sale',
    'Pregunta por la guía de movilización de SUNAGRO',
    'Ask about the SUNAGRO transport permit',
  ],
  otra: ['Otra cosa', 'Something else', '', ''],
};
const deTipo = (tipo: TipoDeCarga | null | undefined, cual: 0 | 2, idioma: 'es' | 'en') =>
  // eslint-disable-next-line security/detect-object-injection -- `tipo` es una de seis palabras fijas.
  tipo ? TIPO[tipo][(cual + (idioma === 'en' ? 1 : 0)) as 0 | 1 | 2 | 3] : '';
export const nombreDeTipoDeCarga = (tipo: TipoDeCarga | null | undefined, idioma: 'es' | 'en') =>
  deTipo(tipo, 0, idioma);
/** La orientación de ese tipo de carga; vacía si no hay nada que decir. */
export const lineaDeGuia = (tipo: TipoDeCarga | null | undefined, idioma: 'es' | 'en') =>
  deTipo(tipo, 2, idioma);

/** Cómo va la guía, dicho al conductor antes de poner su precio. Vacío si el cliente no contestó. */
export function textoGuia(c: PermisosDeCarga, idioma: 'es' | 'en'): string {
  if (!c.guia || !lineaDeGuia(c.tipoCarga, idioma)) return '';
  const en = idioma === 'en';
  // El de mudanza es «el permiso»; los demás, «la guía».
  const lo = c.tipoCarga === 'mudanza' ? 'lo' : 'la';
  if (c.guia === 'tengo') return en ? 'They have it' : `Ya ${lo} tiene`;
  if (c.guia === 'sacando')
    return en ? 'They’re getting it' : `${lo === 'lo' ? 'Lo' : 'La'} está sacando`;
  return en ? 'They don’t know' : 'No sabe';
}

/**
 * Con el flete contratado: si el cliente ya adjuntó algo o si todavía falta. `null` si a esa carga no le
 * hace falta nada o ya se entregó. Es un aviso: no frena ningún paso.
 */
export function estadoDeLaGuia(
  a: PermisosDeCarga & { paso?: PasoCamion | null; documentos?: readonly unknown[] },
): 'adjunta' | 'falta' | null {
  if (a.paso !== 'contratado' && a.paso !== 'recogida' && a.paso !== 'en_viaje') return null;
  if (a.documentos?.length) return 'adjunta';
  return lineaDeGuia(a.tipoCarga, 'es') ? 'falta' : null;
}

/**
 * C-CAMIONES-MUDANZA (26 dic 2026, orden de Richard por Gerencia) — Venezuela. Dos preguntas opcionales
 * de un toque: quién carga y descarga, y en qué piso. `null` = el cliente no contestó.
 */
export type QuienCarga = 'cliente' | 'conductor';
export interface Mudanza extends PermisosDeCarga {
  quienCarga?: QuienCarga | null;
  /** 0 = planta baja; 4 = cuatro o más. */
  pisoRecoger?: number | null;
  pisoEntregar?: number | null;
  /** C-CAMIONES-HORA: a qué hora se recoge, «HH:MM» en la hora de la ciudad de recogida. */
  hora?: string | null;
  /** C-CAMIONES-ASISTENTE: cuántos lleva el conductor (0 = ninguno). Manda sobre `quienCarga`. */
  ayudantes?: number | null;
  /** Solo cuenta de un piso para arriba. */
  ascensorRecoger?: boolean | null;
  ascensorEntregar?: boolean | null;
  /** Sin elegir, cualquier camión. */
  tipoCamion?: TipoDeCamion | null;
  /** Los nombres de sus fotos: se piden con la sesión en `/datos/camiones/fotos-de-carga/:id`. */
  fotos?: string[];
}
export const PISO_MAXIMO = 4;
export const AYUDANTES_DE_CARGA = 3;
/** Fotos de lo que lleva: hasta cinco por carga. */
export const FOTOS_POR_CARGA = 5;

/** «Planta baja», «1», «2», «3» y «4 o más»: los botones de cada pregunta de piso. */
export const nombreDePiso = (piso: number, idioma: 'es' | 'en'): string =>
  piso <= 0
    ? idioma === 'en'
      ? 'Ground floor'
      : 'Planta baja'
    : piso >= PISO_MAXIMO
      ? `${PISO_MAXIMO} ${idioma === 'en' ? 'or higher' : 'o más'}`
      : String(piso);

/**
 * Lo que contestó el cliente, en una línea: «Que lleves ayudantes · de planta baja al 2». Vacío si no
 * contestó nada.
 */
export function textoMudanza(
  m: Mudanza,
  quienMira: 'cliente' | 'conductor',
  idioma: 'es' | 'en',
): string {
  const en = idioma === 'en';
  const n = m.ayudantes;
  const ayudantes = en ? `${n} helper${n === 1 ? '' : 's'}` : `${n} ayudante${n === 1 ? '' : 's'}`;
  const quien =
    n === 0
      ? en
        ? 'No helpers'
        : 'Sin ayudantes'
      : n
        ? quienMira === 'cliente'
          ? en
            ? `The driver brings ${ayudantes}`
            : `El conductor lleva ${ayudantes}`
          : en
            ? `Bring ${ayudantes}`
            : `Que lleves ${ayudantes}`
        : !m.quienCarga
          ? ''
          : m.quienCarga === 'cliente'
            ? quienMira === 'cliente'
              ? en
                ? 'You load and unload'
                : 'Tú cargas y descargas'
              : en
                ? 'The customer loads and unloads'
                : 'El cliente carga y descarga'
            : quienMira === 'cliente'
              ? en
                ? 'The driver brings helpers'
                : 'El conductor lleva ayudantes'
              : en
                ? 'Bring helpers'
                : 'Que lleves ayudantes';
  const piso = (n: number) =>
    n <= 0
      ? nombreDePiso(0, idioma).toLowerCase()
      : `${en ? 'floor' : 'piso'} ${nombreDePiso(n, idioma)}`;
  const { pisoRecoger: r, pisoEntregar: e } = m;
  const pisos =
    r != null && e != null
      ? en
        ? `from ${piso(r)} to ${piso(e)}`
        : `${r <= 0 ? 'de planta baja' : `del ${nombreDePiso(r, 'es')}`} ${e <= 0 ? 'a planta baja' : `al ${nombreDePiso(e, 'es')}`}`
      : r != null
        ? `${en ? 'pickup:' : 'se recoge en'} ${piso(r)}`
        : e != null
          ? `${en ? 'delivery:' : 'se entrega en'} ${piso(e)}`
          : '';
  const conAscensor = (si: boolean) =>
    en ? (si ? 'elevator' : 'no elevator') : `${si ? 'con' : 'sin'} ascensor`;
  const { ascensorRecoger: ar, ascensorEntregar: ae } = m;
  const ascensor =
    ar != null && ar === ae
      ? `${conAscensor(ar)} ${en ? 'at both ends' : 'en los dos lados'}`
      : [
          ar == null ? '' : `${conAscensor(ar)} ${en ? 'at pickup' : 'donde se recoge'}`,
          ae == null ? '' : `${conAscensor(ae)} ${en ? 'at delivery' : 'donde se entrega'}`,
        ]
          .filter(Boolean)
          .join(' · ');
  const camion = m.tipoCamion
    ? `${en ? 'asks for:' : 'pide:'} ${nombreDeTipoDeCamion(m.tipoCamion, idioma).toLowerCase()}`
    : '';
  const linea = [quien, pisos, ascensor, camion].filter(Boolean).join(' · ');
  return linea.charAt(0).toUpperCase() + linea.slice(1);
}

export const VOLUMEN_MAXIMO_M3 = 200;
/** «27 m³», o en pies cúbicos en inglés. Vacío si el conductor no lo dijo. */
export function volumenDeCamion(m3: number | null | undefined, idioma: 'es' | 'en'): string {
  const v = Math.round(Number(m3 ?? 0));
  if (v <= 0) return '';
  return idioma === 'en' ? `${Math.round(v * 35.3147).toLocaleString('en-US')} cu ft` : `${v} m³`;
}

/** C-CAMIONES-ENCARGADO: quien recibe al camión si no es el cliente. Todo es opcional. */
export interface Encargado {
  nombre: string;
  /** En E.164, o vacío. */
  telefono: string;
}
export interface Encargados {
  recoger: Encargado | null;
  entregar: Encargado | null;
}
export const LARGO_ENCARGADO = 60;

export interface CargaPublicada extends Mudanza {
  id: string;
  queLleva: string;
  recoger: string;
  entregar: string;
  dia: string;
  estado: EstadoCarga;
  ciudad: string;
  zonaId: string;
  /** Si fue un aviso a un solo camión. */
  camionId: string | null;
  avisados: number;
  /** De esos, cuántos NO son de la ciudad de recogida (cercanos o del destino). */
  avisadosFuera?: number;
  /** Cuándo vence, y con ella los precios que le contestaron. */
  venceEn?: string;
  /** Peso aproximado en kilos (null = el cliente no lo dijo). */
  pesoKg?: number | null;
  creadaEn: string;
  /** El `dia` se cuenta en la hora de la ciudad de recogida (p. ej. «America/Caracas»). */
  zonaHoraria?: string;
}

/** Una fila de «Mis cargas». Los cuatro datos del trato van en `null` si no hay un camión contratado. */
export interface CargaMia extends CargaPublicada {
  respuestas: number;
  sinLeer: number;
  precio: number | null;
  moneda: string | null;
  /** Nombre de pila del conductor contratado y el tipo de su camión. */
  conductor: string | null;
  camion: string | null;
}

/** El acuerdo que un conductor mandó y espera al cliente. `conductorId` es el de su hilo de chat. */
export interface AcuerdoPorAceptar {
  conductorId: string;
  conductor: string;
  camion: string;
  precio: number;
}

export interface RespuestaDeCamion {
  conductorId: string;
  conductor: string;
  camion: CamionPublico;
  /** Promedio del conductor (null = sin calificaciones publicadas) y de cuántas sale. */
  estrellas?: number | null;
  calificaciones?: number;
  precio: number;
  moneda: string;
  enviadaEn: string;
  sinLeer: number;
}

export interface MensajeDeCamion {
  id: string;
  de: 'cliente' | 'conductor';
  texto: string;
  /** El aviso amarillo va debajo de este mensaje. */
  avisoCelular: boolean;
  creadoEn: string;
}

export interface AcuerdoDeCamion extends Mudanza {
  id: string;
  cargaId: string;
  estado: EstadoAcuerdo;
  queLleva: string;
  recoger: string;
  entregar: string;
  dia: string;
  /** El `dia` se cuenta en la hora de la ciudad de recogida (p. ej. «America/Caracas»). */
  zonaHoraria?: string;
  precio: number;
  moneda: string;
  /** C-CAMIONES-CUANDO-PAGA: lo escoge el conductor en el acuerdo. Divoox no cobra ni guarda ese dinero. */
  cuandoPaga: MomentoPago;
  /** El pago al cargar: `avisado` = el cliente dijo que pagó; `confirmado` = el conductor lo recibió. */
  pagoCarga: { avisado: boolean; confirmado: boolean };
  /** Otro día propuesto con el flete contratado, hasta que el otro conteste (C-CAMIONES-PERMISOS). */
  diaPropuesto?: { dia: string; por: 'cliente' | 'conductor' } | null;
  paso: PasoCamion | null;
  /** La hora de cada paso ya cumplido. */
  pasos: Partial<Record<PasoCamion, string>>;
  /** El cliente tocó «Ya pagué» y falta que el conductor confirme. */
  pagoAvisado: boolean;
  /** El cliente ya dijo que pagó (sigue en verdadero cuando el conductor lo confirma). */
  clienteDicePagado?: boolean;
  fotoRecogida: string;
  conductor: string;
  cliente: string;
  camion: string;
  /** La foto del aviso del camión contratado; vacío = se pinta el dibujo de su tipo. */
  fotoCamion?: string;
  pesoKg?: number | null;
  /** Lo que calificó quien mira, y lo que le pusieron (null mientras no se publica: es a ciegas). */
  miCalificacion?: number | null;
  calificacionRecibida?: number | null;
  /** El problema abierto que contó uno de los dos. No cambia el paso del flete. */
  problema?: ProblemaDeFlete | null;
  /** Los papeles que subió el cliente (C-CAMIONES-DOCUMENTOS). */
  documentos?: DocumentoDeFlete[];
  /** Quién recibe al camión. Al conductor, solo con el acuerdo aceptado y hasta que cobra. */
  encargados?: Encargados | null;
  /** El equipo de Divoox lo está revisando: nadie más lo cancela mientras tanto. */
  enDisputa?: boolean;
}

/** Un papel del flete que subió el cliente: lo ven solo él y el conductor contratado. */
export interface DocumentoDeFlete {
  id: string;
  nombre: string;
  /** El tipo real del archivo: «application/pdf» o una foto. */
  tipo: string;
}

export interface ProblemaDeFlete {
  texto: string;
  de: 'cliente' | 'conductor';
  creadoEn: string;
}

/** Cómo se paga un flete (orden de Gerencia, 26 dic 2026): no promete otra vía ni que Divoox cobra. */
export const FRASE_PAGO = {
  es: 'El pago se hace en Venezuela, por pago móvil, directo al conductor.',
  en: 'Payment is made in Venezuela, by pago móvil, directly to the driver.',
} as const;
/** La misma, para quien pide desde fuera de Venezuela (Richard, 26 dic 2026: «Paga un familiar»). */
export const FRASE_PAGO_DESDE_FUERA = {
  es: `${FRASE_PAGO.es} Puede hacerlo un familiar allá.`,
  en: `${FRASE_PAGO.en} A relative there can make it.`,
} as const;

/** Cuándo se le paga al conductor (Richard, 26 dic 2026: «Sí, que lo diga»). */
export const MOMENTOS_PAGO = ['al_cargar', 'mitad', 'al_entregar'] as const;
export type MomentoPago = (typeof MOMENTOS_PAGO)[number];

/** Lo que se paga en cada momento, en centavos enteros. Las dos partes suman siempre el precio exacto. */
export function partesDePago(cuando: MomentoPago, precio: number) {
  const carga = cuando === 'al_cargar' ? precio : cuando === 'mitad' ? Math.floor(precio / 2) : 0;
  return { carga, entrega: precio - carga };
}

/** «$90.00 al cargar y $90.00 al entregar». */
export function textoCuandoPaga(
  a: { cuandoPaga: MomentoPago; precio: number; moneda: string },
  idioma: Idioma,
): string {
  const { carga, entrega } = partesDePago(a.cuandoPaga, a.precio);
  const en = idioma === 'en';
  return [
    carga ? `${formatearMonto(carga, a.moneda, idioma)} ${en ? 'at pickup' : 'al cargar'}` : '',
    entrega
      ? `${formatearMonto(entrega, a.moneda, idioma)} ${en ? 'on delivery' : 'al entregar'}`
      : '',
  ]
    .filter(Boolean)
    .join(en ? ' and ' : ' y ');
}

/**
 * El pago que toca ahora, o `null`. El de la carga nace cuando el conductor marca que la recogió, nunca al
 * contratar; el de la entrega, con la carga entregada. Al cliente le sale el siguiente apenas avisa que hizo
 * uno; al conductor, hasta que confirma que lo recibió.
 */
export function pagoQueToca(
  a: Pick<
    AcuerdoDeCamion,
    'estado' | 'paso' | 'precio' | 'cuandoPaga' | 'pagoCarga' | 'pagoAvisado'
  >,
  quien: 'cliente' | 'conductor',
): { parte: 'carga' | 'entrega'; monto: number } | null {
  if (a.estado !== 'aceptado' || !a.paso || a.paso === 'contratado' || a.paso === 'pagado')
    return null;
  const { carga, entrega } = partesDePago(a.cuandoPaga, a.precio);
  if (carga && !a.pagoCarga.confirmado && !(quien === 'cliente' && a.pagoCarga.avisado))
    return { parte: 'carga', monto: carga };
  if (a.paso === 'entregado' && entrega && !(quien === 'cliente' && a.pagoAvisado))
    return { parte: 'entrega', monto: entrega };
  return null;
}

/** El aviso amarillo, igual para los dos. Sin botón ni casilla: no bloquea. */
export const AVISO_CELULAR = {
  es: {
    titulo: 'Parece un número de teléfono.',
    cuerpo:
      'Aquí esta persona está verificada por Divoox y tu trato tiene nuestro respaldo. Lo que acuerden por fuera queda por cuenta de ustedes.',
  },
  en: {
    titulo: 'That looks like a phone number.',
    cuerpo:
      'Here this person is verified by Divoox and your deal has our backing. Anything you agree outside the app is between you.',
  },
} as const;

/** La línea fija y discreta arriba del chat. */
export const LINEA_RESPALDO = {
  es: 'Cierra tu trato aquí, en el chat de Divoox: así cuentas con nuestro respaldo.',
  en: 'Close your deal here, in the Divoox chat: that way you have our backing.',
} as const;

export const MARCA_VERIFICADO = {
  es: {
    titulo: 'Perfil verificado por Divoox',
    cuerpo: 'Conductor, documentos y vehículo verificados.',
    corto: 'Verificado por Divoox',
  },
  en: {
    titulo: 'Profile verified by Divoox',
    cuerpo: 'Driver, documents and vehicle verified.',
    corto: 'Verified by Divoox',
  },
} as const;

/** «15 de marzo de 2027», para un vencimiento («AAAA-MM-DD»). */
export function fechaConAnio(dia: string, idioma: 'es' | 'en'): string {
  return new Intl.DateTimeFormat(idioma === 'en' ? 'en-US' : 'es-VE', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${dia}T12:00:00Z`));
}

/** C-CAMIONES-ROTC: solo con el ROTC aprobado y vigente. */
export const MARCA_ROTC = { es: 'ROTC verificado', en: 'ROTC verified' } as const;

export type TipoPermisoCamion = 'rotc' | 'otro';
/** Un permiso opcional del camión, como lo ve su dueño. */
export type PermisoDeCamion = {
  id: string;
  tipo: TipoPermisoCamion;
  estado: 'pendiente' | 'aprobado' | 'rechazado';
  motivo: string;
  /** Hasta cuándo vale («AAAA-MM-DD»), si se sabe. */
  vence: string | null;
  vencido?: boolean;
  pdf?: boolean;
};
export const OTROS_PERMISOS_POR_CAMION = 5;

/**
 * C-CAMIONES-GALERIA (Gerencia, 26 dic 2026): por qué el equipo pide otra foto del aviso, ya escrito. Se
 * guarda en español y cada quien lo lee en su idioma.
 */
export const MOTIVOS_FOTO_CAMION = [
  { es: 'Se ve la placa.', en: 'The license plate is visible.' },
  { es: 'Se ve un teléfono.', en: 'A phone number is visible.' },
] as const;
export const motivoDeFoto = (motivo: string, idioma: 'es' | 'en'): string => {
  const m = MOTIVOS_FOTO_CAMION.find((x) => x.es === motivo || x.en === motivo);
  return m ? (idioma === 'en' ? m.en : m.es) : motivo;
};

/** C-CAMIONES-GALERIA (Richard, 26 dic 2026): «hasta 10 fotos» por camión. */
export const FOTOS_POR_CAMION = 10;
/** C-CAMIONES-DOCUMENTOS (Richard, 26 dic 2026): «que suba 5 documentos en PDF». */
export const DOCUMENTOS_POR_FLETE = 5;
export const MAX_DOCUMENTO_BYTES = 10 * 1024 * 1024;
export const LARGO_NOMBRE_DOCUMENTO = 60;
/** A los cuántos días se borran solos: tras entregar, tras cancelarse y, pase lo que pase, de subidos. */
export const DIAS_DOCUMENTOS = { entregado: 30, cancelado: 7, maximo: 90 } as const;
export const LARGO_QUE_LLEVA = 200;
export const LARGO_LUGAR = 160;
export const LARGO_MENSAJE = 300;
export const LARGO_PROBLEMA = 600;

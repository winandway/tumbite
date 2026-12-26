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
import {
  RANGO_CARGA,
  type VehiculoCarga,
  rangoCargaDeCarroceria,
  textoVehiculoCarga,
} from './carga';
import { CARROCERIAS } from './carrocerias';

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
  /** Mensajes de texto que puede recibir un camión en un día por cargas nuevas. */
  smsPorCamionDia: number;
  /** Mensajes de texto que puede disparar un cliente en un día. */
  smsPorClienteDia: number;
  /** Mensajes de texto de Camiones que salen en una ciudad en un día. */
  smsPorCiudadDia: number;
  /** ¿Salen mensajes de texto? Apagado: solo el aviso de Driver. */
  smsActivo: boolean;
  /** Hora local desde la que no sale ningún mensaje de texto, y hasta cuál. */
  silencioDesde: number;
  silencioHasta: number;
  /** Cargas que un cliente puede publicar en un día. */
  cargasPorClienteDia: number;
  /** Interruptor de Richard: tapar el celular escrito antes del acuerdo (apagado = solo se avisa). */
  taparCelular: boolean;
  /** Interruptor de Richard: mostrar el celular de cada uno al aceptar el acuerdo. */
  compartirCelularTrasAcuerdo: boolean;
  /** Interruptor: avisar también a los camiones de la ciudad de destino. */
  avisarCiudadDestino: boolean;
  /** Interruptor: mostrar la foto del registro del vehículo si el conductor no publicó la suya. */
  fotoRegistroPublica: boolean;
  /** El rango de precios de referencia. Nace apagado: se muestra solo con datos reales suficientes. */
  referenciaActiva: boolean;
  referenciaMinAcuerdos: number;
  referenciaMinConductores: number;
  referenciaDias: number;
  /** Días tras los que una calificación se publica aunque el otro no haya calificado. */
  calificacionDiasCiega: number;
  /** Interruptor: el banner «Contrata camiones» del carrusel del inicio (sale solo donde hay Camiones). */
  bannerInicio: boolean;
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
  taparCelular: false,
  compartirCelularTrasAcuerdo: false,
  avisarCiudadDestino: false,
  fotoRegistroPublica: false,
  referenciaActiva: false,
  referenciaMinAcuerdos: 10,
  referenciaMinConductores: 3,
  referenciaDias: 90,
  calificacionDiasCiega: 14,
  bannerInicio: true,
};

const ENTEROS: ReadonlyArray<[keyof ConfigCamiones, number, number]> = [
  ['diasAbierta', 1, 30],
  ['smsPorCamionDia', 0, 20],
  ['smsPorClienteDia', 0, 100],
  ['smsPorCiudadDia', 0, 2000],
  ['silencioDesde', 0, 23],
  ['silencioHasta', 0, 23],
  ['cargasPorClienteDia', 1, 50],
  ['referenciaMinAcuerdos', 3, 1000],
  ['referenciaMinConductores', 2, 100],
  ['referenciaDias', 7, 730],
  ['calificacionDiasCiega', 1, 60],
];
const INTERRUPTORES: ReadonlyArray<keyof ConfigCamiones> = [
  'smsActivo',
  'taparCelular',
  'compartirCelularTrasAcuerdo',
  'avisarCiudadDestino',
  'fotoRegistroPublica',
  'referenciaActiva',
  'bannerInicio',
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

/** El vehículo de Carga que corresponde a una carrocería registrada. */
export function vehiculoDeCarroceria(carroceria: string | null | undefined): VehiculoCarga | null {
  if (carroceria === 'pickup_doble') return 'pickup';
  return carroceria && carroceria in RANGO_CARGA ? (carroceria as VehiculoCarga) : null;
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
    return idioma === 'en'
      ? `Up to ${Math.round(kg * 2.2046).toLocaleString('en-US')} lb`
      : `Hasta ${kg.toLocaleString('es-VE').replace(/,/g, '.')} kg`;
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

/** `AAAA-MM-DD` válido. */
export function esDia(texto: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const t = Date.parse(`${texto}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === texto;
}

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

/**
 * El rango de referencia de una ruta, o null si todavía no hay datos reales suficientes. Nunca se
 * muestra con pocos acuerdos ni con pocos conductores: delataría el precio de alguien.
 */
export function rangoDeReferencia(
  acuerdos: ReadonlyArray<{ precio: number; conductorId: string }>,
  cfg: ConfigCamiones,
): { desde: number; hasta: number; acuerdos: number } | null {
  if (!cfg.referenciaActiva) return null;
  if (acuerdos.length < cfg.referenciaMinAcuerdos) return null;
  if (new Set(acuerdos.map((a) => a.conductorId)).size < cfg.referenciaMinConductores) return null;
  const precios = acuerdos.map((a) => a.precio).sort((a, b) => a - b);
  const en = (q: number) => precios[Math.min(precios.length - 1, Math.floor(q * precios.length))];
  const desde = en(0.2);
  const hasta = en(0.8);
  if (desde === undefined || hasta === undefined) return null;
  return { desde, hasta, acuerdos: acuerdos.length };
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
  /** Dirección de la foto del aviso; vacío = se pinta el dibujo de su tipo. */
  foto: string;
  conductor: string;
  nota: string;
  /** Conductor, documentos y vehículo aprobados por Divoox. */
  verificado: boolean;
  estrellas: number | null;
  viajes: number;
}

export interface CargaPublicada {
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
  creadaEn: string;
}

export interface RespuestaDeCamion {
  conductorId: string;
  conductor: string;
  camion: CamionPublico;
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

export interface AcuerdoDeCamion {
  id: string;
  cargaId: string;
  estado: EstadoAcuerdo;
  queLleva: string;
  recoger: string;
  entregar: string;
  dia: string;
  precio: number;
  moneda: string;
  /** Adelanto anotado entre ellos (Divoox no lo cobra ni lo guarda). */
  adelanto: number;
  paso: PasoCamion | null;
  /** La hora de cada paso ya cumplido. */
  pasos: Partial<Record<PasoCamion, string>>;
  /** El cliente tocó «Ya pagué» y falta que el conductor confirme. */
  pagoAvisado: boolean;
  fotoRecogida: string;
  conductor: string;
  cliente: string;
  camion: string;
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

export const LARGO_QUE_LLEVA = 200;
export const LARGO_LUGAR = 160;
export const LARGO_MENSAJE = 300;

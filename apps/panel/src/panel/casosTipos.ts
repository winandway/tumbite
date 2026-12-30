import type { Idioma } from '@tumbite/compartido';

/**
 * C-CASOS-SOPORTE (25 dic 2026, Richard) — todos los países. La forma de los casos de soporte tal como
 * los manda el servidor, y las palabras comunes al superadmin, al panel del Gerente y al Fleet Partner.
 * La nota interna solo existe en `NotaInterna`, que usa el superadmin; nada del panel del Gerente la
 * importa ni la espera.
 */
export type EstadoCaso = 'recibido' | 'en_proceso' | 'esperando_gerente' | 'resuelto';
export type TipoCaso = 'recarga' | 'retiro' | 'verificacion' | 'acceso' | 'viaje' | 'otro';
export type AfectadoCaso = 'conductor' | 'cliente' | 'comercio';
export type Caso = {
  id: string;
  numero: number;
  /** El código de quien lo pidió («VAL-2»), no el del caso. */
  codigo: string;
  persona_id: string;
  zona_id: string;
  ciudad: string;
  pais: string;
  afectado_tipo: '' | AfectadoCaso;
  afectado_id: string | null;
  afectado_nombre: string;
  tipo: TipoCaso;
  urgencia: 'normal' | 'alta';
  estado: EstadoCaso;
  resumen: string;
  creado_en: string;
  movido_en: string;
  cerrado_en: string | null;
};
/** C-CASOS-SOPORTE-GRUPOS: a quién le toca el caso ahora. */
export type GrupoCaso = 'sin_responder' | 'nuestro' | 'esperando' | 'cerrado';
export const GRUPOS: readonly GrupoCaso[] = ['sin_responder', 'nuestro', 'esperando', 'cerrado'];
/** C-CASOS-SOPORTE-BORRADOR: la respuesta que dejó preparada la IA. Nunca se envía sola. */
export type BorradorCaso = {
  id: string;
  entendimos: string;
  hicimos: string;
  falta: string;
  te_toca: string;
  analisis: string;
  avisos: string;
  creado_en: string;
};
export type MedidaIa = {
  encendida: boolean;
  /** Lo informativo sale solo (C-CASOS-SOPORTE-SOLO). */
  sola: boolean;
  solas: number;
  solasCorregidas: number;
  /** Las que esperan o esperaron al equipo porque no podían salir solas. */
  detenidas: number;
  gastoHoyCentavos: number;
  topeCentavos: number;
  usadas: number;
  corregidas: number;
  descartadas: number;
  fallos: number;
};
/** Lo que agrega la lista del equipo. El buscador devuelve el caso sin estos campos. */
export type CasoDeEquipo = Caso & {
  lleva?: string;
  horas_quieto?: number;
  alarma?: boolean;
  grupo?: GrupoCaso;
  problema?: string;
  causa?: string;
  solucion?: string;
  persona_nombre?: string;
  /** Escrito dentro de una app: 'sistema' lo vio entrar así, 'equipo' lo marcó una persona, '' no lo dice. */
  de_la_app?: '' | 'sistema' | 'equipo';
};
export type NotaPublica = {
  id: string;
  autor: 'equipo' | 'gerente' | 'camila';
  estado: '' | EstadoCaso;
  entendimos: string;
  hicimos: string;
  falta: string;
  te_toca: string;
  /** Vacío: la escribió la persona del caso. Con texto: la otra dirección de correo desde donde llegó. */
  desde_otra?: string;
  texto: string;
  correo: string;
  creado_en: string;
};
export type NotaInterna = { id: string; quien: string; texto: string; creado_en: string };
/** Una captura que llegó por correo. La imagen es privada: se pide con la sesión de quien mira. */
export type AdjuntoCaso = {
  id: string;
  /** La nota pública donde llegó. */
  nota_id: string;
  tipo: string;
  nombre: string;
  creado_en: string;
};
export type PersonaCasos = {
  codigo: string;
  cargo: 'gerente_zona' | 'gerente_operaciones' | 'fleet_partner';
  ciudad: string;
  zonaId: string;
  nombre: string;
  tieneCorreo: boolean;
  idioma: string;
  abiertos: number;
};
export type Solucion = {
  id: string;
  tema: string;
  pais: string;
  tipo: string;
  frases: string;
  problema: string;
  causa: string;
  solucion: string;
  veces: number;
  estado: 'aprobada' | 'apagada';
  usos: number;
  subio_en: string | null;
  arreglado_en: string | null;
  ultima_vez: string | null;
};

export const TIPOS: readonly TipoCaso[] = [
  'recarga',
  'retiro',
  'verificacion',
  'acceso',
  'viaje',
  'otro',
];
export const AFECTADOS: readonly AfectadoCaso[] = ['conductor', 'cliente', 'comercio'];

export const numeroCaso = (n: number) => `C-${n}`;

/** Horas sin moverse: las del servidor, y si no vienen (buscador), desde el último movimiento. */
export function horasQuieto(c: CasoDeEquipo, ahora = Date.now()): number {
  if (typeof c.horas_quieto === 'number') return Math.max(0, c.horas_quieto);
  const ms = Date.parse(`${c.movido_en.replace(' ', 'T')}Z`);
  return Number.isNaN(ms) ? 0 : Math.max(0, Math.floor((ahora - ms) / 3_600_000));
}
/** Rojo solo si nos toca a nosotros: el que espera a la gerencia nunca lo está. */
export const enAlarma = (c: CasoDeEquipo) =>
  c.estado !== 'resuelto' && c.estado !== 'esperando_gerente' && (c.alarma ?? horasQuieto(c) >= 24);
const GRUPO_DE: Record<EstadoCaso, GrupoCaso> = {
  recibido: 'sin_responder',
  en_proceso: 'nuestro',
  esperando_gerente: 'esperando',
  resuelto: 'cerrado',
};
export const grupoDe = (c: CasoDeEquipo): GrupoCaso => c.grupo ?? GRUPO_DE[c.estado];

export const PALABRAS_CASO: Record<
  Idioma,
  {
    tipos: Record<TipoCaso, string>;
    afectados: Record<AfectadoCaso, string>;
    estados: Record<EstadoCaso, string>;
  }
> = {
  es: {
    tipos: {
      recarga: 'Recarga',
      retiro: 'Retiro',
      verificacion: 'Verificación',
      acceso: 'Acceso a la cuenta',
      viaje: 'Viaje',
      otro: 'Otro',
    },
    afectados: { conductor: 'Conductor', cliente: 'Cliente', comercio: 'Comercio' },
    estados: {
      recibido: 'Recibido',
      en_proceso: 'En proceso',
      esperando_gerente: 'Esperando al Gerente',
      resuelto: 'Resuelto',
    },
  },
  en: {
    tipos: {
      recarga: 'Top-up',
      retiro: 'Payout',
      verificacion: 'Verification',
      acceso: 'Account access',
      viaje: 'Ride',
      otro: 'Other',
    },
    afectados: { conductor: 'Driver', cliente: 'Customer', comercio: 'Merchant' },
    estados: {
      recibido: 'Received',
      en_proceso: 'In progress',
      esperando_gerente: 'Waiting for the Manager',
      resuelto: 'Resolved',
    },
  },
};

export const TONO_ESTADO = {
  recibido: 'neutro',
  en_proceso: 'logistica',
  esperando_gerente: 'espera',
  resuelto: 'exito',
} as const;

/** El tema se guarda con guiones («recarga-con-monto-distinto»): en pantalla va en palabras. */
export function temaEnPalabras(tema: string) {
  const t = tema.replace(/-/g, ' ').trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : tema;
}
/** Las frases se guardan separadas por comas, sin espacio. */
export const frasesEnPalabras = (frases: string) =>
  frases
    .split(',')
    .map((f) => f.trim())
    .filter(Boolean)
    .join(', ');

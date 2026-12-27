/**
 * C-LLAMADA-APP (16 dic 2026): la lógica de la llamada por internet de app a app (sin pantalla, para
 * poder probarla). Las fases, los textos en los dos idiomas y lo que hace cada respuesta del servidor.
 * Como la «Llamada gratuita» de Uber [REA]: suena en la app del otro, nadie ve números.
 */

import { ErrorApi } from '@tumbite/compartido';

/** Lo que el viaje trae del servidor: si hay llamada por la app y la que está sonando. */
export type LlamadaAppDelViaje = {
  disponible: boolean;
  entrante: { id: string; de: 'cliente' | 'conductor' } | null;
  /**
   * C-LLAMADA-NUMERO (21 dic 2026, orden de Richard): el celular del otro, solo con el viaje activo y
   * en los países encendidos, para llamarlo con la línea del teléfono cuando el internet no da.
   */
  telefonoOtro?: string | null;
  /** C-LLAMADA-NUMERO: en este viaje los dos ven el celular del otro (aunque el otro no tenga). */
  numerosVisibles?: boolean;
};

/**
 * C-LLAMADA-NUMERO: el celular como se lee en voz alta («+58 412 123 4567», «+1 305 555 0100»). El
 * marcador recibe el número entero, sin espacios.
 */
export function telefonoVisible(e164: string) {
  const d = e164.replace(/[^\d+]/g, '');
  const ve = /^\+58(\d{3})(\d{3})(\d{4})$/.exec(d);
  if (ve) return `+58 ${ve[1]} ${ve[2]} ${ve[3]}`;
  const us = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(d);
  if (us) return `+1 ${us[1]} ${us[2]} ${us[3]}`;
  return d;
}

/**
 * C-LLAMAR-OPCIONES (21 dic 2026, orden de Richard): las formas de llamar al otro del viaje, en orden.
 * Con dos o más, «Llamar» abre la lista (como la de mapas); con una sola, la usa directo.
 */
export type OpcionLlamada = 'app' | 'linea' | 'whatsapp';
export function opcionesDeLlamada(l: LlamadaAppDelViaje | null | undefined): OpcionLlamada[] {
  const o: OpcionLlamada[] = [];
  if (l?.disponible) o.push('app');
  if (l?.telefonoOtro) o.push('linea', 'whatsapp');
  return o;
}

/**
 * C-LLAMAR-UN-TOQUE (22 dic 2026, capturas de Richard): el teléfono redondo del mapa de Driver hace lo
 * mismo que el botón «Llamar» de la hoja. Con varias formas abre la lista; con solo la llamada por la
 * app, llama; sin ninguna, nada (la pantalla abre la hoja como antes).
 */
export function accionAlTocarLlamar(opciones: readonly OpcionLlamada[]): 'lista' | 'app' | null {
  if (opciones.length > 1) return 'lista';
  return opciones[0] === 'app' ? 'app' : opciones.length ? 'lista' : null;
}

/**
 * C-LLAMAR-OPCIONES: el chat de WhatsApp con ese celular (wa.me, el enlace oficial). WhatsApp no deja
 * que otra app empiece la llamada: abre el chat y ahí se toca el teléfono.
 */
export function enlaceWhatsApp(e164: string) {
  return `https://wa.me/${e164.replace(/\D/g, '')}`;
}

/**
 * Tras una llamada por la app que no se pudo, se ofrece llamar al número (si se ve). C-LLAMADA-SUENA:
 * también cuando quien llamaba colgó sin que le contestaran («colgada» solo es eso).
 */
export const FINES_CON_NUMERO: ReadonlySet<FinLlamada> = new Set<FinLlamada>([
  'rechazada',
  'sin_respuesta',
  'fallo',
  'colgada',
]);
/** Cuánto queda a la vista. Quien colgó a propósito no espera tanto para volver al viaje. */
export const esperaConNumero = (motivo: FinLlamada) => (motivo === 'colgada' ? 6000 : 10_000);

/** Lo que el servidor da para entrar a la sala de una llamada. */
export type EntradaLlamada = {
  id: string;
  estado: 'llamando' | 'en_curso';
  url: string;
  sala: string;
  token: string;
};

/** Cómo termina una llamada, tal como lo dice el servidor. */
export type FinLlamada =
  'rechazada' | 'colgada' | 'sin_respuesta' | 'terminada' | 'sin_microfono' | 'fallo';

export type FaseLlamada =
  | { tipo: 'nada' }
  | { tipo: 'saliente'; id: string | null }
  | { tipo: 'entrante'; id: string }
  /** `desde` en null: ya contestó, pero la llamada todavía no conecta. */
  | { tipo: 'en_curso'; id: string; desde: number | null }
  | { tipo: 'fin'; motivo: FinLlamada };

/** Lo que suena una llamada sin contestar (igual que el servidor). */
export const SEGUNDOS_TIMBRE_APP = 45;

const TEXTOS = {
  es: {
    llamar: 'Llamar por la app',
    llamando: 'Llamando…',
    teLlama: 'Te está llamando por la app',
    enLlamada: 'En llamada',
    conectando: 'Conectando…',
    contestar: 'Contestar',
    rechazar: 'Rechazar',
    colgar: 'Colgar',
    silenciar: 'Silenciar',
    activarMic: 'Activar micrófono',
    altavoz: 'Altavoz',
    sinNumeros: 'Llamada por internet. Nadie ve tu número.',
    porInternet: 'Llamada por internet.',
    llamarNumero: 'Llamar a su número',
    suNumero: (n: string) => `Su número: ${n}`,
    llamarGeneral: 'Llamar',
    comoLlamar: '¿Cómo quieres llamar?',
    opcion: {
      app: { titulo: 'Llamar por la app', detalle: 'Por internet. Gratis.' },
      linea: {
        titulo: 'Llamar a su número',
        detalle: 'Con tu línea y tu saldo. Sirve sin internet.',
      },
      whatsapp: { titulo: 'WhatsApp', detalle: 'Abre su chat. Toca el teléfono para llamar.' },
    },
    cancelar: 'Cancelar',
    fin: {
      rechazada: 'No puede contestar ahora. Escríbele por el chat.',
      colgada: 'Llamada cancelada.',
      sin_respuesta: 'No contestó. Escríbele por el chat del viaje.',
      terminada: 'Llamada terminada.',
      sin_microfono:
        'Permite el micrófono para Divoox en los ajustes del celular y vuelve a llamar.',
      fallo: 'No pudimos conectar la llamada. Revisa tu internet o escribe por el chat.',
    },
    conductor: 'Tu conductor',
    pasajero: 'Tu pasajero',
  },
  en: {
    llamar: 'Call in the app',
    llamando: 'Calling…',
    teLlama: 'Is calling you in the app',
    enLlamada: 'On call',
    conectando: 'Connecting…',
    contestar: 'Answer',
    rechazar: 'Decline',
    colgar: 'Hang up',
    silenciar: 'Mute',
    activarMic: 'Unmute',
    altavoz: 'Speaker',
    sinNumeros: 'Internet call. Nobody sees your number.',
    porInternet: 'Internet call.',
    llamarNumero: 'Call their number',
    suNumero: (n: string) => `Their number: ${n}`,
    llamarGeneral: 'Call',
    comoLlamar: 'How do you want to call?',
    opcion: {
      app: { titulo: 'Call in the app', detalle: 'Over the internet. Free.' },
      linea: {
        titulo: 'Call their number',
        detalle: 'Uses your phone line and plan. Works without internet.',
      },
      whatsapp: { titulo: 'WhatsApp', detalle: 'Opens their chat. Tap the phone icon to call.' },
    },
    cancelar: 'Cancel',
    fin: {
      rechazada: 'They can’t answer right now. Send them a message in the chat.',
      colgada: 'Call canceled.',
      sin_respuesta: 'No answer. Send them a message in the ride chat.',
      terminada: 'Call ended.',
      sin_microfono: 'Allow microphone access for Divoox in your phone settings and call again.',
      fallo: 'We couldn’t connect the call. Check your internet or use the chat.',
    },
    conductor: 'Your driver',
    pasajero: 'Your rider',
  },
} as const;

export type TextosLlamada = (typeof TEXTOS)['es'] | (typeof TEXTOS)['en'];
export const textosLlamada = (idioma: string): TextosLlamada =>
  idioma === 'en' ? TEXTOS.en : TEXTOS.es;

/** «03:07»: lo que lleva la llamada. */
export function duracionLlamada(desde: number, ahora: number) {
  const s = Math.max(0, Math.floor((ahora - desde) / 1000));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

/** La línea de estado de la pantalla de llamada. */
export function lineaDeEstado(f: FaseLlamada, t: TextosLlamada, ahora: number) {
  switch (f.tipo) {
    case 'saliente':
      return t.llamando;
    case 'entrante':
      return t.teLlama;
    case 'en_curso':
      return f.desde === null
        ? t.conectando
        : `${t.enLlamada} · ${duracionLlamada(f.desde, ahora)}`;
    case 'fin':
      return t.fin[f.motivo];
    default:
      return '';
  }
}

/**
 * Qué hace la pantalla cuando cambia la llamada que trae el viaje (sondeo o aviso al celular): una
 * llamada nueva suena si no hay otra abierta; si deja de venir (la colgaron o venció el timbre), deja
 * de sonar. Devuelve la fase nueva, o null si no cambia nada. Cada llamada suena una sola vez.
 */
export function faseAlCambiarEntrante(
  antes: string | null,
  ahora: LlamadaAppDelViaje['entrante'] | undefined,
  fase: FaseLlamada,
): FaseLlamada | null {
  const id = ahora?.id ?? null;
  if (id === antes) return null;
  // C-LLAMADA-WEB: si colgó y volvió a llamar mientras aún sonaba, se contesta la nueva, no la cerrada.
  if (id && (fase.tipo === 'nada' || fase.tipo === 'fin' || fase.tipo === 'entrante'))
    return { tipo: 'entrante', id };
  if (!id && fase.tipo === 'entrante') return { tipo: 'nada' };
  return null;
}

type Entrante = NonNullable<LlamadaAppDelViaje['entrante']>;

/** El servidor dice que la llamada que se quiso contestar ya se cerró. */
export const esLlamadaCerrada = (e: unknown) => e instanceof ErrorApi && e.estado === 409;

/**
 * El rastro en el registro del teléfono (medido el 27 dic desde el emulador). Solo los seis primeros
 * caracteres de la llamada: ni nombres, ni teléfonos, ni permisos, ni direcciones.
 */
export const rastroLlamada = (id: string, que: string) =>
  console.warn(`llamada: ${id.slice(0, 6)} ${que}`);

/** Lo que se espera a que llegue la llamada nueva, y cada cuánto se vuelve a leer el viaje. */
export const ESPERA_OTRA_LLAMADA_MS = 8_000;
const REFRESCO_ESPERA_MS = 2_000;
const PASO_ESPERA_MS = 100;

/**
 * C-LLAMADA-WEB: tocó «Contestar» y esa llamada ya estaba cerrada: el otro colgó y volvió a llamar antes
 * de que la nueva llegara al teléfono. Se refresca y se espera un momento a la nueva. Devuelve la que se
 * contesta sola, solo si es de la MISMA persona; null si no llegó, si es de otra o si colgó o salió
 * (`sigue`). Aquí no se enciende nada: el micrófono espera a que la nueva esté contestada.
 */
export async function esperarOtraLlamada(p: {
  fallida: Entrante;
  /** La que trae ahora el mismo viaje. */
  entrante: () => Entrante | null;
  sigue: () => boolean;
  refrescar: () => void;
}): Promise<string | null> {
  for (let pasado = 0; pasado <= ESPERA_OTRA_LLAMADA_MS; pasado += PASO_ESPERA_MS) {
    if (!p.sigue()) return null;
    const e = p.entrante();
    if (e && e.id !== p.fallida.id) return e.de === p.fallida.de ? e.id : null;
    if (pasado % REFRESCO_ESPERA_MS === 0 && pasado < ESPERA_OTRA_LLAMADA_MS) p.refrescar();
    await new Promise((ok) => setTimeout(ok, PASO_ESPERA_MS));
  }
  return null;
}

/**
 * Una llamada que no se pudo hacer o contestar: si hay otra sonando que no se ha atendido, suena esa; si
 * no, el final de siempre.
 */
export function faseTrasFallar(
  motivo: FinLlamada,
  entrante: Entrante | null | undefined,
  atendidas: ReadonlySet<string>,
): FaseLlamada {
  return entrante && !atendidas.has(entrante.id)
    ? { tipo: 'entrante', id: entrante.id }
    : { tipo: 'fin', motivo };
}

/** El estado del servidor que da por terminada la llamada de quien llama (o null si sigue). */
export function finSegunServidor(estado: string): FinLlamada | null {
  if (
    estado === 'rechazada' ||
    estado === 'colgada' ||
    estado === 'sin_respuesta' ||
    estado === 'terminada'
  )
    return estado;
  return null;
}

/** Un fallo al encender el micrófono es de permiso si el sistema lo dijo así. */
export function esFalloDeMicrofono(e: unknown) {
  const n = e instanceof Error ? `${e.name} ${e.message}` : String(e);
  return /NotAllowed|Permission|denied|permiso/i.test(n);
}

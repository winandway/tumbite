/* eslint-disable security/detect-object-injection -- el id del motor se comprueba contra la lista cerrada antes de usarlo */
import type { Env } from '../../env';
import { ARCHIVO_DE, type FormatoAudio } from './formatoAudio';

/**
 * C-CAMILA-ESCUCHA (26 dic 2026, encargo de Richard, sección 4) — todos los países.
 *
 * El motor que pasa un audio a texto es INTERCAMBIABLE y su lista es CERRADA: solo corre una entrada de
 * MOTORES_ESCUCHA, la que diga el ajuste CAMILA_ESCUCHA_MOTOR, y solo si tiene su llave. Sin ese ajuste la
 * escucha está APAGADA: encenderla en producción es el sí de Richard. El motor elegido por Gerencia (26
 * dic 2026) es `voz-del-texto`, el del mismo proveedor que ya contesta el texto de Camila, con su misma
 * llave prepago: encenderlo es poner ese nombre en el ajuste, sin cuenta ni llave nuevas. Apagado, el
 * audio se recibe, se baja y se mide igual (eso no cuesta).
 *
 * Costo con tope EN CÓDIGO: cada entrada lleva su precio por minuto (leído en la página oficial el día
 * que se anotó) y nada se manda si
 * el día ya llegó a TOPE_ESCUCHA_DIARIO_MICRO. Un audio más largo que MAX_AUDIO_MS no se manda.
 *
 * Lo que sale de aquí nunca nombra al motor ante la persona: es un dato interno del panel.
 */
export type MotorEscucha = {
  /** Dirección completa de la ruta de transcripción. */
  url: string;
  /** `transcripciones`: multipart con modelo, glosario y confianza. `simple`: solo el archivo. */
  forma: 'transcripciones' | 'simple';
  modelo: string;
  /** Con qué llave del servidor se paga. */
  llave: 'DEEPSEEK_API_KEY' | 'CAMILA_ESCUCHA_LLAVE';
  /** Los formatos que el motor recibe; otro formato no se le manda. */
  formatos: readonly FormatoAudio[];
  /** Lo más largo que recibe, si es menos que MAX_AUDIO_MS. */
  maxMs?: number;
  /** Millonésimas de dólar por minuto de audio. */
  microPorMinuto: number;
  /**
   * Cómo dice el motor qué tan seguro está, que es lo que permite marcar lo dudoso:
   * `fichas` = probabilidad de cada ficha de texto; `segmentos` = promedio por tramo (Whisper);
   * `ninguna` = el motor solo devuelve el texto, así que NO se puede marcar lo que se oyó mal.
   */
  confianza: 'fichas' | 'segmentos' | 'ninguna';
};

/**
 * Precios leídos el 26 dic 2026 en la página oficial de cada uno (evidencia en
 * docs/investigaciones-rea/2026-12-26-camila-audios.md; el motor de fábrica, en su sección «Motor de
 * fábrica», leída en api-docs.deepseek.com/guides/asr). Las dos cuentas son prepago y están en la lista
 * cerrada de proveedores que Gerencia aprobó ese día. Si un precio sube, se cambia aquí.
 */
const TODOS: readonly FormatoAudio[] = [
  'ogg-opus',
  'ogg',
  'mp3',
  'mp4',
  'aac',
  'amr',
  'wav',
  'webm',
];
export const MOTORES_ESCUCHA = {
  // El elegido por Gerencia. 0,116 USD por hora de audio a precio de lista (unos 0,0019 USD por minuto; hoy tiene
  // una rebaja temporal a la mitad, que no se cuenta). Recibe solo Ogg Opus (la nota de voz de WhatsApp)
  // y WAV, hasta 120 segundos y 8 megas. Detecta el idioma solo y devuelve solo el texto: no dice qué
  // tan seguro está, así que con este motor no hay fragmentos dudosos marcados.
  'voz-del-texto': {
    url: 'https://api.deepseek.com/v1/tools/asr',
    forma: 'simple',
    modelo: '',
    llave: 'DEEPSEEK_API_KEY',
    formatos: ['ogg-opus', 'wav'],
    maxMs: 120_000,
    microPorMinuto: 1_934,
    confianza: 'ninguna',
  },
  // 0,0045 USD por minuto. Recibe OGG/Opus directo, hasta 25 MB; no guarda el audio ni entrena con él.
  'transcribe-principal': {
    url: 'https://api.openai.com/v1/audio/transcriptions',
    forma: 'transcripciones',
    modelo: 'gpt-transcribe',
    llave: 'CAMILA_ESCUCHA_LLAVE',
    formatos: TODOS,
    microPorMinuto: 4_500,
    confianza: 'fichas',
  },
  // 0,0002 USD por minuto (Whisper large-v3-turbo). Su documentación no promete OGG/Opus ni la
  // confianza por tramo: no se enciende sin probarlo antes con los audios sintéticos.
  'whisper-turbo-economico': {
    url: 'https://api.deepinfra.com/v1/openai/audio/transcriptions',
    forma: 'transcripciones',
    modelo: 'openai/whisper-large-v3-turbo',
    llave: 'CAMILA_ESCUCHA_LLAVE',
    formatos: TODOS,
    microPorMinuto: 200,
    confianza: 'segmentos',
  },
} as const satisfies Record<string, MotorEscucha>;
export type IdMotorEscucha = keyof typeof MOTORES_ESCUCHA;

/** 50 centavos de dólar al día, como mucho, en escuchar audios. */
export const TOPE_ESCUCHA_DIARIO_MICRO = 500_000;
/**
 * Cuánto se espera al motor. Es una SUPOSICIÓN: nadie ha medido cuánto tarda con un audio real, y uno de casi
 * dos minutos podría no alcanzar. Se mide con la primera nota real antes de decir que funciona. Con lo de
 * bajar el archivo no puede pasar de 30 s (C-CAMILA-AUDIO-SIN-ESPERA).
 */
export const TOPE_TRANSCRIBIR_MS = 15_000;
/** Un audio de más de cinco minutos no se manda a transcribir. */
export const MAX_AUDIO_MS = 5 * 60_000;
/** Si el archivo no dice cuánto dura, se cobra como si durara esto por cada mega (voz a ~16 kbps). */
const MS_POR_MEGA_SIN_DURACION = 8 * 60_000;

export const esMotorEscucha = (id: string | undefined): id is IdMotorEscucha =>
  Boolean(id) && Object.hasOwn(MOTORES_ESCUCHA, id ?? '');

/** El motor elegido: el del proveedor que ya contesta el texto, con su misma llave. */
export const MOTOR_DE_FABRICA: IdMotorEscucha = 'voz-del-texto';
/**
 * Los que Richard autorizó a gastar (27 dic 2026: «Si es con la API que ya tenemos…»). Los demás de la lista
 * quedan estudiados y probados con un motor de mentira, pero NO corren aunque alguien ponga su ajuste y su
 * llave. Sumar uno aquí pide su sí.
 */
const AUTORIZADOS: readonly IdMotorEscucha[] = [MOTOR_DE_FABRICA];

/**
 * El motor encendido en este servidor, o null. Apagado: no hay ajuste, el ajuste nombra algo fuera de la
 * lista (por ejemplo «apagado»), nombra uno que Richard no ha autorizado, o falta la llave de ese motor.
 */
export function motorEncendido(env: Env): { id: IdMotorEscucha; motor: MotorEscucha } | null {
  const id = env.CAMILA_ESCUCHA_MOTOR;
  if (!esMotorEscucha(id)) return null;
  // Con un motor de mentira puesto (solo en las pruebas) no se gasta nada.
  if (!AUTORIZADOS.includes(id) && llamada === llamarMotor) return null;
  const motor: MotorEscucha = MOTORES_ESCUCHA[id];
  if (!env[motor.llave]) return null;
  return { id, motor };
}

/** Cuánto dura para la cuenta: lo que dice el archivo o, si no lo dice, un techo por su peso. */
export const duracionParaCobrar = (duracionMs: number | null, bytes: number) =>
  duracionMs ?? Math.ceil((bytes / (1024 * 1024)) * MS_POR_MEGA_SIN_DURACION);

/** Lo que cuesta transcribir, en millonésimas de dólar (siempre hacia arriba). */
export const costoEscuchaMicro = (motor: MotorEscucha, duracionMs: number) =>
  Math.ceil((Math.max(0, duracionMs) / 60_000) * motor.microPorMinuto);

export type Segmento = {
  texto: string;
  /** Promedio del logaritmo de la probabilidad de sus palabras (cerca de 0 = seguro). */
  logprob: number | null;
  /** Probabilidad de que ahí no haya voz. */
  sinVoz: number | null;
  /** Texto muy repetido (señal de que el motor se quedó pegado). */
  compresion: number | null;
};
export type Transcripcion = {
  texto: string;
  idioma: string | null;
  duracionMs: number | null;
  segmentos: Segmento[];
};
export type PedidoEscucha = {
  bytes: Uint8Array;
  formato: FormatoAudio;
  /** El idioma que venía usando la persona; solo orienta el glosario, no fuerza el idioma. */
  idioma: 'es' | 'en';
};
export type LlamadaEscucha = (
  env: Env,
  motor: MotorEscucha,
  p: PedidoEscucha,
) => Promise<Transcripcion>;

/**
 * Palabras de Divoox que el motor debe reconocer («no me cae la carrera», «pago móvil», «Driver»). Va
 * como contexto del audio, en el idioma de la persona; nunca lleva datos de nadie.
 */
export const GLOSARIO: Record<'es' | 'en', string> = {
  es: 'Soporte de Divoox. Divoox Driver, Motodriver, Autodriver, Divoox Flex. No me cae la carrera. No me deja ponerme en línea. Ya recargué y no me aparece. Me descontaron una plata. Saldo, recarga, pago móvil, comisión, retiro, cédula, placa, papeles, verificación, Gerente de Zona.',
  en: 'Divoox support. Divoox Driver, Motodriver, Autodriver, Divoox Flex. I am not getting trips. It does not let me go online. I topped up and it does not show. Balance, top-up, commission, payout, license plate, documents, verification.',
};

const numero = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

type Ficha = { token?: unknown; logprob?: unknown };

/** Cuántas fichas van juntas, como mucho, en un tramo cuando no hay un signo que lo corte. */
const FICHAS_POR_TRAMO = 12;

/**
 * El motor que da la probabilidad de cada ficha no parte el texto en tramos: se parte aquí, en cada signo
 * de puntuación (o cada FICHAS_POR_TRAMO fichas), con el promedio de sus fichas como confianza del tramo.
 */
export function tramosDeFichas(fichas: Ficha[]): Segmento[] {
  const tramos: Segmento[] = [];
  let texto = '';
  let suma = 0;
  let n = 0;
  const cerrar = () => {
    if (texto.trim())
      tramos.push({ texto, logprob: n ? suma / n : null, sinVoz: null, compresion: null });
    texto = '';
    suma = 0;
    n = 0;
  };
  for (const f of fichas) {
    if (typeof f.token !== 'string') continue;
    texto += f.token;
    const lp = numero(f.logprob);
    if (lp !== null) {
      suma += lp;
      n += 1;
    }
    if (/[.!?;:,…]\s*$/.test(f.token) || n >= FICHAS_POR_TRAMO) cerrar();
  }
  cerrar();
  return tramos;
}

const primerIdioma = (v: unknown): string | null => {
  const uno = Array.isArray(v) ? v[0] : v;
  return typeof uno === 'string' && uno ? uno.toLowerCase().slice(0, 20) : null;
};

async function llamarMotor(
  env: Env,
  motor: MotorEscucha,
  p: PedidoEscucha,
): Promise<Transcripcion> {
  const archivo = ARCHIVO_DE[p.formato];
  const cuerpo = new FormData();
  cuerpo.append('file', new Blob([p.bytes], { type: archivo.mime }), archivo.nombre);
  if (motor.forma === 'transcripciones') {
    cuerpo.append('model', motor.modelo);
    cuerpo.append('temperature', '0');
    cuerpo.append('prompt', GLOSARIO[p.idioma]);
    if (motor.confianza === 'fichas') {
      cuerpo.append('response_format', 'json');
      cuerpo.append('include[]', 'logprobs');
    } else cuerpo.append('response_format', 'verbose_json');
  }
  const res = await fetch(motor.url, {
    method: 'POST',
    headers: { authorization: `Bearer ${env[motor.llave] ?? ''}` },
    body: cuerpo,
    // `manual`, nunca `error`: Cloudflare no lo acepta y lanza antes de salir. Un salto llega como 3xx y falla abajo.
    redirect: 'manual',
    signal: AbortSignal.timeout(TOPE_TRANSCRIBIR_MS),
  });
  if (!res.ok) throw new Error(`el motor de escucha respondió ${res.status}`);
  const d = (await res.json()) as {
    text?: unknown;
    language?: unknown;
    languages?: unknown;
    duration?: unknown;
    duration_ms?: unknown;
    logprobs?: unknown;
    segments?: {
      text?: unknown;
      avg_logprob?: unknown;
      no_speech_prob?: unknown;
      compression_ratio?: unknown;
    }[];
  };
  const duracion = numero(d.duration);
  const segmentos: Segmento[] =
    motor.confianza === 'ninguna'
      ? []
      : motor.confianza === 'fichas'
        ? tramosDeFichas(Array.isArray(d.logprobs) ? (d.logprobs as Ficha[]) : [])
        : (Array.isArray(d.segments) ? d.segments : []).map((s) => ({
            texto: typeof s.text === 'string' ? s.text : '',
            logprob: numero(s.avg_logprob),
            sinVoz: numero(s.no_speech_prob),
            compresion: numero(s.compression_ratio),
          }));
  return {
    texto: typeof d.text === 'string' ? d.text : '',
    idioma: primerIdioma(d.languages) ?? primerIdioma(d.language),
    duracionMs: numero(d.duration_ms) ?? (duracion === null ? null : Math.round(duracion * 1000)),
    segmentos,
  };
}

let llamada: LlamadaEscucha = llamarMotor;
/** Pruebas: un motor de mentira (null vuelve al de verdad). Ninguna prueba le habla a un proveedor. */
export function usarMotorEscucha(f: LlamadaEscucha | null) {
  llamada = f ?? llamarMotor;
}
export const transcribir: LlamadaEscucha = async (env, motor, p) => {
  if (!Object.values(MOTORES_ESCUCHA).some((m) => m === motor))
    throw new Error('Camila: ese motor de escucha no está permitido.');
  return llamada(env, motor, p);
};

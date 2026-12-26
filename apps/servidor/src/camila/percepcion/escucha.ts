/* eslint-disable security/detect-object-injection -- estados y motivos propios contra tablas fijas de este archivo */
import { nuevoId } from '../../cripto';
import type { Env } from '../../env';
import { bajarMediaConMotivo, type MotivoSinMedia } from '../../whatsappMedia';
import { pidioSoloPersonas, soloPersonas } from '../atencionPersonas';
import { type Canal, type Persona, leerAjustes } from '../memoria';
import { mirarAudio } from './formatoAudio';
import {
  GLOSARIO,
  MAX_AUDIO_MS,
  TOPE_ESCUCHA_DIARIO_MICRO,
  costoEscuchaMicro,
  duracionParaCobrar,
  motorEncendido,
  transcribir,
  type Segmento,
  type Transcripcion,
} from './transcriptor';

/**
 * C-CAMILA-ESCUCHA (26 dic 2026, encargo de Richard, sección 4) — todos los países.
 *
 * El recorrido de una nota de voz, de punta a punta, con cada fallo DISTINGUIDO y a la vista:
 *   recibido → bajado de Meta con el token → mirado (formato, peso, duración) → transcrito → idioma →
 *   fragmentos dudosos marcados → texto que entra al hilo como un mensaje más.
 * El texto transcrito es el mensaje de la persona: la ráfaga lo junta con sus otros textos y capturas del
 * mismo momento y Camila contesta todo junto. Lo que se oyó mal va entre «[¿ ?]» y Camila pregunta solo
 * por eso; nunca se le pide que escriba todo de nuevo si se entendió.
 *
 * Cada audio deja UNA fila en `camila_medios` (el panel cuenta de ahí: recibidos, bajados, transcritos,
 * errores por causa). El archivo de audio NO se guarda: se baja, se transcribe y se suelta.
 */
export type EstadoMedio =
  /** Se entendió: `texto` es lo que dijo (puede llevar fragmentos dudosos marcados). */
  | 'transcrito'
  /** Se transcribió, pero casi todo quedó dudoso (ruido): no se usa como si fuera cierto. */
  | 'entendido_mal'
  /** El audio no trae voz (silencio, solo ruido). */
  | 'sin_voz'
  /** El motor falló (caído, sin saldo, respuesta rara). */
  | 'no_transcribio'
  /** No hay motor encendido en este servidor. */
  | 'apagado'
  /** Tope de gasto del día, o demasiados audios de la misma persona hoy. */
  | 'tope'
  /** Dura más que MAX_AUDIO_MS. */
  | 'muy_largo'
  /** Pesa más que el tope de descarga. */
  | 'grande'
  /** Los bytes no son un audio que se reconozca. */
  | 'formato'
  /** Meta no entregó el archivo (ya no está, caído, sin token). El motivo va en `detalle`. */
  | 'no_descargo'
  /** El aviso llegó sin archivo: el audio nunca llegó. */
  | 'sin_archivo'
  /** La persona pidió que solo la atiendan personas: su audio no sale a ningún motor. */
  | 'solo_personas';

/** Los estados en que el audio SÍ se bajó (para el contador «descargados»). */
export const ESTADOS_BAJADOS: readonly EstadoMedio[] = [
  'transcrito',
  'entendido_mal',
  'sin_voz',
  'no_transcribio',
  'apagado',
  'tope',
  'muy_largo',
  'formato',
];

/** Como mucho estos audios por persona al día pasan al motor. */
export const MAX_AUDIOS_PERSONA_DIA = 12;

/** Whisper marca así lo que no confía (los mismos cortes que trae de fábrica). */
const LOGPROB_DUDOSO = -1;
const SIN_VOZ = 0.6;
const COMPRESION_PEGADO = 2.4;
/** Si más de esta parte del texto quedó dudosa, no se da por entendido. */
const PARTE_DUDOSA_MAXIMA = 0.6;

/**
 * Frases que un motor de voz inventa sobre silencio o ruido (no las dijo nadie). Se compara el tramo
 * ENTERO, ya en minúsculas y sin signos: quien dice «gracias por ver mi caso, no me llega el código» o
 * pregunta cómo suscribirse habló de verdad, y su audio no se descarta.
 */
const INVENTADO =
  /^(subtitulos? (realizados |creados |hechos )?por .{0,45}|(www )?amara org|gracias por ver( el video)?|thanks? for watching|(suscribete|suscribanse)( al canal)?|subscribe to (the|my|our) channel)$/;

const plano = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
/**
 * Un tramo así de largo, idéntico al glosario, es el motor repitiendo el contexto (pasa con silencio).
 * Más corto no: la gente dice de verdad «ya recargué y no me aparece».
 */
const ECO_MINIMO = 70;
const GLOSARIO_PLANO = plano(`${GLOSARIO.es} ${GLOSARIO.en}`);

const dudoso = (s: Segmento) =>
  (s.logprob !== null && s.logprob < LOGPROB_DUDOSO) ||
  (s.compresion !== null && s.compresion > COMPRESION_PEGADO);
const callado = (s: Segmento) =>
  s.sinVoz !== null && s.sinVoz > SIN_VOZ && (s.logprob === null || s.logprob < LOGPROB_DUDOSO);

export type Entendido = {
  estado: 'transcrito' | 'entendido_mal' | 'sin_voz';
  texto: string;
  dudosos: number;
};

/** Arma el texto que entra al hilo: lo seguro tal cual, lo dudoso entre «[¿ ?]», lo callado fuera. */
export function entender(t: Transcripcion): Entendido {
  const partes = t.segmentos.length
    ? t.segmentos
    : [{ texto: t.texto, logprob: null, sinVoz: null, compresion: null }];
  let seguro = 0;
  let inseguro = 0;
  let dudosos = 0;
  const trozos: string[] = [];
  for (const s of partes) {
    const texto = s.texto.replace(/\s+/g, ' ').trim();
    if (!texto || callado(s)) continue;
    // El motor repitió el glosario o una frase de relleno: ahí no habló nadie.
    const p = plano(texto);
    if (!p || INVENTADO.test(p) || (p.length >= ECO_MINIMO && GLOSARIO_PLANO.includes(p))) continue;
    if (dudoso(s)) {
      dudosos += 1;
      inseguro += texto.length;
      trozos.push(`[¿${texto}?]`);
    } else {
      seguro += texto.length;
      trozos.push(texto);
    }
  }
  const texto = trozos.join(' ').slice(0, 1800);
  if (!texto) return { estado: 'sin_voz', texto: '', dudosos: 0 };
  if (inseguro / (seguro + inseguro) > PARTE_DUDOSA_MAXIMA)
    return { estado: 'entendido_mal', texto, dudosos };
  return { estado: 'transcrito', texto, dudosos };
}

const IDIOMAS: Record<string, string> = {
  spanish: 'es',
  español: 'es',
  english: 'en',
  inglés: 'en',
  portuguese: 'pt',
  chinese: 'zh',
};
const idiomaCorto = (i: string | null) => (i ? (IDIOMAS[i] ?? i.slice(0, 5)) : null);

export type Escuchado = {
  estado: EstadoMedio;
  /** Lo que dijo, listo para el hilo. Solo con estado «transcrito». */
  texto: string | null;
  id: string;
};

export type FilaMedio = {
  /** Uno de EstadoMedio (el tipo queda abierto para otros medios). */
  estado: string;
  detalle?: string | null;
  mime?: string | null;
  bytes?: number | null;
  duracionMs?: number | null;
  idioma?: string | null;
  texto?: string | null;
  dudosos?: number;
  motor?: string | null;
  micro?: number;
};

export async function anotarMedio(
  db: D1Database,
  de: { persona: Persona; canal: Canal; tipo: 'audio' | 'image'; mediaId: string | null },
  f: FilaMedio,
): Promise<string> {
  const id = nuevoId();
  await db
    .prepare(
      `INSERT INTO camila_medios (id, persona_id, canal, tipo, media_id, estado, detalle, mime, bytes,
         duracion_ms, idioma, texto, dudosos, motor, microdolares)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      de.persona.id,
      de.canal,
      de.tipo,
      de.mediaId,
      f.estado,
      f.detalle ?? null,
      f.mime ?? null,
      f.bytes ?? null,
      f.duracionMs ?? null,
      f.idioma ?? null,
      f.texto ?? null,
      f.dudosos ?? 0,
      f.motor ?? null,
      f.micro ?? 0,
    )
    .run();
  return id;
}

export const DE_LA_DESCARGA: Record<MotivoSinMedia, 'no_descargo' | 'grande'> = {
  sin_token: 'no_descargo',
  no_disponible: 'no_descargo',
  temporal: 'no_descargo',
  origen: 'no_descargo',
  grande: 'grande',
};

/** Lo gastado hoy en escuchar y cuántos audios de esta persona pasaron hoy al motor. */
async function usoDeHoy(db: D1Database, personaId: string) {
  const f = await db
    .prepare(
      `SELECT COALESCE(SUM(microdolares), 0) AS micro,
              COALESCE(SUM(CASE WHEN persona_id = ? AND motor IS NOT NULL THEN 1 ELSE 0 END), 0) AS suyos
         FROM camila_medios WHERE tipo = 'audio' AND creado_en >= date('now')`,
    )
    .bind(personaId)
    .first<{ micro: number; suyos: number }>();
  return { micro: Number(f?.micro ?? 0), suyos: Number(f?.suyos ?? 0) };
}

/**
 * Escucha una nota de voz que llegó por WhatsApp. Nunca lanza: deja su fila (si la base responde) y dice
 * en qué quedó. Quien llama pone `texto` como mensaje de la persona si vino; si no, deja la marca de siempre.
 */
export async function escucharAudio(
  env: Env,
  db: D1Database,
  persona: Persona,
  mediaId: string | undefined,
  canal: Canal = 'whatsapp',
): Promise<Escuchado> {
  const de = { persona, canal, tipo: 'audio' as const, mediaId: mediaId ?? null };
  const fin = async (f: FilaMedio & { estado: EstadoMedio }): Promise<Escuchado> => ({
    estado: f.estado,
    texto: f.estado === 'transcrito' ? (f.texto ?? null) : null,
    // Si la anotación falla, el mensaje de la persona entra igual: queda en los errores del servidor.
    id: await anotarMedio(db, de, f).catch((e: unknown) => {
      console.error('camila: no se pudo anotar un audio', e instanceof Error ? e.message : e);
      return '';
    }),
  });
  if (!mediaId || !/^[A-Za-z0-9_-]{1,80}$/.test(mediaId)) return fin({ estado: 'sin_archivo' });
  // La marca de esta ficha o la de sus otras cuentas y su correo: su audio no sale a ningún motor.
  // Si no se puede comprobar, tampoco sale.
  const pidio = soloPersonas(persona) || (await pidioSoloPersonas(db, persona).catch(() => true));
  if (pidio) return fin({ estado: 'solo_personas' });

  const bajada = await bajarMediaConMotivo(env, mediaId);
  if (!bajada.ok) return fin({ estado: DE_LA_DESCARGA[bajada.motivo], detalle: bajada.motivo });
  const base = { mime: bajada.mime.slice(0, 80), bytes: bajada.bytes.byteLength };
  const mirado = mirarAudio(bajada.bytes);
  if (!mirado.ok) return fin({ ...base, estado: 'formato', detalle: mirado.motivo });
  const medido = { ...base, duracionMs: mirado.duracionMs, detalle: mirado.formato };
  if ((mirado.duracionMs ?? 0) > MAX_AUDIO_MS) return fin({ ...medido, estado: 'muy_largo' });

  // Con la IA de Camila apagada en el panel, la escucha también queda apagada.
  const ia = await leerAjustes(db)
    .then((a) => a.ia)
    .catch(() => false);
  const encendido = ia ? motorEncendido(env) : null;
  if (!encendido) return fin({ ...medido, estado: 'apagado' });
  // Un formato que este motor no recibe no se le manda (no se paga un rechazo seguro).
  if (!encendido.motor.formatos.includes(mirado.formato))
    return fin({ ...medido, estado: 'formato', detalle: `motor:${mirado.formato}` });
  const cobrar = duracionParaCobrar(mirado.duracionMs, bajada.bytes.byteLength);
  if (cobrar > Math.min(MAX_AUDIO_MS, encendido.motor.maxMs ?? MAX_AUDIO_MS))
    return fin({ ...medido, estado: 'muy_largo' });
  const micro = costoEscuchaMicro(encendido.motor, cobrar);
  // Si no se puede leer lo gastado, no se gasta.
  const uso = await usoDeHoy(db, persona.id).catch(() => null);
  if (!uso || uso.micro + micro > TOPE_ESCUCHA_DIARIO_MICRO || uso.suyos >= MAX_AUDIOS_PERSONA_DIA)
    return fin({ ...medido, estado: 'tope' });

  // El gasto se anota ANTES de llamar al motor: otro audio que llegue a la vez ya lo ve en el tope, y
  // un reintento del aviso no vuelve a pagar sin que quede contado. Sin anotación no se llama.
  let fila: string;
  try {
    fila = await anotarMedio(db, de, {
      ...medido,
      estado: 'no_transcribio',
      detalle: 'en curso',
      motor: encendido.id,
      micro,
    });
  } catch (e) {
    console.error('camila: no se pudo anotar un audio', e instanceof Error ? e.message : e);
    return { estado: 'no_transcribio', texto: null, id: '' };
  }
  const cerrar = async (f: FilaMedio & { estado: EstadoMedio }): Promise<Escuchado> => {
    await db
      .prepare(
        `UPDATE camila_medios SET estado = ?, detalle = ?, duracion_ms = ?, idioma = ?, texto = ?, dudosos = ?
          WHERE id = ?`,
      )
      .bind(
        f.estado,
        f.detalle ?? null,
        f.duracionMs ?? null,
        f.idioma ?? null,
        f.texto ?? null,
        f.dudosos ?? 0,
        fila,
      )
      .run()
      .catch((e: unknown) =>
        console.error(
          'camila: no se pudo cerrar la fila de un audio',
          e instanceof Error ? e.message : e,
        ),
      );
    return {
      estado: f.estado,
      texto: f.estado === 'transcrito' ? (f.texto ?? null) : null,
      id: fila,
    };
  };

  let t: Transcripcion;
  try {
    t = await transcribir(env, encendido.motor, {
      bytes: bajada.bytes,
      formato: mirado.formato,
      idioma: persona.idioma === 'en' ? 'en' : 'es',
    });
  } catch (e) {
    console.error('camila: no se pudo transcribir un audio', e instanceof Error ? e.message : e);
    // Se queda contado como gastado: no se sabe si el motor lo cobró.
    return cerrar({
      ...medido,
      estado: 'no_transcribio',
      detalle: (e instanceof Error ? e.message : String(e)).slice(0, 120),
    });
  }
  const r = entender(t);
  return cerrar({
    ...medido,
    duracionMs: mirado.duracionMs ?? t.duracionMs,
    estado: r.estado,
    idioma: idiomaCorto(t.idioma),
    texto: r.texto || null,
    dudosos: r.dudosos,
  });
}

/**
 * Lo que Camila le dice a quien mandó SOLO audios y ninguno se pudo entender. Cada causa tiene su frase:
 * la persona sabe si tiene que mandarlo otra vez, grabarlo más corto o más cerca, o escribir.
 */
export const RESPUESTA_AUDIO: Record<
  Exclude<EstadoMedio, 'transcrito' | 'solo_personas'>,
  { es: string; en: string }
> = {
  apagado: {
    es: 'Por aquí no podemos escuchar audios. ¿Me escribes tu pregunta en un mensaje? Así te ayudo enseguida.',
    en: 'We cannot listen to voice messages here. Could you type your question in a message? That way I can help you right away.',
  },
  tope: {
    es: 'Hoy ya no alcanzo a escuchar más audios. ¿Me escribes en un mensaje lo más importante? Así te ayudo enseguida.',
    en: 'I cannot listen to more voice messages today. Could you type the main point in a message? That way I can help you right away.',
  },
  sin_archivo: {
    es: 'Tu audio no me llegó. ¿Me lo mandas otra vez?',
    en: 'Your voice message did not reach me. Could you send it again?',
  },
  no_descargo: {
    es: 'Tu audio no me llegó completo y no lo pude abrir. ¿Me lo mandas otra vez?',
    en: 'Your voice message did not arrive complete and I could not open it. Could you send it again?',
  },
  grande: {
    es: 'Tu audio es muy largo y no lo pude abrir. ¿Me cuentas lo principal en un audio más corto, de menos de dos minutos?',
    en: 'Your voice message is too long and I could not open it. Could you tell me the main point in a shorter one, under two minutes?',
  },
  muy_largo: {
    es: 'Tu audio es muy largo y no lo pude escuchar entero. ¿Me cuentas lo principal en un audio más corto, de menos de dos minutos?',
    en: 'Your voice message is too long and I could not listen to all of it. Could you tell me the main point in a shorter one, under two minutes?',
  },
  formato: {
    es: 'No pude abrir ese archivo de audio. ¿Me grabas una nota de voz aquí mismo, en el chat?',
    en: 'I could not open that audio file. Could you record a voice message right here in the chat?',
  },
  sin_voz: {
    es: 'Tu audio llegó, pero no se oye la voz. ¿Lo grabas otra vez, cerca del micrófono?',
    en: 'Your voice message arrived, but I cannot hear a voice in it. Could you record it again, close to the microphone?',
  },
  entendido_mal: {
    es: 'Tu audio se oye con mucho ruido y no quiero entenderte mal. ¿Me lo repites en un lugar con menos ruido, o me escribes solo lo principal?',
    en: 'Your voice message has a lot of noise and I do not want to misunderstand you. Could you repeat it somewhere quieter, or type just the main point?',
  },
  no_transcribio: {
    es: 'Tu audio me llegó, pero no lo pude escuchar en este momento. ¿Me lo mandas otra vez en un minuto?',
    en: 'Your voice message arrived, but I could not listen to it right now. Could you send it again in a minute?',
  },
};

/**
 * Lo que el modelo tiene que saber de los medios (va en sus reglas fijas). Corta dos mentiras medidas en
 * producción: contestar como si hubiera visto una foto que no abrió, y dar por cierto lo que se oyó mal.
 */
export const REGLAS_DE_MEDIOS = `- Una nota de voz te llega ya escrita, como un mensaje más: contéstala igual que a un texto y nunca le pidas que la escriba de nuevo. Lo que venga entre «[¿» y «?]» se oyó mal: no lo des por cierto; si ese dato hace falta para ayudar, pregunta SOLO por ese dato.
- «(mandó un audio)», «(mandó una foto)», «(mandó un video)» y «(mandó un documento)» significan que ese archivo NO lo pudiste abrir. Nunca contestes como si lo hubieras visto u oído ni describas lo que trae: di con sencillez que no lo pudiste abrir y pregunta solo lo que necesitas saber.
- Una foto o captura de un comprobante de pago NUNCA confirma que el dinero llegó: no digas que el pago, la recarga o la transferencia quedó recibida por haber visto una imagen.`;

/** La frase que corresponde al último audio de esta persona que no se entendió (de los últimos 10 minutos). */
export async function respuestaAudioSinEntender(
  db: D1Database,
  personaId: string,
  idioma: 'es' | 'en',
): Promise<string> {
  const f = await db
    .prepare(
      `SELECT estado FROM camila_medios
        WHERE persona_id = ? AND tipo = 'audio' AND creado_en >= datetime('now', '-10 minutes')
        ORDER BY creado_en DESC, rowid DESC LIMIT 1`,
    )
    .bind(personaId)
    .first<{ estado: string }>()
    // Si la base no responde, la persona recibe igual una respuesta: la de escribirlo.
    .catch(() => null);
  const estado = f?.estado ?? 'apagado';
  const frase = Object.hasOwn(RESPUESTA_AUDIO, estado)
    ? RESPUESTA_AUDIO[estado as keyof typeof RESPUESTA_AUDIO]
    : RESPUESTA_AUDIO.apagado;
  return frase[idioma];
}

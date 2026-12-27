/* eslint-disable security/detect-object-injection -- posiciones de bytes dentro del archivo, con límite */
/**
 * C-CAMILA-ESCUCHA (26 dic 2026, encargo de Richard, sección 4) — todos los países.
 *
 * Mira los BYTES de un audio antes de gastar nada en él: qué formato es de verdad (no lo que dice el
 * aviso), y cuánto dura cuando el propio archivo lo dice. La nota de voz de WhatsApp es OGG con Opus: su
 * duración sale de la última página del archivo, sin decodificar el sonido.
 */
export type FormatoAudio = 'ogg-opus' | 'ogg' | 'mp3' | 'mp4' | 'aac' | 'amr' | 'wav' | 'webm';

export type AudioMirado =
  | { ok: true; formato: FormatoAudio; duracionMs: number | null }
  | { ok: false; motivo: 'vacio' | 'formato' };

const ascii = (b: Uint8Array, desde: number, largo: number) =>
  String.fromCharCode(...b.subarray(desde, desde + largo));

/** Las muestras por segundo con las que Opus cuenta el tiempo dentro de OGG (siempre 48.000). */
const RELOJ_OPUS = 48_000;

function duracionOggOpus(b: Uint8Array): number | null {
  // Primera página: cabecera de 27 bytes + tabla de segmentos; después viene «OpusHead».
  const segmentos = b[26] ?? 0;
  const inicio = 27 + segmentos;
  if (ascii(b, inicio, 8) !== 'OpusHead') return null;
  const saltoInicial = (b[inicio + 10] ?? 0) | ((b[inicio + 11] ?? 0) << 8);
  // Última página: se busca «OggS» desde el final (una página mide como mucho ~65 KB).
  const limite = Math.max(0, b.length - 70_000);
  for (let i = b.length - 27; i >= limite; i--) {
    if (b[i] !== 0x4f || b[i + 1] !== 0x67 || b[i + 2] !== 0x67 || b[i + 3] !== 0x53) continue;
    const vista = new DataView(b.buffer, b.byteOffset + i + 6, 8);
    const granulo = vista.getBigUint64(0, true);
    // Todo en unos: en esa página no termina ningún paquete; se mira la anterior.
    if (granulo === 0xffff_ffff_ffff_ffffn) continue;
    const muestras = Number(granulo) - saltoInicial;
    if (!Number.isFinite(muestras) || muestras < 0) return null;
    return Math.round((muestras / RELOJ_OPUS) * 1000);
  }
  return null;
}

/** Qué audio es, por sus primeros bytes. Lo que no se reconoce no se manda a transcribir. */
export function mirarAudio(bytes: Uint8Array): AudioMirado {
  if (bytes.byteLength < 16) return { ok: false, motivo: 'vacio' };
  const cuatro = ascii(bytes, 0, 4);
  if (cuatro === 'OggS') {
    const duracionMs = duracionOggOpus(bytes);
    return duracionMs === null
      ? { ok: true, formato: 'ogg', duracionMs: null }
      : { ok: true, formato: 'ogg-opus', duracionMs };
  }
  if (ascii(bytes, 4, 4) === 'ftyp') return { ok: true, formato: 'mp4', duracionMs: null };
  if (cuatro === 'RIFF' && ascii(bytes, 8, 4) === 'WAVE')
    return { ok: true, formato: 'wav', duracionMs: null };
  if (ascii(bytes, 0, 5) === '#!AMR') return { ok: true, formato: 'amr', duracionMs: null };
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3)
    return { ok: true, formato: 'webm', duracionMs: null };
  if (ascii(bytes, 0, 3) === 'ID3') return { ok: true, formato: 'mp3', duracionMs: null };
  if (bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xf6) === 0xf0)
    return { ok: true, formato: 'aac', duracionMs: null };
  if (bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0)
    return { ok: true, formato: 'mp3', duracionMs: null };
  return { ok: false, motivo: 'formato' };
}

/** La extensión y el tipo con que el archivo viaja al transcriptor. */
export const ARCHIVO_DE: Record<FormatoAudio, { nombre: string; mime: string }> = {
  'ogg-opus': { nombre: 'audio.ogg', mime: 'audio/ogg' },
  ogg: { nombre: 'audio.ogg', mime: 'audio/ogg' },
  mp3: { nombre: 'audio.mp3', mime: 'audio/mpeg' },
  mp4: { nombre: 'audio.m4a', mime: 'audio/mp4' },
  aac: { nombre: 'audio.aac', mime: 'audio/aac' },
  amr: { nombre: 'audio.amr', mime: 'audio/amr' },
  wav: { nombre: 'audio.wav', mime: 'audio/wav' },
  webm: { nombre: 'audio.webm', mime: 'audio/webm' },
};

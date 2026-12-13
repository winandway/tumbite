import { type Idioma, TUTORIALES, VIDEO_TUTORIAL, tutorialPorId } from '@tumbite/compartido';

/**
 * C-TUTORIALES-VIDEO (13 dic 2026, Richard por Gerencia) — todos los países. Los videos del «Manual
 * de arranque»: vertical, livianos, con arranque rápido. Viven en el almacén del sitio
 * (`tutoriales/<tutorial>-<idioma>-<huella>.mp4`) y su ficha en `tutoriales_videos`.
 *
 * Reglas que no se tocan:
 *  - Solo se acepta un MP4 con video H.264 y el índice al comienzo («faststart»): así el teléfono
 *    empieza a verlo sin bajarlo entero, también con el internet de Venezuela.
 *  - Por encima de la meta (5 MB, 45 s, 480 de ancho) el panel AVISA; por encima del tope no se acepta.
 *  - Mirar no escribe: la lista de videos se lee una vez por minuto como mucho. Los contadores son una
 *    escritura al abrir y una al terminar, nunca por segundo visto.
 */

export type RevisionMp4 = {
  h264: boolean;
  /** El índice («moov») va antes que los datos («mdat»): empieza a verse sin bajarlo entero. */
  faststart: boolean;
  segundos: number;
  ancho: number;
  alto: number;
};

const en = (b: Uint8Array, i: number) => b.at(i) ?? 0;
const tipoCaja = (b: Uint8Array, i: number) =>
  String.fromCharCode(en(b, i), en(b, i + 1), en(b, i + 2), en(b, i + 3));
const u32 = (b: Uint8Array, i: number) =>
  ((en(b, i) << 24) >>> 0) + (en(b, i + 1) << 16) + (en(b, i + 2) << 8) + en(b, i + 3);
const u16 = (b: Uint8Array, i: number) => (en(b, i) << 8) + en(b, i + 1);

/** Busca un tipo de caja (4 letras) dentro de un tramo; devuelve dónde empieza su tipo, o -1. */
function buscar(b: Uint8Array, tipo: string, desde: number, hasta: number) {
  for (let i = desde; i + 4 <= hasta; i++) if (tipoCaja(b, i) === tipo) return i;
  return -1;
}

/**
 * Lee lo justo de un MP4 para saber si sirve: recorre las cajas de arriba (ftyp, moov, mdat…), saca la
 * duración de `mvhd` y el tamaño del video de su entrada H.264 (`avc1`). `null` = no es un MP4.
 */
export function revisarMp4(b: Uint8Array): RevisionMp4 | null {
  if (b.byteLength < 16 || tipoCaja(b, 4) !== 'ftyp') return null;
  let i = 0;
  let moov: { desde: number; hasta: number } | null = null;
  let posMoov = -1;
  let posMdat = -1;
  while (i + 8 <= b.byteLength) {
    let tam = u32(b, i);
    const tipo = tipoCaja(b, i + 4);
    let cabecera = 8;
    if (tam === 1) {
      if (i + 16 > b.byteLength) break;
      // Tamaño de 64 bits: los videos de este manual nunca pasan de 4 GB (la parte alta es 0).
      tam = u32(b, i + 12) + u32(b, i + 8) * 2 ** 32;
      cabecera = 16;
    } else if (tam === 0) tam = b.byteLength - i;
    if (tam < cabecera) return null;
    if (tipo === 'moov' && posMoov < 0) {
      posMoov = i;
      moov = { desde: i + cabecera, hasta: Math.min(b.byteLength, i + tam) };
    }
    if (tipo === 'mdat' && posMdat < 0) posMdat = i;
    i += tam;
  }
  if (!moov) return null;
  let segundos = 0;
  const mvhd = buscar(b, 'mvhd', moov.desde, moov.hasta);
  if (mvhd >= 0) {
    const v = en(b, mvhd + 4);
    const escala = v === 1 ? u32(b, mvhd + 4 + 4 + 16) : u32(b, mvhd + 4 + 4 + 8);
    const dur =
      v === 1
        ? u32(b, mvhd + 4 + 4 + 20) * 2 ** 32 + u32(b, mvhd + 4 + 4 + 24)
        : u32(b, mvhd + 4 + 4 + 12);
    if (escala > 0) segundos = Math.round(dur / escala);
  }
  let avc = buscar(b, 'avc1', moov.desde, moov.hasta);
  if (avc < 0) avc = buscar(b, 'avc3', moov.desde, moov.hasta);
  const ancho = avc >= 0 ? u16(b, avc + 28) : 0;
  const alto = avc >= 0 ? u16(b, avc + 30) : 0;
  return {
    h264: avc >= 0,
    faststart: posMdat < 0 || posMoov < posMdat,
    segundos,
    ancho,
    alto,
  };
}

/** Lo que se le dice al equipo del video que acaba de subir: avisos (se acepta) o un error (no). */
export function juzgarVideo(
  bytes: number,
  r: RevisionMp4 | null,
): { error: string | null; avisos: string[] } {
  const no = (error: string) => ({ error, avisos: [] });
  if (!r)
    return no('Ese archivo no es un video MP4. Expórtalo como MP4 (H.264) y vuelve a subirlo.');
  if (!r.h264)
    return no(
      'El video tiene que ser H.264 para que se vea en todos los teléfonos. Expórtalo así.',
    );
  if (!r.faststart)
    return no(
      'El video no tiene el arranque rápido (el índice al comienzo): el teléfono tendría que bajarlo entero antes de verlo. Expórtalo con «optimizar para web» o «faststart».',
    );
  if (bytes > VIDEO_TUTORIAL.maxBytes)
    return no(
      `El video pesa ${mb(bytes)}. El máximo es ${mb(VIDEO_TUTORIAL.maxBytes)}; la meta, menos de ${mb(VIDEO_TUTORIAL.metaBytes)}.`,
    );
  if (r.segundos > VIDEO_TUTORIAL.maxSegundos)
    return no(
      `El video dura ${r.segundos} segundos. Un tutorial dura como mucho ${VIDEO_TUTORIAL.maxSegundos}; la meta es de 30 a ${VIDEO_TUTORIAL.metaSegundos}.`,
    );
  const avisos: string[] = [];
  if (bytes > VIDEO_TUTORIAL.metaBytes)
    avisos.push(
      `Pesa ${mb(bytes)}: con internet lento tarda en cargar. La meta es menos de ${mb(VIDEO_TUTORIAL.metaBytes)}.`,
    );
  if (r.segundos > VIDEO_TUTORIAL.metaSegundos)
    avisos.push(`Dura ${r.segundos} segundos: la meta es de 30 a ${VIDEO_TUTORIAL.metaSegundos}.`);
  if (r.ancho > VIDEO_TUTORIAL.ancho)
    avisos.push(
      `Mide ${r.ancho} de ancho: con ${VIDEO_TUTORIAL.ancho} pesa menos y se ve igual en el teléfono.`,
    );
  if (r.ancho && r.alto && r.ancho >= r.alto)
    avisos.push('No es vertical: en el teléfono se verá con franjas negras arriba y abajo.');
  return { error: null, avisos };
}

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1).replace(/\.0$/, '')} MB`;

/** El nombre de un archivo de tutorial en el almacén (la huella cambia la dirección si cambia). */
export const ARCHIVO_TUTORIAL = /^[a-z0-9-]{1,80}-(?:es|en)-[0-9a-f]{8}\.(?:mp4|webp|jpg|png)$/;

export async function huella(bytes: Uint8Array) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return [...h.subarray(0, 4)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

// ───────────────────────────── Lectura con caché ─────────────────────────────

export type VideoGuardado = {
  tutorial: string;
  idioma: Idioma;
  archivo: string;
  portada: string;
  bytes: number;
  segundos: number;
  ancho: number;
  alto: number;
  subidoEn: string;
};

const CACHE_MS = 60_000;
let cache: { hasta: number; videos: VideoGuardado[] } | null = null;

export function olvidarCacheTutoriales() {
  cache = null;
}

/** Los videos subidos (todos los tutoriales e idiomas), con una lectura por minuto como mucho. */
export async function videosSubidos(db: D1Database, ahoraMs = Date.now()) {
  if (cache && cache.hasta > ahoraMs) return cache.videos;
  const { results } = await db
    .prepare(
      `SELECT tutorial, idioma, archivo, portada, bytes, segundos, ancho, alto, subido_en
       FROM tutoriales_videos LIMIT 200`,
    )
    .all<Record<string, unknown>>();
  const videos = results
    .filter((f) => tutorialPorId(String(f.tutorial)))
    .map((f): VideoGuardado => ({
      tutorial: String(f.tutorial),
      idioma: f.idioma === 'en' ? 'en' : 'es',
      archivo: String(f.archivo),
      portada: String(f.portada ?? ''),
      bytes: Number(f.bytes ?? 0),
      segundos: Number(f.segundos ?? 0),
      ancho: Number(f.ancho ?? 0),
      alto: Number(f.alto ?? 0),
      subidoEn: String(f.subido_en ?? ''),
    }));
  cache = { hasta: ahoraMs + CACHE_MS, videos };
  return videos;
}

/** «tutorial:idioma» de los que ya tienen video (para no mostrar un banner que abre un video vacío). */
export const conVideo = (l: VideoGuardado[]) => new Set(l.map((v) => `${v.tutorial}:${v.idioma}`));

export const direccionMedia = (archivo: string) => (archivo ? `/media/tutoriales/${archivo}` : '');

/** Lo que ve el público de un tutorial en un idioma. */
export function tutorialPublico(id: string, idioma: Idioma, videos: VideoGuardado[]) {
  const t = tutorialPorId(id);
  if (!t) return null;
  const v = videos.find((x) => x.tutorial === id && x.idioma === idioma) ?? null;
  return {
    id: t.id,
    app: t.app,
    titulo: idioma === 'en' ? t.titulo.en : t.titulo.es,
    boton: idioma === 'en' ? t.boton.en : t.boton.es,
    accion: t.accion,
    video: v
      ? {
          url: direccionMedia(v.archivo),
          portada: direccionMedia(v.portada),
          segundos: v.segundos,
        }
      : null,
  };
}

export const tutorialesDeApp = (app: string) => TUTORIALES.filter((t) => t.app === app);

/** El día (UTC) en que se cuenta una vista. */
export const diaDe = (ahoraMs: number) => new Date(ahoraMs).toISOString().slice(0, 10);

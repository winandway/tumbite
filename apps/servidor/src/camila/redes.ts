import {
  ETIQUETA_MARKETING,
  ETIQUETA_VIDEO,
  REDES_SOCIALES,
  type Idioma,
  VIDEOS_PUBLICADOS,
  type VideoPublicado,
  paginaDePieza,
  redesEnTexto,
  textoPieza,
  videoDeGuia,
  videosEnSuIdioma,
} from '@tumbite/compartido';

const SITIO = 'https://divoox.com';
const etiquetaVideo = (idioma: Idioma) => (idioma === 'en' ? ETIQUETA_VIDEO.en : ETIQUETA_VIDEO.es);
/** El enlace que Camila manda de una pieza: su YouTube; si no tiene, su página en Docs. */
const enlaceDe = (v: VideoPublicado, idioma: Idioma) =>
  v.enlaces.youtube ?? `${SITIO}${paginaDePieza(v, idioma)}`;
/** La sección pública «Marketing y tutoriales» (la fuente única que también lee Google). */
export const seccionMarketing = (idioma: Idioma) =>
  `${SITIO}${idioma === 'es' ? '/es' : ''}/docs/marketing`;

/**
 * C-CAMILA-REDES-VIDEOS (30 nov 2026, orden de Richard por Gerencia; caso: «¿cómo es el canal de
 * YouTube?» y Camila contestó en inglés que no había canal). Camila conoce las cuatro redes y los
 * videos publicados desde las MISMAS listas únicas de compartido (redesSociales.ts y
 * videosPublicados.ts): nada copiado aquí. Tres usos:
 *  - la pregunta por las redes, el canal o los videos se contesta desde el código, con los enlaces;
 *  - el modelo recibe la lista para recomendar el video que corresponde;
 *  - si la respuesta enlaza una guía que tiene video, el video va debajo.
 */

// Solo las redes y el canal: «¿hay un video de cómo pedir?» lo contesta la guía con su video debajo.
const PREGUNTA_REDES =
  /\b(youtube|you tube|instagram|tik ?tok|facebook|redes sociales|tus redes|sus redes|las redes|social media|socials|canal|channel)\b/i;

/** ¿Pregunta por las redes o el canal de Divoox? */
export function preguntaPorRedes(texto: string): boolean {
  return PREGUNTA_REDES.test(texto);
}

/** La respuesta a «¿tienen YouTube / redes / videos?», en el idioma del mensaje. */
export function respuestaDeRedes(idioma: Idioma): string {
  const en = idioma === 'en';
  // Cada red en su renglón tocable del chat (camilaChat.ts: LINEA_RED).
  const lineas = REDES_SOCIALES.map((r) => `${r.nombre} → ${r.url}`);
  const videos = videosEnSuIdioma(idioma).slice(0, 3);
  const partes = [
    en
      ? `Yes. Divoox is on ${redesEnTexto(idioma)}, where we post videos and news:`
      : `Sí. Divoox está en ${redesEnTexto(idioma)}, donde publicamos videos y novedades:`,
    lineas.join('\n'),
  ];
  if (videos.length)
    partes.push(
      [
        en ? 'Latest videos:' : 'Los videos más nuevos:',
        ...videos.map(
          (v) =>
            `«${textoPieza(v, idioma).titulo}»\n${etiquetaVideo(idioma)} ${enlaceDe(v, idioma)}`,
        ),
        `${idioma === 'en' ? ETIQUETA_MARKETING.en : ETIQUETA_MARKETING.es} ${seccionMarketing(idioma)}`,
      ].join('\n'),
    );
  partes.push(
    en
      ? 'Tell me what you want to do (order a ride, sign up as a driver…) and I’ll send you the video or guide for it.'
      : 'Cuéntame qué quieres hacer (pedir un viaje, registrarte como conductor…) y te mando el video o la guía que lo explica.',
  );
  return partes.join('\n\n');
}

/** Lo que el modelo recibe sobre las redes y los videos (DATO generado de las listas únicas). */
export function bloqueRedesYVideos(idioma: Idioma): string {
  const redes = REDES_SOCIALES.map((r) => `- ${r.nombre}: ${r.url}`).join('\n');
  const videos = videosEnSuIdioma(idioma)
    .map(
      (v) =>
        `- «${textoPieza(v, idioma).titulo}» (habla en ${v.idioma === 'en' ? 'inglés' : 'español'}; para: ${v.para.join(', ')}; de qué trata: ${textoPieza(v, idioma).resumen}) Enlace: ${enlaceDe(v, idioma)} · Ficha: ${SITIO}${paginaDePieza(v, idioma)}`,
    )
    .join('\n');
  return [
    `Redes oficiales de Divoox (Divoox SÍ tiene canal de YouTube):\n${redes}`,
    videos
      ? `Videos y tutoriales publicados (sección «Marketing y tutoriales», ${seccionMarketing(idioma)}). Si uno trata de lo que pregunta la persona, recomiéndalo con su enlace tal cual; si habla en otro idioma, dilo:\n${videos}`
      : 'Todavía no hay videos publicados: si preguntan, da las redes.',
  ].join('\n\n');
}

const GUIA_EN_RENGLON =
  /^(Ver la guía con capturas|See the guide with screenshots) → https:\/\/divoox\.com/;
const GUIA_EN_TEXTO = /https:\/\/divoox\.com(?:\/es)?\/docs\/([a-z-]+\/[a-z0-9-]+)/g;

/**
 * Si la respuesta enlaza una guía de Docs que tiene video en ese idioma, el video va justo ANTES de
 * los enlaces de las guías (C-CAMILA-ENLACE-GUIA: la guía sigue siendo lo último). Una sola vez, y
 * nunca repetido si el modelo ya lo puso.
 */
export function conVideoRecomendado(
  respuesta: string,
  idioma: Idioma,
  /** C-VIDEO-CIUDAD: la zona de la persona y lo que escribió (el video de una ciudad, solo para ella). */
  quien?: { zona?: string | null; texto?: string },
): string {
  for (const m of respuesta.matchAll(GUIA_EN_TEXTO)) {
    const v = m[1] ? videoDeGuia(m[1], quien) : null;
    if (!v) continue;
    const enlace = enlaceDe(v, idioma);
    if (respuesta.includes(enlace)) return respuesta;
    const nota = v.idioma !== idioma ? (idioma === 'en' ? ' (in Spanish)' : ' (en inglés)') : '';
    const video = `${idioma === 'en' ? 'There is also a video' : 'También tienes el video'}: «${textoPieza(v, idioma).titulo}»${nota}.\n${etiquetaVideo(idioma)} ${enlace}`;
    const renglones = respuesta.split('\n');
    const primero = renglones.findIndex((r) => GUIA_EN_RENGLON.test(r));
    if (primero < 0) return `${respuesta}\n\n${video}`;
    const antes = renglones.slice(0, primero).join('\n').trimEnd();
    return `${antes ? `${antes}\n\n` : ''}${video}\n\n${renglones.slice(primero).join('\n')}`;
  }
  return respuesta;
}

/** Para las pruebas: todos los enlaces de YouTube del catálogo. */
export const enlacesYoutube = () => VIDEOS_PUBLICADOS.flatMap((v) => v.enlaces.youtube ?? []);

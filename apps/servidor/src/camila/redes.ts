import {
  ETIQUETA_VIDEO,
  REDES_SOCIALES,
  type Idioma,
  VIDEOS_PUBLICADOS,
  redesEnTexto,
  videoDeGuia,
  videosEnSuIdioma,
} from '@tumbite/compartido';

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
            `«${v.titulo}»\n${idioma === 'en' ? ETIQUETA_VIDEO.en : ETIQUETA_VIDEO.es} ${v.enlaces.youtube}`,
        ),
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
        `- «${v.titulo}» (para: ${v.para.join(', ')}; trata de: ${v.tema}) YouTube: ${v.enlaces.youtube}`,
    )
    .join('\n');
  return [
    `Redes oficiales de Divoox (Divoox SÍ tiene canal de YouTube):\n${redes}`,
    videos
      ? `Videos publicados que puedes recomendar en este idioma (si uno trata de lo que pregunta la persona, recomiéndalo con su enlace de YouTube tal cual):\n${videos}`
      : 'En este idioma todavía no hay videos publicados: si preguntan, da las redes.',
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
export function conVideoRecomendado(respuesta: string, idioma: Idioma): string {
  for (const m of respuesta.matchAll(GUIA_EN_TEXTO)) {
    const v = m[1] ? videoDeGuia(m[1], idioma) : null;
    if (!v) continue;
    if (respuesta.includes(v.enlaces.youtube)) return respuesta;
    const video = `${idioma === 'en' ? 'There is also a video' : 'También tienes el video'}: «${v.titulo}».\n${idioma === 'en' ? ETIQUETA_VIDEO.en : ETIQUETA_VIDEO.es} ${v.enlaces.youtube}`;
    const renglones = respuesta.split('\n');
    const primero = renglones.findIndex((r) => GUIA_EN_RENGLON.test(r));
    if (primero < 0) return `${respuesta}\n\n${video}`;
    const antes = renglones.slice(0, primero).join('\n').trimEnd();
    return `${antes ? `${antes}\n\n` : ''}${video}\n\n${renglones.slice(primero).join('\n')}`;
  }
  return respuesta;
}

/** Para las pruebas: todos los enlaces de YouTube del catálogo. */
export const enlacesYoutube = () => VIDEOS_PUBLICADOS.map((v) => v.enlaces.youtube);

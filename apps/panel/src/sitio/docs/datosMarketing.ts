import {
  type Idioma,
  VIDEOS_PUBLICADOS,
  type VideoPublicado,
  miniaturaDe,
  paginaDePieza,
  redesDePieza,
  textoPieza,
} from '@tumbite/compartido';
import { duracionIso } from './videos';

/**
 * C-MARKETING-TUTORIALES: los datos estructurados de cada pieza de «Marketing y tutoriales», para que
 * Google y los buscadores de IA la lean como lo que es: un video (VideoObject), un tutorial (HowTo con
 * su video), un pódcast (PodcastEpisode) o una reunión (Event). Salen de videosPublicados.ts.
 */
export const RUTAS_MARKETING = [
  '/docs/marketing',
  ...VIDEOS_PUBLICADOS.map((v) => `/docs/marketing/${v.id}`),
];

export function datosDePieza(v: VideoPublicado, idioma: Idioma, dominio: string) {
  const x = textoPieza(v, idioma);
  const url = `${dominio}${paginaDePieza(v, idioma)}`;
  const miniatura = miniaturaDe(v);
  const redes = redesDePieza(v).map((r) => r.url);
  const editor = { '@type': 'Organization', name: 'Divoox', url: `${dominio}/` };
  const video = {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    name: x.titulo,
    description: x.resumen,
    uploadDate: `${v.fecha}T12:00:00Z`,
    duration: duracionIso(v.segundos),
    inLanguage: v.idioma,
    url,
    ...(miniatura ? { thumbnailUrl: [miniatura] } : {}),
    ...(v.enlaces.youtube ? { embedUrl: v.enlaces.youtube } : {}),
    sameAs: redes,
    transcript: v.dice.join(' '),
    publisher: editor,
  };
  if (v.tipo === 'tutorial')
    return {
      '@context': 'https://schema.org',
      '@type': 'HowTo',
      name: x.titulo,
      description: x.resumen,
      inLanguage: idioma,
      url,
      video,
      step: v.dice.map((p, i) => ({ '@type': 'HowToStep', position: i + 1, text: p })),
      publisher: editor,
    };
  if (v.tipo === 'podcast')
    return {
      '@context': 'https://schema.org',
      '@type': 'PodcastEpisode',
      name: x.titulo,
      description: x.resumen,
      datePublished: v.fecha,
      inLanguage: v.idioma,
      url,
      sameAs: redes,
      timeRequired: duracionIso(v.segundos),
      publisher: editor,
    };
  if (v.tipo === 'reunion')
    return {
      '@context': 'https://schema.org',
      '@type': 'Event',
      name: x.titulo,
      description: x.resumen,
      startDate: v.fecha,
      eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode',
      eventStatus: 'https://schema.org/EventScheduled',
      location: { '@type': 'VirtualLocation', url: redes[0] ?? url },
      organizer: editor,
      inLanguage: v.idioma,
    };
  return video;
}

/** Los datos de una dirección de la sección: la lista (ItemList) o la pieza. */
export function datosMarketing(ruta: string, idioma: Idioma, dominio: string) {
  if (ruta === '/docs/marketing')
    return [
      {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name:
          idioma === 'en' ? 'Divoox marketing and tutorials' : 'Marketing y tutoriales de Divoox',
        itemListElement: VIDEOS_PUBLICADOS.map((v, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          url: `${dominio}${paginaDePieza(v, idioma)}`,
          name: textoPieza(v, idioma).titulo,
        })),
      },
    ];
  const m = /^\/docs\/marketing\/([a-z0-9-]+)$/.exec(ruta);
  const v = m ? VIDEOS_PUBLICADOS.find((p) => p.id === m[1]) : undefined;
  return v ? [datosDePieza(v, idioma, dominio)] : [];
}

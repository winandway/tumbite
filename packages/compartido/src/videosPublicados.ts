import type { Idioma } from './idiomas';
import { REDES_SOCIALES } from './redesSociales';

/**
 * C-CATALOGO-VIDEOS (30 nov 2026, orden de Richard por Gerencia): los videos de Divoox YA publicados
 * en las redes, en UNA sola lista. La leen Camila (para recomendar el video que corresponde a lo que
 * preguntan), Docs (cada guía muestra su video) y la franja «Mira nuestros videos» de la portada.
 *
 * CÓMO SE AGREGA UN VIDEO NUEVO (lo hace la sesión de Metricool en cada publicación):
 *  1. Publicarlo y comprobar sin sesión que las cuatro direcciones abren.
 *  2. Agregar una entrada ARRIBA de la lista (la más nueva primero) con: `id` fijo en inglés, `fecha`
 *     de publicación, `titulo` en el idioma del video, `para` (quién lo debe ver), `tema` en una línea,
 *     `guia` (la guía de Docs que explica lo mismo, «seccion/guia», o null) y `enlaces` (las cuatro
 *     redes; `youtube` es obligatorio: es el que Camila manda primero).
 *  3. `npm run verify` (la prueba `videosPublicados.test.ts` revisa dominios, guías y que no se repita
 *     nada) y publicar. Camila, Docs y la portada lo toman solos.
 * Nada de direcciones de videos escritas en otro lugar.
 */
export type ParaQuien = 'cliente' | 'conductor' | 'negocio' | 'gerente';

export type VideoPublicado = {
  id: string;
  /** AAAA-MM-DD */
  fecha: string;
  /** El idioma en que habla el video: Camila solo lo recomienda en ese idioma. */
  idioma: Idioma;
  titulo: string;
  para: readonly ParaQuien[];
  /** De qué trata, en una línea (la ve Camila para decidir si lo recomienda). */
  tema: string;
  /** La guía de Docs que explica lo mismo paso a paso («seccion/guia»), o null. */
  guia: string | null;
  enlaces: { youtube: string; facebook?: string; instagram?: string; tiktok?: string };
};

export const VIDEOS_PUBLICADOS: readonly VideoPublicado[] = [
  {
    id: 'forgot-something-send-it',
    fecha: '2026-11-30',
    idioma: 'es',
    titulo: '¿Se te quedó algo? Envíos en moto con Divoox',
    para: ['cliente'],
    tema: 'Enviar un paquete o algo que se te quedó, en moto, por la ciudad.',
    guia: 'ordering/send-package',
    enlaces: {
      youtube: 'https://www.youtube.com/shorts/gEYR3nWnAGs',
      facebook: 'https://www.facebook.com/reel/1718104076578469',
      instagram: 'https://www.instagram.com/reel/DgWotDuuVlB/',
      tiktok: 'https://www.tiktok.com/@divooxapp/video/7713829470141943070',
    },
  },
  {
    id: 'ride-with-peace-of-mind',
    fecha: '2026-11-30',
    idioma: 'es',
    titulo: 'Sabes quién te busca: viaja tranquilo con Divoox',
    para: ['cliente'],
    tema: 'La seguridad del viaje: ves quién te busca antes de subirte.',
    guia: 'ordering/ride-seguridad',
    enlaces: {
      youtube: 'https://www.youtube.com/shorts/K7aOIMcW-OU',
      facebook: 'https://www.facebook.com/reel/1621024100043935',
      instagram: 'https://www.instagram.com/reel/DgWotFxOs-_/',
      tiktok: 'https://www.tiktok.com/@divooxapp/video/7713829365389266206',
    },
  },
  {
    id: 'no-more-haggling',
    fecha: '2026-11-30',
    idioma: 'es',
    titulo: 'Se acabó el regateo: precio fijo antes de pedir',
    para: ['cliente'],
    tema: 'El precio del viaje se ve antes de pedirlo, sin regatear.',
    guia: 'ordering/local-fixed-price',
    enlaces: {
      youtube: 'https://www.youtube.com/shorts/EwCwElltvi0',
      facebook: 'https://www.facebook.com/reel/1465730836629652',
      instagram: 'https://www.instagram.com/reel/DgWokn4KPXt/',
      tiktok: 'https://www.tiktok.com/@divooxapp/video/7713829159490931998',
    },
  },
  {
    id: 'first-ride-gift',
    fecha: '2026-11-30',
    idioma: 'es',
    titulo: 'Regalo para tu primer viaje en Divoox',
    para: ['cliente'],
    tema: 'Cómo pedir tu primer viaje en moto con la app de Divoox y su regalo de bienvenida.',
    guia: 'ordering/ride-moto',
    enlaces: {
      youtube: 'https://www.youtube.com/shorts/G3A3HVCeaNM',
      facebook: 'https://www.facebook.com/reel/1820965535841004',
      instagram: 'https://www.instagram.com/reel/DgWo0_blpu1/',
      tiktok: 'https://www.tiktok.com/@divooxapp/video/7713829546558033183',
    },
  },
  {
    id: 'hola-guayana-zone-team',
    fecha: '2026-11-29',
    idioma: 'es',
    titulo: 'Llega Divoox a Ciudad Guayana: únete al equipo del Gerente de Zona',
    para: ['conductor', 'gerente'],
    tema: 'Cómo registrarte como conductor de Divoox y unirte al equipo de tu Gerente de Zona.',
    guia: 'drivers/drive-moto-alta',
    enlaces: {
      youtube: 'https://www.youtube.com/shorts/wsJrYz4BHS8',
      facebook: 'https://www.facebook.com/reel/1157435553319225',
      instagram: 'https://www.instagram.com/reel/DgWa5VFBM0R/',
      tiktok: 'https://www.tiktok.com/@divooxapp/video/7713798563137948942',
    },
  },
];

/** Los videos que habla un idioma, del más nuevo al más viejo. */
export const videosEnSuIdioma = (idioma: Idioma) =>
  VIDEOS_PUBLICADOS.filter((v) => v.idioma === idioma);

/** El video que explica una guía de Docs («seccion/guia»), si lo hay en ese idioma. */
export const videoDeGuia = (guia: string, idioma: Idioma) =>
  VIDEOS_PUBLICADOS.find((v) => v.guia === guia && v.idioma === idioma) ?? null;

/** Los nombres de las redes en una línea, para un texto: «Facebook, Instagram, TikTok y YouTube». */
export const redesEnTexto = (idioma: Idioma) => {
  const n = REDES_SOCIALES.map((r) => r.nombre);
  return `${n.slice(0, -1).join(', ')} ${idioma === 'en' ? 'and' : 'y'} ${n.at(-1) ?? ''}`;
};

import { bonoBienvenidaVigente } from './finBono';
import type { Idioma } from './idiomas';
import { REDES_SOCIALES } from './redesSociales';

/**
 * C-CATALOGO-VIDEOS / C-MARKETING-TUTORIALES (30 nov 2026, orden de Richard por Gerencia: «lo más
 * importante es mantener SIEMPRE al día la información de la empresa»). La lista ÚNICA de piezas
 * publicadas (videos, tutoriales, pódcasts y reuniones). De aquí salen, sin copias:
 *  - la sección pública de Docs «Marketing y tutoriales» (/docs/marketing y una página por pieza, con
 *    sus datos estructurados y en el mapa del sitio), que leen Google y cualquier IA;
 *  - lo que Camila recomienda (el video que corresponde a lo que preguntan);
 *  - la franja «Mira nuestros videos» de la portada y el video de cada guía de Docs.
 *
 * CÓMO SE AGREGA UNA PIEZA NUEVA (lo hace la sesión de Metricool en CADA publicación; guía completa en
 * docs/COMO-AGREGAR-UN-VIDEO.md):
 *  1. Publicarla y comprobar sin sesión que cada enlace abre.
 *  2. Copiar una entrada de abajo y ponerla ARRIBA (la más nueva primero): `id` fijo en inglés y en
 *     minúsculas con guiones (es su dirección, no se cambia nunca), `fecha`, `tipo`, `idioma` (el que
 *     habla la pieza), `para`, `guia` (la guía de Docs que explica lo mismo, o null), `segundos`, el
 *     título y el resumen en español Y en inglés, `dice` (lo que dice, en párrafos, en su idioma) y los
 *     `enlaces` de cada red donde salió (`youtube` es obligatorio en un video: es el que Camila manda).
 *  3. `npx vitest run apps/servidor/src/camila/videosPublicados.test.ts` (revisa dominios, guías, que
 *     nada se repita y el orden) y publicar. Docs, Camila, el mapa del sitio y la portada lo toman solos.
 * Nada de direcciones de piezas escritas en otro lugar.
 */
export type ParaQuien = 'cliente' | 'conductor' | 'negocio' | 'gerente';
export type TipoPieza = 'video' | 'tutorial' | 'podcast' | 'reunion';
export type TextoPieza = { titulo: string; resumen: string };

export type VideoPublicado = {
  /** Fijo, en inglés: es su dirección (/docs/marketing/<id>). */
  id: string;
  /** AAAA-MM-DD */
  fecha: string;
  tipo: TipoPieza;
  /** El idioma en que habla la pieza. */
  idioma: Idioma;
  para: readonly ParaQuien[];
  /** La guía de Docs que explica lo mismo paso a paso («seccion/guia»), o null. */
  guia: string | null;
  /** Cuánto dura, en segundos. */
  segundos: number;
  es: TextoPieza;
  en: TextoPieza;
  /** Lo que dice la pieza, en párrafos, en el idioma en que habla. */
  dice: readonly string[];
  enlaces: { youtube?: string; facebook?: string; instagram?: string; tiktok?: string };
  /**
   * C-VIDEO-CIUDAD (2 dic 2026, Gerencia): si la pieza es de UNA ciudad (su lanzamiento, su Gerente de
   * Zona), su zona y los nombres con que la gente la nombra. Solo se ofrece a quien es de esa zona o
   * pregunta por ella; a los demás, el video general de la misma guía.
   */
  ciudad?: { zona: string; nombres: readonly string[] };
  /**
   * C-FIN-BONO-12DIC: la pieza promete el regalo de bienvenida. Desde el fin del regalo (12 dic 2026,
   * 00:00 de Venezuela) la web y Camila ya no la ofrecen (`videosVigentes`).
   */
  anunciaBono?: boolean;
};

export const VIDEOS_PUBLICADOS: readonly VideoPublicado[] = [
  {
    id: 'guayana-how-a-divoox-rider-works',
    ciudad: { zona: 'VE-BOL-GUAYANA', nombres: ['Guayana', 'Puerto Ordaz', 'San Félix'] },
    fecha: '2026-12-06',
    tipo: 'video',
    idioma: 'es',
    para: ['cliente', 'conductor'],
    guia: 'ordering/ride-moto',
    segundos: 19,
    es: {
      titulo: 'Así trabaja un motorizado de Divoox',
      resumen:
        'Un motorizado real de Divoox, con su uniforme y su moto, trabajando en la calle. Las carreras llegan por la app y el pago está claro antes de aceptar.',
    },
    en: {
      titulo: 'How a Divoox rider works in Ciudad Guayana',
      resumen:
        'A real Divoox rider, in uniform and on his bike, working the streets. Rides come through the app and the fare is clear before accepting. The video is in Spanish.',
    },
    dice: [
      'Así trabaja un motorizado de Divoox en Ciudad Guayana, con su uniforme y su moto.',
      'Las carreras le llegan por la app y ve lo que va a ganar antes de aceptar.',
    ],
    enlaces: {
      youtube: 'https://www.youtube.com/shorts/1lV8JDUWR9Q',
      facebook: 'https://www.facebook.com/reel/1629091761746951',
      instagram: 'https://www.instagram.com/reel/DgnW_pvqS7o/',
      tiktok: 'https://www.tiktok.com/@divooxapp/video/7716239213179522335',
    },
  },
  {
    id: 'guayana-order-a-ride-in-four-steps',
    ciudad: { zona: 'VE-BOL-GUAYANA', nombres: ['Guayana', 'Puerto Ordaz', 'San Félix'] },
    fecha: '2026-12-06',
    tipo: 'tutorial',
    idioma: 'es',
    para: ['cliente'],
    guia: 'ordering/ride-moto',
    segundos: 53,
    es: {
      titulo: 'Cómo pedir tu carrera en Divoox, en cuatro pasos',
      resumen:
        'Descargas la app, creas tu cuenta, dices a dónde vas y ves el precio, y confirmas. También nombra Divoox Driver para quien tiene moto o carro y Divoox Merchant para los negocios.',
    },
    en: {
      titulo: 'How to order a ride in Divoox, in four steps',
      resumen:
        'Download the app, create your account, say where you are going and see the price, then confirm. It also mentions Divoox Driver for people with a motorbike or car, and Divoox Merchant for businesses. The video is in Spanish.',
    },
    dice: [
      'Paso uno: descargas la app Divoox.',
      'Paso dos: creas tu cuenta.',
      'Paso tres: dices a dónde vas y ves el precio antes de pedir.',
      'Paso cuatro: confirmas, y tu carrera va en camino.',
      'Si tienes moto o carro, trabaja con Divoox Driver. Si tienes un negocio, véndelo con Divoox Merchant.',
    ],
    enlaces: {
      youtube: 'https://www.youtube.com/shorts/sAJ_MOsbrNk',
      facebook: 'https://www.facebook.com/reel/29279863785038376',
      instagram: 'https://www.instagram.com/reel/DgnB07QhTSV/',
      tiktok: 'https://www.tiktok.com/@divooxapp/video/7716191751433669919',
    },
  },
  {
    id: 'guayana-order-your-ride-now',
    ciudad: { zona: 'VE-BOL-GUAYANA', nombres: ['Guayana', 'Puerto Ordaz', 'San Félix'] },
    fecha: '2026-12-05',
    tipo: 'video',
    idioma: 'es',
    para: ['cliente'],
    guia: 'ordering/ride-moto',
    segundos: 19,
    es: {
      titulo: 'Ya puedes pedir tu carrera en Divoox',
      resumen:
        'Los motorizados de Divoox ya están listos en la calle; descargas la app y pides tu carrera ahora mismo.',
    },
    en: {
      titulo: 'You can now order your ride in Divoox',
      resumen:
        'Divoox riders are already on the street; download the app and order your ride right now. The video is in Spanish.',
    },
    dice: [
      'Los motorizados de Divoox ya están listos en la calle de Ciudad Guayana.',
      'Descarga la app y pide tu carrera ahora mismo.',
    ],
    enlaces: {
      youtube: 'https://www.youtube.com/shorts/L4J6kNaCU-s',
      facebook: 'https://www.facebook.com/reel/1177650248096218',
      instagram: 'https://www.instagram.com/reel/DgkyJ4-J8sE/',
      tiktok: 'https://www.tiktok.com/@divooxapp/video/7715868324504014093',
    },
  },
  {
    id: 'guayana-why-not-your-usual-rider',
    ciudad: { zona: 'VE-BOL-GUAYANA', nombres: ['Guayana', 'Puerto Ordaz', 'San Félix'] },
    fecha: '2026-12-04',
    tipo: 'video',
    idioma: 'es',
    para: ['cliente'],
    guia: 'ordering/ride-moto',
    segundos: 39,
    es: {
      titulo: '¿Por qué a veces no te toca tu moto de siempre?',
      resumen:
        'La app busca al motorizado más cercano y libre. No es un rechazo: si tu moto de siempre no toma la carrera, no canceles y espera, que la app ya está buscando.',
    },
    en: {
      titulo: 'Why you don’t always get your usual rider',
      resumen:
        'The app looks for the nearest available rider. It is not a rejection: if your usual rider does not take the trip, don’t cancel; wait, the app is already searching. The video is in Spanish.',
    },
    dice: [
      '¿Por qué a veces no te toca tu moto de siempre? La app busca al motorizado más cercano y libre.',
      'No es un rechazo. Si tu moto de siempre no toma la carrera, no canceles: espera, que la app ya está buscando.',
    ],
    enlaces: {
      youtube: 'https://www.youtube.com/shorts/QMzu-Ux_MdQ',
      facebook: 'https://www.facebook.com/reel/1852987445811345',
      instagram: 'https://www.instagram.com/reel/DgiN3uShO-y/',
      tiktok: 'https://www.tiktok.com/@divooxapp/video/7715497029937466655',
    },
  },
  {
    id: 'tucani-first-ride-gift',
    anunciaBono: true,
    ciudad: { zona: 'VE-MER-TUCANI', nombres: ['Tucaní'] },
    fecha: '2026-12-02',
    tipo: 'video',
    idioma: 'es',
    para: ['cliente'],
    guia: 'ordering/ride-moto',
    segundos: 27,
    es: {
      titulo: '5 $ de regalo para tu primer viaje en Tucaní',
      resumen:
        'Divoox llega a Tucaní el 12 de diciembre. Pides tu moto o tu carro desde el teléfono y ves el precio fijo antes de pedir. Al crear tu cuenta recibes 5 $ para tu primer viaje o envío.',
    },
    en: {
      titulo: '$5 gift for your first ride in Tucaní',
      resumen:
        'Divoox arrives in Tucaní on December 12. Order a motorbike or a car from your phone and see the fixed price before you book. Create your account and get $5 for your first ride or delivery. The video is in Spanish.',
    },
    dice: [
      'Divoox llega a Tucaní el 12 de diciembre.',
      'Pides tu moto o tu carro desde el teléfono y ves el precio fijo antes de pedir.',
      'Al crear tu cuenta recibes 5 $ para tu primer viaje o envío. Descárgala hoy en Google Play.',
    ],
    enlaces: {
      youtube: 'https://www.youtube.com/shorts/CszqeQLFHmU',
      facebook: 'https://www.facebook.com/reel/2098257367541545',
      instagram: 'https://www.instagram.com/reel/DgbzGYoMfyK/',
      tiktok: 'https://www.tiktok.com/@divooxapp/video/7714574297246747934',
    },
  },
  {
    id: 'tucani-motorbike-deliveries',
    anunciaBono: true,
    ciudad: { zona: 'VE-MER-TUCANI', nombres: ['Tucaní'] },
    fecha: '2026-12-02',
    tipo: 'video',
    idioma: 'es',
    para: ['cliente'],
    guia: 'ordering/send-package',
    segundos: 25,
    es: {
      titulo: 'Envíos en moto en Tucaní con Divoox',
      resumen:
        'Pides tu envío desde la app, ves el precio y lo sigues en vivo; quien recibe tiene un PIN de entrega. Al crear la cuenta recibes 5 $ para tu primer viaje o envío.',
    },
    en: {
      titulo: 'Motorbike deliveries in Tucaní with Divoox',
      resumen:
        'Order your delivery in the app, see the price and track it live; the recipient gets a delivery PIN. Create your account and get $5 for your first ride or delivery. The video is in Spanish.',
    },
    dice: [
      '¿Tienes que mandar algo en Tucaní? Te lo llevamos en moto.',
      'Pides tu envío desde la app, ves el precio y lo sigues en vivo. Quien recibe tiene un PIN de entrega.',
      'Al crear tu cuenta recibes 5 $ para tu primer viaje o envío.',
    ],
    enlaces: {
      youtube: 'https://www.youtube.com/shorts/9p3ReOyf-Os',
      facebook: 'https://www.facebook.com/reel/1939146300832385',
      instagram: 'https://www.instagram.com/reel/Dgbywh8BhA1/',
      tiktok: 'https://www.tiktok.com/@divooxapp/video/7714573195835084063',
    },
  },
  {
    id: 'tucani-join-heriberto-team',
    ciudad: { zona: 'VE-MER-TUCANI', nombres: ['Tucaní'] },
    fecha: '2026-12-02',
    tipo: 'video',
    idioma: 'es',
    para: ['conductor'],
    guia: 'drivers/invite-drivers-and-teams',
    segundos: 34,
    es: {
      titulo: '¿Tienes moto en Tucaní? Únete al equipo de Heriberto',
      resumen:
        'Divoox suma Motodrivers para el lanzamiento del 12 de diciembre. Las carreras te llegan cuando estás cerca del cliente y tú decides cuáles tomas. Te unes al equipo de Heriberto Montes creando tu cuenta en Divoox Driver con el código EQUIPOKHX.',
    },
    en: {
      titulo: 'Got a motorbike in Tucaní? Join Heriberto’s team',
      resumen:
        'Divoox is adding Motodrivers for the December 12 launch. Rides reach you when you are near the customer, and you choose which ones to take. Join Heriberto Montes’ team by creating your Divoox Driver account with code EQUIPOKHX. The video is in Spanish.',
    },
    dice: [
      '¿Tienes moto en Tucaní? Divoox suma Motodrivers para el lanzamiento del 12 de diciembre.',
      'Las carreras te llegan cuando estás cerca del cliente y tú decides cuáles tomas.',
      'Únete al equipo de Heriberto Montes: crea tu cuenta en Divoox Driver con el código EQUIPOKHX.',
    ],
    enlaces: {
      youtube: 'https://www.youtube.com/shorts/E4vLRlN8lLY',
      facebook: 'https://www.facebook.com/reel/3076448419360267',
      instagram: 'https://www.instagram.com/reel/DgbzPh_PZrq/',
      tiktok: 'https://www.tiktok.com/@divooxapp/video/7714573739001744671',
    },
  },
  {
    id: 'tucani-heriberto-is-looking-for-you',
    ciudad: { zona: 'VE-MER-TUCANI', nombres: ['Tucaní'] },
    fecha: '2026-12-02',
    tipo: 'video',
    idioma: 'es',
    para: ['conductor'],
    guia: 'drivers/invite-drivers-and-teams',
    segundos: 28,
    es: {
      titulo: 'Motodriver de Tucaní: Heriberto te está buscando',
      resumen:
        'Heriberto Montes, Gerente de Zona de Divoox, suma conductores a su equipo en Tucaní, Tucanizón, Nueva Bolivia, Caja Seca y Caño Zancudo. Te registras en Divoox Driver con su código EQUIPOKHX, ves cada carrera antes de aceptarla y decides cuáles tomas.',
    },
    en: {
      titulo: 'Tucaní Motodrivers: Heriberto is looking for you',
      resumen:
        'Heriberto Montes, Divoox Zone Manager, is adding drivers to his team in Tucaní, Tucanizón, Nueva Bolivia, Caja Seca and Caño Zancudo. Sign up in Divoox Driver with his code EQUIPOKHX, see each ride before accepting it, and choose which ones to take. The video is in Spanish.',
    },
    dice: [
      'Motodriver de Tucaní, Tucanizón, Nueva Bolivia, Caja Seca o Caño Zancudo: Heriberto Montes te está buscando para su equipo.',
      'Te registras en Divoox Driver con su código EQUIPOKHX, ves cada carrera antes de aceptarla y decides cuáles tomas.',
    ],
    enlaces: {
      youtube: 'https://www.youtube.com/shorts/_BQNjiJ29ds',
      facebook: 'https://www.facebook.com/reel/1820516075942781',
      instagram: 'https://www.instagram.com/reel/DgbysZ6T6pS/',
      tiktok: 'https://www.tiktok.com/@divooxapp/video/7714572789239368991',
    },
  },
  {
    id: 'guayana-taxi-join-yuswaldo-team',
    ciudad: { zona: 'VE-BOL-GUAYANA', nombres: ['Guayana', 'Puerto Ordaz', 'San Félix'] },
    fecha: '2026-11-30',
    tipo: 'video',
    idioma: 'es',
    para: ['conductor'],
    guia: 'drivers/invite-drivers-and-teams',
    segundos: 34,
    es: {
      titulo: '¿Taxi o mototaxi en Guayana? Únete al equipo de Yuswaldo',
      resumen:
        'Yuswaldo Silva, Gerente de Zona de Divoox en Puerto Ordaz y San Félix, invita a quienes tienen o trabajan en una línea de taxi o mototaxi a unirse a su equipo antes del lanzamiento del 12 de diciembre.',
    },
    en: {
      titulo: 'Taxi or moto-taxi in Guayana? Join Yuswaldo’s team',
      resumen:
        'Yuswaldo Silva, Divoox Zone Manager in Puerto Ordaz and San Félix, invites people who own or work in a taxi or moto-taxi line to join his team before the December 12 launch. The video is in Spanish.',
    },
    dice: [
      '¿Tienes o trabajas en una línea de taxi o mototaxi en Puerto Ordaz o San Félix? Únete a mi equipo en Divoox antes del lanzamiento del 12 de diciembre.',
      'Descarga Divoox Driver, crea tu cuenta y escribe mi código de equipo, EQUIPOYBH, en «Código de invitación». También puedes escanear mi QR.',
    ],
    enlaces: {
      youtube: 'https://www.youtube.com/shorts/Q7qSvafBc8A',
      facebook: 'https://www.facebook.com/reel/1361965405939444',
      instagram: 'https://www.instagram.com/reel/DgZBfSsymiH/',
      tiktok: 'https://www.tiktok.com/@divooxapp/video/7714173599799627038',
    },
  },
  {
    id: 'forgot-something-send-it',
    anunciaBono: true,
    fecha: '2026-11-30',
    tipo: 'video',
    idioma: 'es',
    para: ['cliente'],
    guia: 'ordering/send-package',
    segundos: 21,
    es: {
      titulo: '¿Se te quedó algo? Envíos en moto con Divoox',
      resumen:
        'Se te quedaron las llaves o tienes que mandar un paquete: con Divoox lo pides desde la app y un conductor lo lleva en moto por la ciudad, con un PIN para entregarlo a la persona correcta.',
    },
    en: {
      titulo: 'Forgot something? Motorbike deliveries with Divoox',
      resumen:
        'Left your keys behind or need to send a package? Order it in the Divoox app and a driver takes it across the city by motorbike, with a PIN so it reaches the right person. The video is in Spanish.',
    },
    dice: [
      '¿Se te quedó algo? Te lo llevamos en moto.',
      'Pides el envío desde la app de Divoox, ves el precio antes de pedir y lo sigues en el mapa hasta que llega. Se entrega con un PIN.',
      'Descarga Divoox, crea tu cuenta y recibe tu regalo de bienvenida para tu primer viaje.',
    ],
    enlaces: {
      youtube: 'https://www.youtube.com/shorts/gEYR3nWnAGs',
      facebook: 'https://www.facebook.com/reel/1718104076578469',
      instagram: 'https://www.instagram.com/reel/DgWotDuuVlB/',
      tiktok: 'https://www.tiktok.com/@divooxapp/video/7713829470141943070',
    },
  },
  {
    id: 'ride-with-peace-of-mind',
    anunciaBono: true,
    fecha: '2026-11-30',
    tipo: 'video',
    idioma: 'es',
    para: ['cliente'],
    guia: 'ordering/ride-seguridad',
    segundos: 21,
    es: {
      titulo: 'Sabes quién te busca: viaja tranquilo con Divoox',
      resumen:
        'Antes de subirte ves el nombre del conductor, su moto, la placa y el mapa en vivo, y el viaje empieza con tu código. Así sabes que te subes con la persona correcta.',
    },
    en: {
      titulo: 'Know who is picking you up: ride with peace of mind',
      resumen:
        'Before you get on, you see the driver’s name, motorbike, license plate and the live map, and the ride starts with your code, so you know you are riding with the right person. The video is in Spanish.',
    },
    dice: [
      'Viaja tranquilo: sabes quién te busca.',
      'En la app ves el nombre de tu conductor, su moto, la placa y el mapa en vivo. El viaje empieza cuando le dices tu código.',
      'Descarga Divoox, crea tu cuenta y recibe tu regalo de bienvenida para tu primer viaje.',
    ],
    enlaces: {
      youtube: 'https://www.youtube.com/shorts/K7aOIMcW-OU',
      facebook: 'https://www.facebook.com/reel/1621024100043935',
      instagram: 'https://www.instagram.com/reel/DgWotFxOs-_/',
      tiktok: 'https://www.tiktok.com/@divooxapp/video/7713829365389266206',
    },
  },
  {
    id: 'no-more-haggling',
    anunciaBono: true,
    fecha: '2026-11-30',
    tipo: 'video',
    idioma: 'es',
    para: ['cliente'],
    guia: 'ordering/local-fixed-price',
    segundos: 20,
    es: {
      titulo: 'Se acabó el regateo: precio fijo antes de pedir',
      resumen:
        'En Divoox ves el precio del viaje antes de pedirlo, en dólares y en bolívares, y el precio fijo no cambia al llegar.',
    },
    en: {
      titulo: 'No more haggling: a fixed price before you order',
      resumen:
        'With Divoox you see the ride price before you order, in dollars and bolívares, and the fixed price does not change when you arrive. The video is in Spanish.',
    },
    dice: [
      'Se acabó el regateo.',
      'En Divoox ves el precio antes de pedir, y el precio fijo no cambia al llegar.',
      'Descarga Divoox, crea tu cuenta y recibe tu regalo de bienvenida para tu primer viaje.',
    ],
    enlaces: {
      youtube: 'https://www.youtube.com/shorts/EwCwElltvi0',
      facebook: 'https://www.facebook.com/reel/1465730836629652',
      instagram: 'https://www.instagram.com/reel/DgWokn4KPXt/',
      tiktok: 'https://www.tiktok.com/@divooxapp/video/7713829159490931998',
    },
  },
  {
    id: 'first-ride-gift',
    anunciaBono: true,
    fecha: '2026-11-30',
    tipo: 'video',
    idioma: 'es',
    para: ['cliente'],
    guia: 'ordering/ride-moto',
    segundos: 20,
    es: {
      titulo: 'Regalo para tu primer viaje en Divoox',
      resumen:
        'Cómo empezar con Divoox: descargas la app, creas tu cuenta y recibes tu regalo de bienvenida para pedir tu primer viaje en moto o en carro.',
    },
    en: {
      titulo: 'A gift for your first Divoox ride',
      resumen:
        'How to get started with Divoox: download the app, create your account and get your welcome gift to order your first motorbike or car ride. The video is in Spanish.',
    },
    dice: [
      '¿Primera vez en Divoox? Tu primer viaje va por nosotros.',
      'Crea tu cuenta y tu regalo de bienvenida se carga solo en tu Saldo Divoox para tu primer viaje.',
      'Descárgala hoy en Google Play, crea tu cuenta y tu regalo queda listo.',
    ],
    enlaces: {
      youtube: 'https://www.youtube.com/shorts/G3A3HVCeaNM',
      facebook: 'https://www.facebook.com/reel/1820965535841004',
      instagram: 'https://www.instagram.com/reel/DgWo0_blpu1/',
      tiktok: 'https://www.tiktok.com/@divooxapp/video/7713829546558033183',
    },
  },
  {
    id: 'hola-guayana-zone-team',
    ciudad: { zona: 'VE-BOL-GUAYANA', nombres: ['Guayana', 'Puerto Ordaz', 'San Félix'] },
    fecha: '2026-11-29',
    tipo: 'video',
    idioma: 'es',
    para: ['conductor', 'gerente'],
    guia: 'drivers/drive-moto-alta',
    segundos: 31,
    es: {
      titulo: 'Llega Divoox a Ciudad Guayana: únete al equipo del Gerente de Zona',
      resumen:
        'Divoox llega a Puerto Ordaz y San Félix. Si tienes moto o carro, te registras como conductor con el código de equipo de tu Gerente de Zona, que te ayuda con todo el registro. Las carreras te llegan cuando estás cerca del cliente y tú decides cuáles tomas.',
    },
    en: {
      titulo: 'Divoox comes to Ciudad Guayana: join the Zone Manager’s team',
      resumen:
        'Divoox arrives in Puerto Ordaz and San Félix. If you have a motorbike or a car, sign up as a driver with your Zone Manager’s team code; they help you through the whole sign-up. Rides reach you when you are close to the customer, and you choose which ones to take. The video is in Spanish.',
    },
    dice: [
      '¡Hola, Guayana! Llega Divoox a Puerto Ordaz y San Félix.',
      'Si tienes moto o carro, trabaja con Divoox: las carreras te llegan cuando estás cerca del cliente, y tú decides cuáles tomas. Y si necesitas moverte o mandar algo, pide tu Divoox.',
      'Únete al equipo de tu Gerente de Zona con su código: él te ayuda con todo el registro.',
    ],
    enlaces: {
      youtube: 'https://www.youtube.com/shorts/wsJrYz4BHS8',
      facebook: 'https://www.facebook.com/reel/1157435553319225',
      instagram: 'https://www.instagram.com/reel/DgWa5VFBM0R/',
      tiktok: 'https://www.tiktok.com/@divooxapp/video/7713798563137948942',
    },
  },
];

/** Título y resumen de una pieza en el idioma de la página. */
export const textoPieza = (v: VideoPublicado, idioma: Idioma): TextoPieza =>
  idioma === 'en' ? v.en : v.es;

/** Las piezas que se recomiendan en un idioma: todas (las de otro idioma lo dicen en su resumen). */
export const videosEnSuIdioma = (idioma: Idioma, ahora: Date = new Date()) =>
  [...videosVigentes(ahora)].sort(
    (a, b) => Number(b.idioma === idioma) - Number(a.idioma === idioma),
  );

/** La pieza que explica una guía de Docs («seccion/guia»), si la hay (en cualquier idioma). */
/** Sin tildes ni mayúsculas, para comparar nombres de ciudades. */
const plano = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/**
 * C-VIDEO-CIUDAD: el video de una guía para quien mira. Una pieza de ciudad solo si es de esa zona o si
 * nombra esa ciudad en lo que escribió; si no, la general (sin ciudad). Sin datos de quien mira (Docs,
 * la portada), solo las generales.
 */
export const esParaQuien = (v: VideoPublicado, quien?: { zona?: string | null; texto?: string }) =>
  !v.ciudad ||
  (!!quien?.zona && quien.zona === v.ciudad.zona) ||
  (!!quien?.texto && v.ciudad.nombres.some((n) => plano(quien.texto ?? '').includes(plano(n))));

/** ¿Lo que escribió nombra la ciudad de la pieza? (con o sin tilde). */
const nombraSuCiudad = (v: VideoPublicado, texto?: string) =>
  !!v.ciudad && !!texto && v.ciudad.nombres.some((n) => plano(texto).includes(plano(n)));

/**
 * El video de una guía para quien mira. Si nombra una ciudad, primero el de ESA ciudad (aunque viva en
 * otra); después el de su zona; si no, el general.
 */
export const videoDeGuia = (guia: string, quien?: { zona?: string | null; texto?: string }) => {
  const suyas = videosVigentes().filter((v) => v.guia === guia && esParaQuien(v, quien));
  return suyas.find((v) => nombraSuCiudad(v, quien?.texto)) ?? suyas[0] ?? null;
};

/** La página pública de la pieza en Docs. */
export const paginaDePieza = (v: VideoPublicado, idioma: Idioma) =>
  `${idioma === 'es' ? '/es' : ''}/docs/marketing/${v.id}`;

/** El identificador de YouTube (11 letras) de la pieza, si tiene. */
export const idYoutube = (v: VideoPublicado) =>
  /\/(?:shorts\/|watch\?v=)([A-Za-z0-9_-]{11})/.exec(v.enlaces.youtube ?? '')?.[1] ?? null;

/** La miniatura pública de YouTube (para datos estructurados y carruseles), si tiene. */
export const miniaturaDe = (v: VideoPublicado) => {
  const id = idYoutube(v);
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
};

/** Las redes donde se publicó, con su nombre oficial y su enlace, en el orden de la lista de redes. */
export const redesDePieza = (v: VideoPublicado) =>
  REDES_SOCIALES.flatMap((r) => {
    const url = new Map(Object.entries(v.enlaces)).get(r.id);
    return url ? [{ id: r.id, nombre: r.nombre, url }] : [];
  });

/** Los nombres de las redes en una línea, para un texto: «Facebook, Instagram, TikTok y YouTube». */
export const redesEnTexto = (idioma: Idioma) => {
  const n = REDES_SOCIALES.map((r) => r.nombre);
  return `${n.slice(0, -1).join(', ')} ${idioma === 'en' ? 'and' : 'y'} ${n.at(-1) ?? ''}`;
};

/** C-FIN-BONO-12DIC: las piezas que se pueden ofrecer hoy (sin las que prometen el regalo terminado). */
export function videosVigentes(
  ahora: Date = new Date(),
  fin?: string | null,
): readonly VideoPublicado[] {
  const bono = fin === undefined ? bonoBienvenidaVigente(ahora) : bonoBienvenidaVigente(ahora, fin);
  return VIDEOS_PUBLICADOS.filter((v) => bono || !v.anunciaBono);
}

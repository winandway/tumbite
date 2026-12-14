import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-ANUNCIO-RESTAURANTES (14 dic 2026, orden urgente de Richard por Gerencia: «Un restaurante es más
 * importante que un camión») — todos los países. La guía pública «Registrar tu restaurante desde el
 * aviso» (sección «Restaurantes»), en español e inglés: el aviso «¿Tienes un restaurante o un negocio
 * de comida?» que sale en la app Divoox y en la web una vez al día, y su botón «Registrar mi
 * restaurante», que abre la creación de la cuenta del comercio.
 *
 * Las capturas REALES las toma `scripts/recorrido/capturas-anuncio-restaurantes.mjs` (servidor local,
 * datos neutros, cada idioma con su pantalla) y quedan en
 * `apps/panel/public/docs/recorrido-<nombre>-<es|en>.webp`. Ninguna guía sin capturas: entra en Docs
 * SOLO cuando `ANUNCIO_RESTAURANTES_PUBLICADA` es true (anuncioRestaurantes.test.ts lo cuida).
 */
export const ANUNCIO_RESTAURANTES_PUBLICADA = true;

/** Los nombres de las capturas, en su orden. */
export const CAPTURAS_ANUNCIO_RESTAURANTES = [
  'anuncio-restaurantes-cliente',
  'anuncio-restaurantes-web',
  'anuncio-restaurantes-registro',
] as const;

const foto = (nombre: string, idioma: Idioma, alt: string, pie: string): Captura => ({
  src: `/docs/recorrido-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

const ES: Guia = {
  id: 'restaurant-signup-notice',
  titulo: 'Registrar tu restaurante desde el aviso',
  resumen:
    'Si tienes un restaurante o un negocio de comida, súmalo a Divoox desde el aviso y empieza a recibir pedidos.',
  explicacion: [
    'Al abrir la app Divoox o la web ves el aviso «¿Tienes un restaurante o un negocio de comida?» una vez al día. Se cierra con un toque.',
    'Su botón «Registrar mi restaurante» abre la creación de tu cuenta de comercio en el panel de Divoox, en la web.',
    'Escribes tu nombre, tu correo, tu celular y una contraseña, revisas tus datos y creas la cuenta. Después llenas la ficha de tu negocio, tu menú y tus fotos, y nuestro equipo la revisa.',
    'La ciudad de tu negocio decide el equipo de Divoox que te acompaña: no tienes que escribir ningún código.',
  ],
  capturas: [
    foto(
      'anuncio-restaurantes-cliente',
      'es',
      'La app Divoox al abrir: el aviso «¿Tienes un restaurante o un negocio de comida?» con la foto de un restaurante que entrega un pedido y el botón «Registrar mi restaurante».',
      'Al abrir la app Divoox ves el aviso una vez al día.',
    ),
    foto(
      'anuncio-restaurantes-web',
      'es',
      'La web de Divoox en el celular con el mismo aviso encima.',
      'El mismo aviso sale en la web.',
    ),
    foto(
      'anuncio-restaurantes-registro',
      'es',
      'El panel de Divoox en «Crear cuenta», listo para registrar el restaurante.',
      '«Registrar mi restaurante» abre la creación de tu cuenta.',
    ),
  ],
  preguntas: [
    '¿Cómo registro mi restaurante en Divoox?',
    '¿Cómo sumo mi negocio de comida a Divoox?',
    '¿Necesito un código para registrar mi restaurante?',
    '¿Cómo cierro el aviso del restaurante?',
  ],
  pasos: [
    'Toca «Registrar mi restaurante» en el aviso.',
    'Escribe tu nombre, tu correo, tu celular y una contraseña.',
    'Revisa tus datos y toca «Crear mi cuenta».',
    'Llena la ficha de tu negocio, tu menú y tus fotos, y envíala a revisión.',
  ],
  nota: 'El aviso sale una vez al día como máximo y se cierra con la X, con «Cerrar» o tocando afuera.',
};

const EN: Guia = {
  id: 'restaurant-signup-notice',
  titulo: 'Register your restaurant from the notice',
  resumen:
    'If you have a restaurant or a food business, add it to Divoox from the notice and start getting orders.',
  explicacion: [
    'When you open the Divoox app or the website, you see the “Do you have a restaurant or a food business?” notice once a day. One tap closes it.',
    'Its “Register my restaurant” button opens merchant account signup in the Divoox dashboard, on the web.',
    'Enter your name, email, phone number, and a password, review your details, and create the account. Then fill in your business profile, your menu, and your photos, and our team reviews them.',
    'Your business’s city decides which Divoox team supports you: there’s no code to enter.',
  ],
  capturas: [
    foto(
      'anuncio-restaurantes-cliente',
      'en',
      'The Divoox app on open: the “Do you have a restaurant or a food business?” notice with a photo of a restaurant handing over an order and the “Register my restaurant” button.',
      'When you open the Divoox app, you see the notice once a day.',
    ),
    foto(
      'anuncio-restaurantes-web',
      'en',
      'The Divoox website on a phone with the same notice on top.',
      'The same notice shows up on the website.',
    ),
    foto(
      'anuncio-restaurantes-registro',
      'en',
      'The Divoox dashboard on “Create account”, ready to register the restaurant.',
      '“Register my restaurant” opens account signup.',
    ),
  ],
  preguntas: [
    'How do I register my restaurant with Divoox?',
    'How do I add my food business to Divoox?',
    'Do I need a code to register my restaurant?',
    'How do I close the restaurant notice?',
  ],
  pasos: [
    'Tap “Register my restaurant” on the notice.',
    'Enter your name, email, phone number, and a password.',
    'Review your details and tap “Create my account”.',
    'Fill in your business profile, menu, and photos, and send them for review.',
  ],
  nota: 'The notice shows up at most once a day and closes with the X, “Close”, or a tap outside.',
};

export const GUIA_ANUNCIO_RESTAURANTES: Record<Idioma, Guia> = { es: ES, en: EN };

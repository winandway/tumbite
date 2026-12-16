import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-ANUNCIO-FLOTA-PESADA (9 dic 2026, orden de Richard por Gerencia) — todos los países. La guía
 * pública del conductor «Registrar tu camión para mudanzas y fletes» (sección «Repartidores»), en
 * español e inglés: el anuncio que sale al abrir Driver, la app Divoox y la web, y su botón
 * «Registrar mi camión», que abre el registro con el camión de mudanza ya elegido.
 *
 * Las capturas REALES las toma `scripts/recorrido/capturas-anuncio-flota.mjs` (servidor local, datos
 * neutros, cada idioma con su pantalla) y quedan en
 * `apps/panel/public/docs/recorrido-anuncio-flota-<nombre>-<es|en>.webp`. Ninguna guía sin capturas:
 * entra en Docs SOLO cuando `ANUNCIO_FLOTA_PUBLICADA` es true (anuncioFlota.test.ts lo cuida).
 */
// C-ANUNCIOS-CON-TOPE (16 dic 2026, Richard): el aviso del camión se apagó («Registra un camión
// cuando ese no es el fuerte… lo que buscamos son restaurantes»), así que su guía sale del menú de Docs
// y Camila no habla de ese aviso. La guía queda aquí por si un día vuelve, con su orden escrita.
export const ANUNCIO_FLOTA_PUBLICADA = false;

/** Los nombres de las capturas, en su orden. */
export const CAPTURAS_ANUNCIO_FLOTA = [
  'anuncio-flota-driver',
  'anuncio-flota-registro',
  'anuncio-flota-cliente',
  'anuncio-flota-computadora',
] as const;

const foto = (nombre: string, idioma: Idioma, alt: string, pie: string): Captura => ({
  src: `/docs/recorrido-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

const ES: Guia = {
  id: 'drive-register-truck',
  titulo: 'Registrar tu camión para mudanzas y fletes',
  resumen:
    'Registra ya tu camión o tu pick-up de carga en Divoox Driver para hacer mudanzas y fletes.',
  explicacion: [
    'Divoox Carga hace mudanzas y fletes con precio fijo en las ciudades donde está activa; allí el aviso dice además que ya puedes pedir camiones. Los pedidos los reciben los conductores con pick-up, van o camión registrados y aprobados.',
    'Al abrir Divoox Driver, la app Divoox o la web ves el aviso «¿Tienes un camión o una camioneta de carga?» una vez al día. Se cierra con un toque.',
    'Su botón «Registrar mi camión» abre el registro del vehículo con el camión de mudanza ya elegido. Si el tuyo es otro, eliges pick-up de cabina sencilla, pick-up doble cabina, camión 350 de estacas o camión cerrado.',
    'Escribes la marca, el modelo, el año, el color y la placa, y subes los papeles y las fotos. Nuestro equipo los revisa y tu vehículo queda listo para recibir pedidos de Carga.',
  ],
  capturas: [
    foto(
      'anuncio-flota-driver',
      'es',
      'Divoox Driver al abrir: el aviso «¿Tienes un camión o una camioneta de carga?» con la foto de un camión de mudanza y el botón «Registrar mi camión».',
      'Al abrir Divoox Driver ves el aviso una vez al día.',
    ),
    foto(
      'anuncio-flota-registro',
      'es',
      'El registro del vehículo en Divoox Driver con «Carro» y «Camión de mudanza» ya elegidos, junto a las demás opciones de pick-up y camión.',
      '«Registrar mi camión» abre el registro con el camión ya elegido.',
    ),
    foto(
      'anuncio-flota-cliente',
      'es',
      'La app Divoox al abrir, con el mismo aviso y su botón «Registrar mi camión».',
      'El mismo aviso sale en la app Divoox.',
    ),
    foto(
      'anuncio-flota-computadora',
      'es',
      'La portada de la web de Divoox con el aviso de flota pesada encima.',
      'Y en la web, con el mismo botón.',
    ),
  ],
  preguntas: [
    '¿Cómo registro mi camión en Divoox?',
    '¿Cómo pido un camión para una mudanza?',
    '¿Puedo registrar una pick-up de carga?',
    '¿Cómo cierro el aviso del camión?',
  ],
  pasos: [
    'Toca «Registrar mi camión» en el aviso, o en Divoox Driver entra a «Cuenta» y a tu vehículo para registrar uno nuevo.',
    'Revisa el tipo: camión de mudanza ya viene elegido; cámbialo si el tuyo es otro.',
    'Escribe la marca, el modelo, el año, el color y la placa.',
    'Sube los papeles y las fotos, y envíalos a revisión.',
  ],
  nota: 'El aviso sale una vez al día como máximo y se cierra con la X, con «Cerrar» o tocando afuera.',
};

const EN: Guia = {
  id: 'drive-register-truck',
  titulo: 'Register your truck for moves and freight',
  resumen: 'Register your truck or cargo pickup in Divoox Driver today for moves and freight.',
  explicacion: [
    'Divoox Cargo handles moves and freight at a fixed price in the cities where it is available; there, the notice also says you can request trucks. Drivers with an approved pickup, van, or truck get the requests.',
    'When you open Divoox Driver, the Divoox app, or the website, you see the “Do you have a truck or a cargo pickup?” notice once a day. One tap closes it.',
    'Its “Register my truck” button opens vehicle signup with Moving truck already selected. If yours is different, choose single-cab pickup, crew-cab pickup, stake-bed truck, or box truck.',
    'Enter the make, model, year, color, and license plate, then upload the documents and photos. Our team reviews them, and your vehicle is ready to get Cargo requests.',
  ],
  capturas: [
    foto(
      'anuncio-flota-driver',
      'en',
      'Divoox Driver on open: the “Do you have a truck or a cargo pickup?” notice with a photo of a moving truck and the “Register my truck” button.',
      'When you open Divoox Driver, you see the notice once a day.',
    ),
    foto(
      'anuncio-flota-registro',
      'en',
      'Vehicle signup in Divoox Driver with “Car” and “Moving truck” already selected, next to the other pickup and truck options.',
      '“Register my truck” opens signup with the truck already selected.',
    ),
    foto(
      'anuncio-flota-cliente',
      'en',
      'The Divoox app on open, with the same notice and its “Register my truck” button.',
      'The same notice shows up in the Divoox app.',
    ),
    foto(
      'anuncio-flota-computadora',
      'en',
      'The Divoox website home page with the heavy-duty fleet notice on top.',
      'And on the website, with the same button.',
    ),
  ],
  preguntas: [
    'How do I register my truck with Divoox?',
    'How do I request a truck for a move?',
    'Can I register a cargo pickup?',
    'How do I close the truck notice?',
  ],
  pasos: [
    'Tap “Register my truck” on the notice, or in Divoox Driver open “Account” and your vehicle to register a new one.',
    'Check the type: Moving truck comes selected; change it if yours is different.',
    'Enter the make, model, year, color, and license plate.',
    'Upload the documents and photos, and send them for review.',
  ],
  nota: 'The notice shows up at most once a day and closes with the X, “Close”, or a tap outside.',
};

export const GUIA_ANUNCIO_FLOTA: Record<Idioma, Guia> = { es: ES, en: EN };

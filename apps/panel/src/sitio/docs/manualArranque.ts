import { type Idioma, SECCION_TUTORIALES, TUTORIALES, tutorialPorId } from '@tumbite/compartido';
import type { Guia, SeccionDocs } from './guias';

/**
 * C-TUTORIALES-VIDEO (13 dic 2026, Richard por Gerencia) — todos los países. La sección «Manual de
 * arranque» de Docs: un tutorial corto por cosa que se aprende el primer día (pedir una moto, pedir
 * un producto, recibir el primer viaje). Cada uno es su propia guía con el video (el mismo que abre
 * el banner de la app; vive en el almacén y se sube desde el panel), los pasos escritos y las
 * capturas reales de la app en su idioma (C-CAPTURAS-POR-IDIOMA: en inglés, ejemplos de EE. UU.).
 * Si el video de un idioma todavía no está subido, la guía se ve completa sin él.
 */

type Captura = NonNullable<Guia['capturas']>[number];
const cap = (src: string, alt: string, pie: string): Captura => ({ src: `/docs/${src}`, alt, pie });
const titulo = (id: string, idioma: Idioma) => {
  const t = tutorialPorId(id);
  return t ? (idioma === 'en' ? t.titulo.en : t.titulo.es) : id;
};

const es: Guia[] = [
  {
    id: 'request-a-moto',
    tutorial: 'request-a-moto',
    titulo: titulo('request-a-moto', 'es'),
    resumen:
      'En menos de un minuto: eliges a dónde vas, ves el precio fijo antes de confirmar y sigues a tu conductor en el mapa.',
    explicacion: [
      'Divoox Moto te lleva rápido por la ciudad. El precio es fijo: lo ves antes de pedir y no cambia por el tráfico.',
      'Cuando el conductor acepta, ves su nombre, su moto y su placa, y lo sigues en el mapa hasta que llega.',
      'Si en tu ciudad todavía no está abierto, la app no te deja pedirlo y te avisa apenas abra.',
    ],
    preguntas: ['¿Cómo pido una moto?', '¿Dónde veo el video de cómo pedir una moto?'],
    pasos: [
      'Abre Divoox y toca «Moto».',
      'Confirma el punto de recogida y escribe tu destino.',
      'Mira el precio fijo y elige cómo pagas.',
      'Toca «Solicitar moto» y sigue a tu conductor en el mapa.',
      'Al subirte, comprueba la placa.',
    ],
    capturas: [
      cap(
        'recorrido-moto-ve-cliente-pedir-v2-es.webp',
        'La pantalla Moto con el punto de recogida, el destino, el tipo de viaje y el precio fijo en dólares con su equivalente en bolívares.',
        'Antes de pedir ves el precio fijo y cómo puedes pagar.',
      ),
      cap(
        'recorrido-moto-ve-cliente-viaje-v2-es.webp',
        'El viaje en curso con el mapa, la moto y la placa del conductor, y el precio fijo.',
        'En el viaje ves al conductor, su moto y su placa.',
      ),
    ],
  },
  {
    id: 'order-a-product',
    tutorial: 'order-a-product',
    titulo: titulo('order-a-product', 'es'),
    resumen:
      'Entras a una tienda cerca de ti, buscas el producto, lo agregas al carrito y eliges qué hacer si falta algo.',
    explicacion: [
      'En Mercado, Farmacia, Licores o Más ves las tiendas cerca de tu dirección, con sus productos por pasillos, como en el súper.',
      'En el carrito eliges, producto por producto, qué hacer si la tienda no lo tiene: reembolsarlo, uno parecido o que te pregunten.',
    ],
    preguntas: ['¿Cómo pido un producto de una tienda?', '¿Dónde veo el video de cómo comprar?'],
    pasos: [
      'Abre Divoox y toca «Mercado» (o Farmacia, Licores o Más).',
      'Entra a una tienda y busca el producto.',
      'Toca «+» para agregarlo al carrito.',
      'En el carrito elige qué hacer si falta algo.',
      'Toca «Pagar» y sigue tu pedido hasta tu puerta.',
    ],
    capturas: [
      cap(
        'tiendas-cliente-tienda-es.webp',
        'Una tienda por dentro en la app de Divoox, con los pasillos, el buscador y los productos con su precio.',
        'La tienda por pasillos, con el buscador arriba y el botón + en cada producto.',
      ),
      cap(
        'tiendas-cliente-carrito-es.webp',
        'El carrito de una tienda en la app de Divoox, con la opción de qué hacer si falta cada producto.',
        'En el carrito eliges qué hacer si falta cada producto.',
      ),
    ],
  },
  {
    id: 'driver-first-trip',
    tutorial: 'driver-first-trip',
    titulo: titulo('driver-first-trip', 'es'),
    resumen:
      'Te conectas deslizando, recibes la oferta con lo que ganas y la ruta, y decides si la aceptas.',
    explicacion: [
      'En Divoox Driver te conectas cuando quieras: deslizas de izquierda a derecha hasta el final.',
      'Cada oferta te muestra cuánto ganas, la distancia a la recogida y el destino antes de aceptar. Aceptas solo lo que te conviene.',
    ],
    preguntas: ['¿Cómo recibo mi primer viaje?', '¿Cómo me conecto en Divoox Driver?'],
    pasos: [
      'Abre Divoox Driver.',
      'Desliza «Desliza para conectarte» hasta el final.',
      'Espera la oferta: ves lo que ganas y la ruta.',
      'Toca «Aceptar» y ve a la recogida.',
    ],
    capturas: [
      cap(
        'recorrido-conectar-desconectado-es.webp',
        'Inicio de Divoox Driver desconectado: el deslizador verde «Desliza para conectarte» y, debajo, cada servicio con «Desliza → para conectar».',
        'Para conectarte, desliza de izquierda a derecha hasta el final.',
      ),
      cap(
        'recorrido-conectar-conectado-es.webp',
        'Divoox Driver conectado: «Conectado a 3 servicios», las tarjetas en verde y «Desliza para desconectarte» abajo.',
        'Conectado, en verde: ya puedes recibir viajes.',
      ),
      cap(
        'recorrido-moto-ve-driver-oferta-v2-es.webp',
        'Una oferta de viaje en moto con la ganancia, la distancia a la recogida, el viaje y los minutos.',
        'Antes de aceptar ves cuánto ganas y la ruta.',
      ),
    ],
  },
];

const en: Guia[] = [
  {
    id: 'request-a-moto',
    tutorial: 'request-a-moto',
    titulo: titulo('request-a-moto', 'en'),
    resumen:
      'In under a minute: choose where you’re going, see the upfront price before you confirm, and follow your driver on the map.',
    explicacion: [
      'Divoox Moto gets you across the city fast. The price is upfront: you see it before you request and it doesn’t change with traffic.',
      'Once a driver accepts, you see their name, motorcycle and plate, and you follow them on the map until they arrive.',
      'If it isn’t open in your city yet, the app won’t let you request it and lets you know as soon as it opens.',
    ],
    preguntas: ['How do I request a motorcycle ride?', 'Where’s the video on requesting a ride?'],
    pasos: [
      'Open Divoox and tap “Moto.”',
      'Confirm your pickup point and enter your destination.',
      'Check the upfront price and choose how you pay.',
      'Tap “Request moto” and follow your driver on the map.',
      'When you get on, check the plate.',
    ],
    capturas: [
      cap(
        'recorrido-moto-us-cliente-pedir-v2-en.webp',
        'The Moto screen with the pickup point, the destination, the ride type, the upfront price in US dollars, the distance and time, and the Cash and Card options.',
        'Before you request, you see the upfront price and how you can pay.',
      ),
      cap(
        'recorrido-moto-us-cliente-viaje-v2-en.webp',
        'The ride in progress with the map, the driver’s name, motorcycle and plate, and the upfront price.',
        'During the ride you see your driver, their motorcycle and plate.',
      ),
    ],
  },
  {
    id: 'order-a-product',
    tutorial: 'order-a-product',
    titulo: titulo('order-a-product', 'en'),
    resumen:
      'Open a store near you, search for the product, add it to your cart, and choose what happens if something is out.',
    explicacion: [
      'In Grocery, Pharmacy, Liquor or More you see the stores near your address, with their products by aisle, like at the supermarket.',
      'In the cart you choose, item by item, what happens if the store doesn’t have it: a refund, a similar one, or they ask you.',
    ],
    preguntas: ['How do I order a product from a store?', 'Where’s the video on shopping?'],
    pasos: [
      'Open Divoox and tap “Grocery” (or Pharmacy, Liquor or More).',
      'Open a store and search for the product.',
      'Tap “+” to add it to your cart.',
      'In the cart, choose what happens if something is out.',
      'Tap “Pay” and follow your order to your door.',
    ],
    capturas: [
      cap(
        'tiendas-cliente-tienda-en.webp',
        'A store inside the Divoox app, with its aisles, the search bar and products with their prices.',
        'The store by aisle, with the search bar on top and the + button on every product.',
      ),
      cap(
        'tiendas-cliente-carrito-en.webp',
        'A store cart in the Divoox app, with the choice of what happens if each item is out.',
        'In the cart you choose what happens if each item is out.',
      ),
    ],
  },
  {
    id: 'driver-first-trip',
    tutorial: 'driver-first-trip',
    titulo: titulo('driver-first-trip', 'en'),
    resumen:
      'Go online with a slide, get the offer with your earnings and the route, and decide whether to accept it.',
    explicacion: [
      'In Divoox Driver you go online whenever you want: slide from left to right all the way.',
      'Every offer shows what you earn, the distance to the pickup and the destination before you accept. You only accept what works for you.',
    ],
    preguntas: ['How do I get my first trip?', 'How do I go online in Divoox Driver?'],
    pasos: [
      'Open Divoox Driver.',
      'Slide “Slide to go online” all the way.',
      'Wait for the offer: you see your earnings and the route.',
      'Tap “Accept” and head to the pickup.',
    ],
    capturas: [
      cap(
        'recorrido-conectar-desconectado-en.webp',
        'Divoox Driver home while offline: the green “Slide to go online” slider and, below, each service with “Slide → to go online.”',
        'To go online, slide from left to right all the way.',
      ),
      cap(
        'recorrido-conectar-conectado-en.webp',
        'Divoox Driver online: “Online for 3 services,” the cards in green and “Slide to go offline” below.',
        'Online, in green: you can now get trips.',
      ),
      cap(
        'recorrido-moto-us-driver-oferta-v2-en.webp',
        'The offer the driver gets, with earnings, distance, pickup and destination.',
        'Before you accept, you see your earnings and the route.',
      ),
    ],
  },
];

/** La sección, en el orden de TUTORIALES (una sola lista para todo). */
const seccion = (idioma: Idioma, guias: Guia[]): SeccionDocs => ({
  id: SECCION_TUTORIALES,
  titulo: idioma === 'en' ? 'Starter guide' : 'Manual de arranque',
  icono: 'libro',
  guias: TUTORIALES.map((t) => guias.find((g) => g.id === t.id)).filter(
    (g): g is Guia => g !== undefined,
  ),
});

export const SECCION_MANUAL_ARRANQUE = { es: seccion('es', es), en: seccion('en', en) };

/** Pone el «Manual de arranque» justo después de «Cursos y presentaciones» (arriba, a la vista). */
export function conManualArranque(secciones: SeccionDocs[], idioma: Idioma): SeccionDocs[] {
  const s = idioma === 'en' ? SECCION_MANUAL_ARRANQUE.en : SECCION_MANUAL_ARRANQUE.es;
  const i = secciones.findIndex((x) => x.id === 'courses');
  return [...secciones.slice(0, i + 1), s, ...secciones.slice(i + 1)];
}

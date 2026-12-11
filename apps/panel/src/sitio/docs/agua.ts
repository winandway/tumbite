import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-AGUA-RECARGA (9 dic 2026, orden de Richard por Gerencia) — todos los países, Venezuela primero.
 * Las guías públicas del agua en botellón: la del cliente («Pedir agua en botellón», sección «Para
 * pedir»), la del comercio («Vender agua en botellón», sección «Restaurantes») y la del Driver
 * («Llevar una recarga de botellones», sección «Repartidores»), en español e inglés.
 *
 * C-CAPTURAS-POR-IDIOMA: en español, la recarga de ida y vuelta en una ciudad de habla hispana; en
 * inglés, la venta directa en Estados Unidos (allá no hay recarga), y el texto describe SU captura.
 * Las capturas REALES las toma `scripts/recorrido/capturas-agua.mjs` y `npm run recorrido:docs` las
 * deja en `apps/panel/public/docs/recorrido-agua-<nombre>-<es|en>.webp`. Ninguna guía sin capturas:
 * `agua.test.ts` se pone en rojo si las capturas existen y la guía no está publicada, o al revés.
 */
export const AGUA_PUBLICADA = true;

type Quien = 'cliente' | 'comercio' | 'driver';

/** Los nombres de las capturas de cada guía, por idioma y en su orden. */
export const CAPTURAS_AGUA: Record<Idioma, Record<Quien, readonly string[]>> = {
  es: {
    cliente: ['tienda', 'carrito', 'seguimiento', 'seguimiento-llenos'],
    comercio: ['merchant-config', 'merchant-camino', 'merchant-llenos'],
    driver: ['driver-recoger', 'driver-recargadora'],
  },
  en: {
    cliente: ['tienda', 'carrito'],
    comercio: ['merchant-config'],
    driver: ['driver-entrega'],
  },
};

const foto = (nombre: string, idioma: Idioma, alt: string, pie: string): Captura => ({
  src: `/docs/recorrido-agua-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

const ES: Record<Quien, Guia> = {
  cliente: {
    id: 'water-jug-refill',
    titulo: 'Pedir agua en botellón: recarga o botellón lleno',
    resumen:
      'Pide la recarga de tus propios botellones: el repartidor los recoge vacíos en tu puerta, los lleva a la recargadora y te los trae llenos.',
    explicacion: [
      'En el inicio de Divoox, toca «Agua en botellón» y elige una recargadora cerca de ti. Cada una dice si hace recarga, vende botellones llenos o las dos cosas.',
      'En la recarga, el repartidor va primero a tu casa por tus botellones vacíos, los lleva a la recargadora y te los devuelve llenos. Es un solo pedido con tres paradas y lo sigues paso a paso.',
      'Pides de uno a cuatro botellones por viaje y eliges el tamaño. El envío cubre los dos tramos, la ida y la vuelta, y lo ves en el carrito antes de pedir.',
      'En tu seguimiento ves un código de cuatro números. Cuando le entregues los vacíos al repartidor, díselo, o deja que tome una foto de los botellones.',
      'Puedes cancelar gratis hasta que el repartidor llega a tu puerta. Si la recargadora no puede llenarlos, te devolvemos tus botellones y no pagas la recarga.',
    ],
    capturas: [
      foto(
        'tienda',
        'es',
        'La recargadora en Divoox con la recarga del botellón de 18,9 litros y su precio.',
        'Eliges la recarga y cuántos botellones.',
      ),
      foto(
        'carrito',
        'es',
        'El carrito con dos recargas y el envío de ida y vuelta.',
        'El envío cubre la ida y la vuelta.',
      ),
      foto(
        'seguimiento',
        'es',
        'El seguimiento con las tres paradas de la recarga y el código de botellones.',
        'Ves las tres paradas y tu código para entregar los vacíos.',
      ),
      foto(
        'seguimiento-llenos',
        'es',
        'El seguimiento con los botellones ya llenos y en camino a tu puerta.',
        'Tus botellones llenos van en camino.',
      ),
    ],
    preguntas: [
      '¿Cómo pido la recarga de mis botellones?',
      '¿Cuántos botellones puedo pedir a la vez?',
      '¿Por qué el envío de la recarga es de ida y vuelta?',
      '¿Qué hago con el código de botellones?',
      '¿Qué pasa si la recargadora no puede llenarlos?',
    ],
    pasos: [
      'En el inicio, toca «Agua en botellón» y elige una recargadora.',
      'Toca «Agregar» en la recarga del tamaño de tu botellón, una vez por cada botellón.',
      'Abre el carrito, revisa el envío de ida y vuelta y confirma el pedido.',
      'Deja tus botellones vacíos en la puerta y dale tu código al repartidor.',
      'Sigue las tres paradas hasta que te entreguen los botellones llenos.',
    ],
    nota: 'Hasta cuatro botellones por viaje. Si necesitas más, haz otro pedido.',
  },
  comercio: {
    id: 'sell-bottled-water',
    titulo: 'Vender agua en botellón en Divoox',
    resumen:
      'Elige si haces recarga de los botellones del cliente, vendes botellones llenos o las dos cosas, y pon el precio de cada tamaño.',
    explicacion: [
      'En Divoox Merchant, entra a «Más opciones», luego a «Configuración», y busca «Cómo vendes el agua». Ahí eliges el modo: recarga, venta directa o los dos.',
      'En la recarga, el repartidor te trae los botellones vacíos del cliente, tú los llenas y él vuelve a llevarlos. En la venta directa, el pedido es como cualquier otro: preparas los botellones llenos y el repartidor los recoge.',
      'Enciendes los tamaños que vendes y les pones precio. Divoox crea los productos en tu catálogo con esos precios.',
      'Cuando el repartidor sale de la casa del cliente con los vacíos, te llega el aviso «Los vacíos van en camino». Cuando te los deja, los llenas y tocas «Ya están llenos». Si no puedes recargarlos, toca «No pude recargar» y escribe el motivo: el repartidor se los devuelve al cliente.',
      'La comisión es la misma de tus demás ventas. En los países donde el cliente te paga directo, confirma el pago con «Me llegó» como en cualquier pedido.',
    ],
    capturas: [
      foto(
        'merchant-config',
        'es',
        'La configuración del agua en botellón en Divoox Merchant con el modo y los precios por tamaño.',
        'Eliges el modo y el precio de cada tamaño.',
      ),
      foto(
        'merchant-camino',
        'es',
        'El pedido en Divoox Merchant con el aviso de que los vacíos van en camino y la foto de los botellones.',
        'Sabes cuándo vienen los vacíos y cuántos son.',
      ),
      foto(
        'merchant-llenos',
        'es',
        'El pedido con los vacíos ya en tu local y el botón «Ya están llenos».',
        'Al llenarlos, tocas «Ya están llenos».',
      ),
    ],
    preguntas: [
      '¿Cómo vendo agua en botellón en Divoox?',
      '¿Qué diferencia hay entre recarga y venta directa?',
      '¿Cómo sé cuándo llegan los botellones vacíos?',
      '¿Qué hago si no puedo recargar un botellón?',
    ],
    pasos: [
      'En Divoox Merchant, toca «Más opciones» y luego «Configuración».',
      'En «Cómo vendes el agua», elige recarga, venta directa o los dos.',
      'Enciende los tamaños que vendes, ponles precio y toca «Guardar».',
      'Cuando te lleguen los vacíos, llénalos y toca «Ya están llenos».',
    ],
    nota: 'Si no puedes recargar, toca «No pude recargar»: al cliente no se le cobra la recarga.',
  },
  driver: {
    id: 'driver-water-refill',
    titulo: 'Llevar una recarga de botellones',
    resumen:
      'Una recarga es un solo viaje con tres paradas: recoges los vacíos en la casa del cliente, los dejas en la recargadora y entregas los llenos.',
    explicacion: [
      'La oferta dice que es una recarga y cuántos botellones son, de uno a cuatro. El pago cubre los dos tramos: la ida a la recargadora y la vuelta al cliente.',
      'Parada uno: ve a la puerta del cliente, toca «Llegué a la puerta» y recoge los vacíos. Toma una foto de los botellones o escribe el código de cuatro números que te dice el cliente.',
      'Parada dos: lleva los vacíos a la recargadora y toca «Los dejé en la recargadora». Espera a que los llenen: cuando marcan «Ya están llenos», la app te lo dice.',
      'Parada tres: lleva los botellones llenos al cliente y cierra la entrega como siempre, con la foto y el deslizador.',
      'Si el cliente no te entrega los vacíos después de la espera, toca «No me entregó los vacíos». Si la recargadora no puede llenarlos, devuélvele los vacíos al cliente con una foto: tu viaje se paga igual.',
    ],
    capturas: [
      foto(
        'driver-recoger',
        'es',
        'Divoox Driver en la parada uno: recoger los vacíos con foto o con el código del cliente.',
        'En la puerta, foto de los vacíos o el código.',
      ),
      foto(
        'driver-recargadora',
        'es',
        'Divoox Driver en la parada dos con el botón para dejar los vacíos en la recargadora.',
        'Dejas los vacíos y esperas que los llenen.',
      ),
    ],
    preguntas: [
      '¿Cómo funciona un viaje de recarga de botellones?',
      '¿Cuánto me pagan por una recarga?',
      '¿Qué hago si el cliente no me da el código?',
      '¿Qué hago si la recargadora no puede llenar los botellones?',
    ],
    pasos: [
      'Acepta la oferta de recarga.',
      'En la casa del cliente, toca «Llegué a la puerta» y recoge los vacíos con foto o código.',
      'En la recargadora, toca «Los dejé en la recargadora» y espera.',
      'Cuando estén llenos, llévalos al cliente y cierra la entrega con foto y el deslizador.',
    ],
    nota: 'Hasta cuatro botellones por viaje, para que vayan seguros en la moto.',
  },
};

const EN: Record<Quien, Guia> = {
  cliente: {
    id: 'water-jug-refill',
    titulo: 'Order bottled water jugs',
    resumen:
      'Order full 5-gallon or 3-gallon water jugs from a store near you and get them delivered to your door.',
    explicacion: [
      'On the Divoox home screen, tap “Bottled water” and choose a store near you. Each store lists the jug sizes it sells and their prices.',
      'Add the jugs you want to your cart. You see the delivery fee and the total before you place the order.',
      'Your driver picks up the full jugs at the store and brings them to your door, like any other order.',
      'In some Latin American cities, stores also refill your own empty jugs: the driver picks them up at your door and brings them back full. Where refills aren’t offered, you order full jugs.',
    ],
    capturas: [
      foto(
        'tienda',
        'en',
        'A water store in Divoox with the 5-gallon and 3-gallon jugs and their prices.',
        'Choose the jug size and how many.',
      ),
      foto(
        'carrito',
        'en',
        'The cart with water jugs, the delivery fee, and the total.',
        'Check the delivery fee and the total before you order.',
      ),
    ],
    preguntas: [
      'How do I order water jugs?',
      'What jug sizes can I order?',
      'Can I get my own jugs refilled?',
    ],
    pasos: [
      'On the home screen, tap “Bottled water” and choose a store.',
      'Tap “Add” on the jug size you want, once for each jug.',
      'Open your cart, check the total, and place the order.',
      'Track your order until the jugs reach your door.',
    ],
    nota: 'Leave room by the door: a full 5-gallon jug weighs about 42 pounds.',
  },
  comercio: {
    id: 'sell-bottled-water',
    titulo: 'Sell bottled water on Divoox',
    resumen:
      'Turn on the jug sizes you sell, set a price for each one, and Divoox adds them to your catalog.',
    explicacion: [
      'In Divoox Merchant, go to “More options,” then “Settings,” and find “How you sell water.” In the United States, stores sell full jugs: each order works like any other order.',
      'Turn on the sizes you sell, 5 gallons and 3 gallons, and set their prices. Divoox creates the products in your catalog with those prices.',
      'When an order comes in, get the full jugs ready and tap “Ready” so the driver can pick them up.',
      'Your commission is the same as on your other sales.',
    ],
    capturas: [
      foto(
        'merchant-config',
        'en',
        'Bottled water settings in Divoox Merchant with the jug sizes and their prices.',
        'Turn on each size and set its price.',
      ),
    ],
    preguntas: [
      'How do I sell bottled water on Divoox?',
      'Which jug sizes can I sell?',
      'How do I change the price of a jug?',
    ],
    pasos: [
      'In Divoox Merchant, tap “More options” and then “Settings.”',
      'Under “How you sell water,” choose “Direct sale” and turn on the sizes you sell.',
      'Set the price of each size and tap “Save.”',
      'When an order comes in, get the jugs ready and tap “Ready.”',
    ],
    nota: 'You can change your prices any time: new orders use the new price.',
  },
  driver: {
    id: 'driver-water-refill',
    titulo: 'Deliver water jugs',
    resumen:
      'A water jug order is picked up at the store and delivered to the customer’s door, like any other delivery.',
    explicacion: [
      'The offer shows the store, how many jugs there are, and what you earn.',
      'At the store, pick up the full jugs and confirm the pickup in Divoox Driver.',
      'At the customer’s door, complete the delivery as usual, with a photo and the slider.',
      'In some Latin American cities, stores also refill the customer’s own jugs. Those trips have three stops and pay for both legs. Where refills aren’t offered, you only get full-jug deliveries.',
    ],
    capturas: [
      foto(
        'driver-entrega',
        'en',
        'Divoox Driver with a water jug order on its way to the customer.',
        'Take the jugs to the customer’s door.',
      ),
    ],
    preguntas: [
      'How do water jug deliveries work?',
      'How do I carry heavy water jugs safely?',
      'What is a water jug refill trip?',
    ],
    pasos: [
      'Accept the water jug offer.',
      'Pick up the full jugs at the store.',
      'Take them to the customer’s door.',
      'Complete the delivery with a photo and the slider.',
    ],
    nota: 'A full 5-gallon jug weighs about 42 pounds: lift with your legs and secure the jugs in your vehicle.',
  },
};

export const GUIAS_AGUA: Record<Idioma, Record<Quien, Guia>> = { es: ES, en: EN };

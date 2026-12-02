import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-CAMBIAR-DESTINO (2 dic 2026) — todos los países, Moto y Carro. Las guías públicas «Cambia el
 * destino de tu viaje» (pasajero, sección «Para pedir») y «Cuando el pasajero cambia el destino»
 * (conductor, sección «Repartidores»), en español e inglés. Sin ciudades ni datos reales.
 *
 * Las capturas son las de la app web real (Divoox y Driver) con un viaje de ejemplo neutro: las toma
 * el candado visual en la nube (`e2e/visual/candadoVisual.spec.ts`, celular de 375) y
 * `scripts/docs/capturas-cambiar-destino.mjs` las convierte a
 * `apps/panel/public/docs/recorrido-cambiar-destino-<nombre>-<es|en>.webp`.
 */
export const CAMBIAR_DESTINO_PUBLICADA = false;

export const CAPTURAS_CAMBIAR_DESTINO = {
  pasajero: ['boton', 'precio'],
  conductor: ['aviso'],
} as const;

const foto = (nombre: string, idioma: Idioma, alt: string, pie: string): Captura => ({
  src: `/docs/recorrido-cambiar-destino-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const GUIAS_CAMBIAR_DESTINO: Record<Idioma, { pasajero: Guia; conductor: Guia }> = {
  es: {
    pasajero: {
      id: 'ride-change-destination',
      titulo: 'Cambia el destino de tu viaje',
      resumen:
        'Con el viaje pedido o ya en marcha puedes cambiar a dónde vas. Ves el precio nuevo antes de confirmar y tu conductor recibe la ruta nueva al momento.',
      explicacion: [
        'Si cambias de planes, no tienes que cancelar ni pedir otro viaje. Mientras se busca conductor, cuando ya viene a recogerte o con el viaje en marcha, toca «Cambiar destino» debajo del destino.',
        'Escribe la dirección nueva y elígela de la lista de sugerencias. Toca «Ver precio nuevo»: la app te muestra cuánto queda el viaje con ese destino y cuánto costaba antes. El precio sale de la misma tarifa con la que pediste el viaje.',
        'Nada cambia hasta que tocas «Confirmar cambio». En ese momento tu conductor recibe un aviso y su mapa y su navegación van al destino nuevo.',
        'Si tu viaje tiene paradas, se quedan como están y entran en el precio nuevo.',
        'Pagas el precio nuevo: en efectivo o pago móvil se lo pagas al conductor al llegar. Si pagas con tarjeta, el precio no puede subir después de pedir: puedes cambiar a un destino que cueste lo mismo o menos, y se cobra el precio nuevo.',
        'Puedes cambiar el destino hasta cinco veces por viaje. Un envío de paquete y un viaje con precio de la zona no cambian de destino: si necesitas otra dirección, pide otro.',
      ],
      capturas: [
        foto(
          'boton',
          'es',
          'La tarjeta del viaje en marcha con la recogida, el destino, el precio y el botón Cambiar destino.',
          'Toca «Cambiar destino» debajo del destino.',
        ),
        foto(
          'precio',
          'es',
          'El destino nuevo elegido de la lista, el precio nuevo del viaje, el precio de antes y el botón verde Confirmar cambio.',
          'Antes de confirmar ves el precio nuevo y el de antes.',
        ),
      ],
      preguntas: [
        '¿Puedo cambiar el destino con el viaje en marcha?',
        '¿Cuánto cuesta cambiar el destino?',
        '¿Mi conductor se entera de que cambié el destino?',
        '¿Qué pasa con mis paradas si cambio el destino?',
      ],
      pasos: [
        'En la pantalla de tu viaje, toca «Cambiar destino».',
        'Escribe la dirección nueva y elígela de la lista de sugerencias.',
        'Toca «Ver precio nuevo» y revisa el precio.',
        'Toca «Confirmar cambio». Tu conductor ya va al destino nuevo.',
      ],
      nota: 'Si te arrepientes antes de confirmar, toca «No cambiar» y el viaje sigue igual.',
    },
    conductor: {
      id: 'drive-destination-changed',
      titulo: 'Cuando el pasajero cambia el destino',
      resumen:
        'Si el pasajero cambia el destino, te llega un aviso y la pantalla del viaje te muestra el destino nuevo y el precio nuevo. El mapa y «Navegar» ya van al destino nuevo.',
      explicacion: [
        'El pasajero puede cambiar a dónde va mientras vas a recogerlo o con el viaje en marcha, como en las apps de viajes más grandes.',
        'Te llega un aviso al celular: «El pasajero cambió el destino». En la pantalla del viaje aparece un recuadro con el destino nuevo, el de antes y el precio nuevo del viaje. Toca «Entendido» para quitarlo.',
        'El mapa y el botón «Navegar» ya te llevan al destino nuevo. Si el viaje tiene paradas, siguen igual.',
        'Lo que cobras es el precio nuevo: en efectivo o pago móvil, cobras el total que ves en la pantalla. Lo que ganas se calcula con ese precio.',
      ],
      capturas: [
        foto(
          'aviso',
          'es',
          'El recuadro El pasajero cambió el destino en Divoox Driver, con el destino nuevo, el de antes, el precio nuevo del viaje y el botón Entendido.',
          'El destino nuevo, el de antes y el precio nuevo.',
        ),
      ],
      preguntas: [
        '¿Qué hago si el pasajero cambia el destino?',
        '¿Cobro más si el pasajero cambia el destino?',
      ],
      pasos: [
        'Lee el recuadro «El pasajero cambió el destino».',
        'Toca «Entendido».',
        'Sigue la navegación al destino nuevo y cobra el precio que ves en la pantalla.',
      ],
    },
  },
  en: {
    pasajero: {
      id: 'ride-change-destination',
      titulo: 'Change your ride’s destination',
      resumen:
        'Once you request a ride, or during it, you can change where you are going. You see the new price before you confirm, and your driver gets the new route right away.',
      explicacion: [
        'If your plans change, you don’t need to cancel or request another ride. While we find a driver, while your driver is on the way, or during the ride, tap “Change destination” under the destination.',
        'Type the new address and pick it from the suggestions. Tap “See new price”: the app shows the new ride total with that destination and what it was before. The price comes from the same rates you requested the ride with.',
        'Nothing changes until you tap “Confirm change.” At that moment your driver gets a notification, and their map and navigation go to the new destination.',
        'If your ride has stops, they stay as they are and are included in the new price.',
        'You pay the new price: with cash or mobile payment you pay your driver when you arrive. If you pay by card, the price can’t go up after you request: you can switch to a destination that costs the same or less, and the new price is charged.',
        'You can change the destination up to five times per ride. Package deliveries and rides with a local fixed price can’t change destination: if you need another address, request a new one.',
      ],
      capturas: [
        foto(
          'boton',
          'en',
          'The ride card during the ride with the pickup, the destination, the price and the Change destination button.',
          'Tap “Change destination” under the destination.',
        ),
        foto(
          'precio',
          'en',
          'The new destination picked from the list, the new ride price, the price before, and the green Confirm change button.',
          'Before you confirm, you see the new price and the old one.',
        ),
      ],
      preguntas: [
        'Can I change my destination during the ride?',
        'How much does it cost to change the destination?',
        'Does my driver know I changed the destination?',
        'What happens to my stops if I change the destination?',
      ],
      pasos: [
        'On your ride screen, tap “Change destination.”',
        'Type the new address and pick it from the suggestions.',
        'Tap “See new price” and check the price.',
        'Tap “Confirm change.” Your driver is now heading to the new destination.',
      ],
      nota: 'If you change your mind before confirming, tap “Keep as is” and the ride stays the same.',
    },
    conductor: {
      id: 'drive-destination-changed',
      titulo: 'When the rider changes the destination',
      resumen:
        'If the rider changes the destination, you get a notification and the ride screen shows the new destination and the new price. The map and “Navigate” already go to the new destination.',
      explicacion: [
        'The rider can change where they are going while you head to the pickup or during the ride, as in the largest ride apps.',
        'You get a notification on your phone: “The rider changed the destination.” On the ride screen, a box shows the new destination, the previous one and the new ride price. Tap “Got it” to dismiss it.',
        'The map and the “Navigate” button already take you to the new destination. If the ride has stops, they stay the same.',
        'You collect the new price: with cash or mobile payment, you collect the total you see on screen. Your earnings are calculated from that price.',
      ],
      capturas: [
        foto(
          'aviso',
          'en',
          'The The rider changed the destination box in Divoox Driver, with the new destination, the previous one, the new ride price and the Got it button.',
          'The new destination, the previous one and the new price.',
        ),
      ],
      preguntas: [
        'What do I do if the rider changes the destination?',
        'Do I collect more if the rider changes the destination?',
      ],
      pasos: [
        'Read the “The rider changed the destination” box.',
        'Tap “Got it.”',
        'Follow navigation to the new destination and collect the price you see on screen.',
      ],
    },
  },
};

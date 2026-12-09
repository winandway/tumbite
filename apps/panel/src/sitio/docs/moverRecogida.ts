import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-MOVER-RECOGIDA (9 dic 2026) — todos los países, Moto y Carro. Las guías públicas «Mueve el punto
 * de recogida» (pasajero, sección «Para pedir») y «Cuando el pasajero mueve el punto de recogida»
 * (conductor, sección «Repartidores»), en español e inglés. Sin ciudades ni datos reales.
 *
 * Las capturas son las de la app web real (Divoox y Driver) con un viaje de ejemplo neutro: las toma
 * el candado visual en la nube (`e2e/visual/candadoVisual.spec.ts`, celular de 375) y
 * `scripts/docs/capturas-mover-recogida.mjs` las convierte a
 * `apps/panel/public/docs/recorrido-mover-recogida-<nombre>-<es|en>.webp`.
 */
export const MOVER_RECOGIDA_PUBLICADA = false;

export const CAPTURAS_MOVER_RECOGIDA = {
  pasajero: ['boton', 'movida'],
  conductor: ['aviso'],
} as const;

const foto = (nombre: string, idioma: Idioma, alt: string, pie: string): Captura => ({
  src: `/docs/recorrido-mover-recogida-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const GUIAS_MOVER_RECOGIDA: Record<Idioma, { pasajero: Guia; conductor: Guia }> = {
  es: {
    pasajero: {
      id: 'ride-move-pickup',
      titulo: 'Mueve el punto de recogida',
      resumen:
        'Si el pin quedó en el lugar equivocado, no tienes que cancelar. Mueve el punto de recogida una vez, cerca de donde pediste, y tu conductor va al punto nuevo. El precio no cambia.',
      explicacion: [
        'Antes de pagar, la app te muestra el mapa con el pin de la recogida para que confirmes que es ahí. En lugares grandes, como una universidad o un centro comercial, mueve el mapa hasta la puerta exacta donde vas a esperar.',
        'Si ya pediste y ves que el pin quedó en el lugar equivocado, toca «Mover el punto de recogida» en la tarjeta de tu viaje. Se puede mientras se busca conductor y mientras viene a recogerte.',
        'Se abre el mapa con el pin fijo y un círculo gris. Mueve el mapa hasta el punto correcto, dentro del círculo, y toca «Confirmar este punto».',
        'Tu conductor recibe un aviso al momento y su mapa y su navegación van al punto nuevo. El precio del viaje es el mismo.',
        'Puedes moverlo una vez por viaje. Cuando tu conductor llega al punto, ya no se puede mover: escríbele por el chat del viaje.',
        'Si el lugar donde estás queda fuera del círculo, cancela y pide otro viaje desde ahí. Un envío de paquete no mueve su punto de recogida.',
      ],
      capturas: [
        foto(
          'boton',
          'es',
          'La tarjeta del viaje con el punto de recogida, el destino y el botón Mover el punto de recogida.',
          'Toca «Mover el punto de recogida» debajo de la recogida.',
        ),
        foto(
          'movida',
          'es',
          'La tarjeta del viaje con el punto de recogida nuevo y el mensaje Listo, tu conductor ya va al punto nuevo.',
          'Tu conductor ya va al punto nuevo.',
        ),
      ],
      preguntas: [
        '¿Puedo cambiar el punto de recogida después de pedir?',
        '¿Cuesta más mover el punto de recogida?',
        '¿Cuántas veces puedo mover el punto de recogida?',
        '¿Mi conductor se entera de que moví el punto?',
      ],
      pasos: [
        'En la pantalla de tu viaje, toca «Mover el punto de recogida».',
        'Mueve el mapa hasta el punto correcto, dentro del círculo gris.',
        'Toca «Confirmar este punto». Tu conductor ya va al punto nuevo.',
      ],
      nota: 'Si te arrepientes antes de confirmar, toca la flecha para volver y el viaje sigue igual.',
    },
    conductor: {
      id: 'drive-pickup-moved',
      titulo: 'Cuando el pasajero mueve el punto de recogida',
      resumen:
        'Si el pasajero mueve el punto de recogida, te llega un aviso y la pantalla del viaje te muestra el punto nuevo. El mapa, «Navegar» y «Llegué» ya usan el punto nuevo.',
      explicacion: [
        'El pasajero puede mover la recogida una vez, cerca de donde pidió, mientras vas a buscarlo, como en las apps de viajes más grandes.',
        'Te llega un aviso al celular: «Tu pasajero movió el punto de recogida». En la pantalla del viaje aparece un recuadro con el punto nuevo y el de antes. Toca «Entendido» para quitarlo.',
        'El mapa y el botón «Navegar» ya te llevan al punto nuevo. «Llegué» y «No se presentó» se marcan en el punto nuevo.',
        'El precio del viaje no cambia. Cuando tocas «Llegué», el punto queda fijo y el pasajero ya no lo puede mover.',
      ],
      capturas: [
        foto(
          'aviso',
          'es',
          'El recuadro Tu pasajero movió el punto de recogida en Divoox Driver, con el punto nuevo, el de antes y el botón Entendido.',
          'El punto nuevo y el de antes.',
        ),
      ],
      preguntas: [
        '¿Qué hago si el pasajero mueve el punto de recogida?',
        '¿Dónde marco «Llegué» si el pasajero movió el punto?',
      ],
      pasos: [
        'Lee el recuadro «Tu pasajero movió el punto de recogida».',
        'Toca «Entendido».',
        'Sigue la navegación al punto nuevo y toca «Llegué» cuando estés ahí.',
      ],
    },
  },
  en: {
    pasajero: {
      id: 'ride-move-pickup',
      titulo: 'Move your pickup point',
      resumen:
        'If the pin ended up in the wrong place, you don’t need to cancel. Move your pickup point once, near where you requested, and your driver heads to the new point. The price stays the same.',
      explicacion: [
        'Before you pay, the app shows the map with your pickup pin so you can confirm it’s right. In large places, like a campus or a mall, move the map to the exact entrance where you’ll wait.',
        'If you already requested and the pin is in the wrong place, tap “Move the pickup point” on your ride card. You can do it while we find a driver and while your driver is on the way.',
        'The map opens with a fixed pin and a gray circle. Move the map to the right spot, inside the circle, and tap “Confirm this point.”',
        'Your driver gets a notification right away, and their map and navigation go to the new point. The ride price stays the same.',
        'You can move it once per ride. Once your driver arrives at the point, it can’t be moved: message them in the ride chat.',
        'If you’re outside the circle, cancel and request a new ride from where you are. Package deliveries can’t move their pickup point.',
      ],
      capturas: [
        foto(
          'boton',
          'en',
          'The ride card with the pickup point, the destination and the Move the pickup point button.',
          'Tap “Move the pickup point” under the pickup.',
        ),
        foto(
          'movida',
          'en',
          'The ride card with the new pickup point and the message Done, your driver is heading to the new point.',
          'Your driver is heading to the new point.',
        ),
      ],
      preguntas: [
        'Can I change my pickup point after I request?',
        'Does moving my pickup point cost more?',
        'How many times can I move my pickup point?',
        'Does my driver know I moved the pickup point?',
      ],
      pasos: [
        'On your ride screen, tap “Move the pickup point.”',
        'Move the map to the right spot, inside the gray circle.',
        'Tap “Confirm this point.” Your driver is heading to the new point.',
      ],
      nota: 'If you change your mind before confirming, tap the back arrow and the ride stays the same.',
    },
    conductor: {
      id: 'drive-pickup-moved',
      titulo: 'When the rider moves the pickup point',
      resumen:
        'If the rider moves the pickup point, you get a notification and the ride screen shows the new point. The map, “Navigate” and “I’m here” already use the new point.',
      explicacion: [
        'The rider can move the pickup once, near where they requested, while you’re on the way, just like the largest ride apps.',
        'You get a notification: “Your rider moved the pickup point.” The ride screen shows a box with the new point and the previous one. Tap “Got it” to close it.',
        'The map and the “Navigate” button already take you to the new point. “I’m here” and “No-show” are marked at the new point.',
        'The ride price doesn’t change. Once you tap “I’m here,” the point is locked and the rider can’t move it anymore.',
      ],
      capturas: [
        foto(
          'aviso',
          'en',
          'The Your rider moved the pickup point box in Divoox Driver, with the new point, the previous one and the Got it button.',
          'The new point and the previous one.',
        ),
      ],
      preguntas: [
        'What do I do if the rider moves the pickup point?',
        'Where do I tap “I’m here” if the rider moved the point?',
      ],
      pasos: [
        'Read the “Your rider moved the pickup point” box.',
        'Tap “Got it.”',
        'Follow the navigation to the new point and tap “I’m here” when you get there.',
      ],
    },
  },
};

import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-PIN-MATA-MAPA (8 dic 2026, orden de Richard) — todos los países, Moto y Carro. Las guías públicas
 * «Si no dejan entrar a tu conductor» (pasajero, sección «Para pedir») y «Empieza el viaje con el PIN
 * del pasajero» (conductor, sección «Repartidores»), en español e inglés. El ejemplo del texto es de
 * cada idioma (una universidad en El Vigía; un campus en Michigan); las capturas van con datos
 * neutros, sin ciudades (C-DOCS-SIN-DATOS-REALES).
 *
 * Las capturas son las de la app web real (Divoox y Driver) con un viaje de ejemplo neutro: las toma
 * el candado visual en la nube (`e2e/visual/candadoVisual.spec.ts`, celular de 375) y
 * `scripts/docs/capturas-pin-mata-mapa.mjs` las convierte a
 * `apps/panel/public/docs/recorrido-pin-mata-mapa-<nombre>-<es|en>.webp`.
 */
export const PIN_MATA_MAPA_PUBLICADA = true;

export const CAPTURAS_PIN_MATA_MAPA = {
  pasajero: ['pin', 'precio'],
  conductor: ['conductor'],
} as const;

const foto = (nombre: string, idioma: Idioma, alt: string, pie: string): Captura => ({
  src: `/docs/recorrido-pin-mata-mapa-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const GUIAS_PIN_MATA_MAPA: Record<Idioma, { pasajero: Guia; conductor: Guia }> = {
  es: {
    pasajero: {
      id: 'ride-pin-at-the-entrance',
      titulo: 'Si no dejan entrar a tu conductor: sal con tu PIN',
      resumen:
        'En universidades, residencias y conjuntos cerrados muchas veces no dejan entrar al conductor. Sal a la entrada y dale tu PIN: con él empieza el viaje desde ahí.',
      explicacion: [
        'Por ejemplo: pides una moto desde tu salón en una universidad de El Vigía y al motorizado no lo dejan pasar. No tiene que llegar hasta tu salón.',
        'Mientras tu conductor viene, la pantalla de tu viaje muestra tu PIN de 4 números en grande. Debajo tienes dos botones: «Voy a la entrada» y «Estoy afuera». Con un toque le llega un aviso a tu conductor en su app, y el mensaje queda en el chat del viaje.',
        'Cuando se encuentren, dile tu PIN. Con tu PIN correcto el viaje empieza aunque tu conductor esté lejos del punto que marcaste en el mapa. El PIN es la prueba de que va con la persona correcta.',
        'Si empiezan a menos de 1 km del punto que marcaste, el precio no cambia. Si empiezan más lejos, el viaje se cobra desde donde están, con la misma tarifa: en tu pantalla ves el precio nuevo y el de antes, y nada cambia hasta que tocas «Aceptar el precio». Si prefieres que te busque en tu punto, toca «No, búscame en el punto».',
        'Cuando tu conductor marca que llegó, te llega un aviso con sonido: «Tu conductor ya llegó». Desde ese momento corre el tiempo de espera, y en tu pantalla ves la cuenta regresiva de la espera gratis. Si tardas más, se cobra la espera.',
        'Tu PIN es solo para tu conductor: díselo en persona, nunca por mensaje.',
      ],
      capturas: [
        foto(
          'pin',
          'es',
          'La tarjeta del viaje con el PIN de 4 números en grande, la ayuda para cuando no dejan entrar al conductor y los botones Voy a la entrada y Estoy afuera.',
          'Tu PIN en grande, con «Voy a la entrada» y «Estoy afuera».',
        ),
        foto(
          'precio',
          'es',
          'La tarjeta Tu viaje empieza donde estás con tu conductor, con la distancia al punto marcado, el precio nuevo, el de antes y los botones Aceptar el precio y No, búscame en el punto.',
          'Más de 1 km lejos del punto: ves el precio desde ahí antes de aceptar.',
        ),
      ],
      preguntas: [
        '¿Qué hago si no dejan entrar al conductor a mi universidad?',
        '¿Dónde veo mi PIN del viaje?',
        '¿Cómo le aviso al conductor que estoy afuera?',
        '¿Cambia el precio si el viaje empieza lejos de mi punto?',
      ],
      pasos: [
        'Mientras tu conductor viene, toca «Voy a la entrada» o «Estoy afuera».',
        'Sal a la entrada y busca a tu conductor.',
        'Dile tu PIN de 4 números en persona.',
        'Si empiezan a más de 1 km de tu punto, revisa el precio y toca «Aceptar el precio».',
      ],
      nota: 'Nunca compartas tu PIN por mensaje: solo se lo dices a tu conductor cuando estás con él.',
    },
    conductor: {
      id: 'drive-start-with-pin',
      titulo: 'Empieza el viaje con el PIN del pasajero',
      resumen:
        'Si no te dejan entrar hasta el punto del mapa (una universidad, una residencia o un conjunto), espera en la entrada y pídele su PIN al pasajero. Con el PIN correcto empiezas desde donde están.',
      explicacion: [
        'Por ejemplo: te piden una moto desde un salón de una universidad de El Vigía y en la puerta no te dejan pasar. No tienes que entrar.',
        'En la pantalla del viaje, antes de llegar, toca «¿Ya estás con el pasajero? Empieza con su PIN».',
        'Si el GPS dice que estás lejos pero ya llegaste (el punto del pasajero quedó mal marcado), igual puedes deslizar «Desliza al llegar». Al pasajero le llega el aviso con sonido y los dos ven la cuenta regresiva de la espera.',
        'Si marcas «Llegué» lejos del punto y el viaje no empieza con el PIN del pasajero, el cobro por espera o por cancelación no se hace solo: lo revisa el equipo. Con el PIN correcto, el viaje empieza normal.',
        'Escribe el PIN de 4 números que el pasajero ve en su app. En moto, marca que llevas casco y le ofreciste uno. Luego desliza para iniciar el viaje.',
        'Con el PIN correcto el viaje empieza a cualquier distancia del punto. Con un PIN equivocado no empieza y se cuenta el intento: tienes 5.',
        'Si empiezan a menos de 1 km del punto, el precio no cambia. Si empiezan más lejos, el pasajero ve en su app el precio desde donde están y lo acepta. Cuando lo acepta, te llega un aviso y vuelves a deslizar para empezar.',
        'Cuando el pasajero toca «Estoy afuera» o «Voy a la entrada», te llega un aviso y lo ves en el chat del viaje.',
      ],
      capturas: [
        foto(
          'conductor',
          'es',
          'Divoox Driver con el recuadro ¿Ya estás con el pasajero? Pídele su PIN, la casilla con los 4 números escritos, el casco marcado y el deslizador para iniciar el viaje.',
          'Escribe el PIN del pasajero y desliza para empezar.',
        ),
      ],
      preguntas: [
        '¿Qué hago si no me dejan entrar a la universidad a recoger al pasajero?',
        '¿Puedo empezar el viaje lejos del punto de recogida?',
        '¿Cambia el precio si empiezo lejos del punto?',
      ],
      pasos: [
        'Espera en la entrada y escríbele al pasajero por el chat si hace falta.',
        'Toca «¿Ya estás con el pasajero? Empieza con su PIN».',
        'Escribe el PIN que te dice el pasajero.',
        'Desliza para iniciar el viaje.',
      ],
    },
  },
  en: {
    pasajero: {
      id: 'ride-pin-at-the-entrance',
      titulo: 'If your driver can’t get in: meet them with your PIN',
      resumen:
        'Campuses, dorms and gated communities often don’t let drivers in. Go to the entrance and give your driver your PIN: with it, the ride starts from there.',
      explicacion: [
        'For example: you request a ride from your class on a campus in Michigan and the driver can’t get past the gate. They don’t need to reach your classroom.',
        'While your driver is on the way, your ride screen shows your 4-digit PIN in large numbers. Below it you have two buttons: “Heading to the entrance” and “I’m outside.” One tap sends your driver an alert in their app, and the message stays in the ride chat.',
        'When you meet, tell them your PIN. With your correct PIN the ride starts even if your driver is far from the point you set on the map. The PIN proves they are with the right person.',
        'If you start less than 1 km (about 0.6 mi) from the point you set, the price doesn’t change. If you start farther away, the ride is charged from where you are, with the same rates: your screen shows the new price and the previous one, and nothing changes until you tap “Accept the price.” If you’d rather be picked up at your point, tap “No, pick me up at the point.”',
        'When your driver marks that they’ve arrived, you get an alert with sound: “Your driver has arrived.” From that moment your wait time starts, and your screen shows the countdown of the free wait. If you take longer, waiting is charged.',
        'Your PIN is only for your driver: say it in person, never by message.',
      ],
      capturas: [
        foto(
          'pin',
          'en',
          'The ride card with the large 4-digit PIN, the help for when the driver can’t get in, and the Heading to the entrance and I’m outside buttons.',
          'Your PIN in large numbers, with “Heading to the entrance” and “I’m outside.”',
        ),
        foto(
          'precio',
          'en',
          'The Your ride starts where you are with your driver card, with the distance to the pickup point, the new price, the previous one, and the Accept the price and No, pick me up at the point buttons.',
          'More than 1 km from your point: you see the price from there before accepting.',
        ),
      ],
      preguntas: [
        'What do I do if my driver can’t get onto campus?',
        'Where do I see my ride PIN?',
        'How do I tell my driver I’m outside?',
        'Does the price change if the ride starts far from my point?',
      ],
      pasos: [
        'While your driver is on the way, tap “Heading to the entrance” or “I’m outside.”',
        'Go to the entrance and look for your driver.',
        'Tell them your 4-digit PIN in person.',
        'If you start more than 1 km from your point, check the price and tap “Accept the price.”',
      ],
      nota: 'Never share your PIN by message: only tell it to your driver when you’re together.',
    },
    conductor: {
      id: 'drive-start-with-pin',
      titulo: 'Start the ride with the rider’s PIN',
      resumen:
        'If you can’t get to the point on the map (a campus, a dorm or a gated community), wait at the entrance and ask the rider for their PIN. With the correct PIN you start from where you are.',
      explicacion: [
        'For example: you get a ride request from a classroom on a campus in Michigan and security won’t let you in. You don’t need to go inside.',
        'On the ride screen, before you arrive, tap “Already with your rider? Start with their PIN.”',
        'If GPS says you’re far but you’ve already arrived (the rider’s pin was set in the wrong spot), you can still use “Slide when you arrive.” The rider gets an alert with sound and you both see the wait countdown.',
        'If you mark “Arrived” far from the pickup point and the ride doesn’t start with the rider’s PIN, the wait or cancellation fee isn’t charged automatically: our team reviews it. With the correct PIN, the ride starts as usual.',
        'Type the 4-digit PIN the rider sees in their app. On a motorcycle, confirm you’re wearing a helmet and offered one. Then slide to start the ride.',
        'With the correct PIN the ride starts at any distance from the pickup point. With a wrong PIN it doesn’t start and the attempt counts: you have 5.',
        'If you start less than 1 km (about 0.6 mi) from the pickup point, the price doesn’t change. If you start farther away, the rider sees the price from where you are in their app and accepts it. When they do, you get an alert and slide again to start.',
        'When the rider taps “I’m outside” or “Heading to the entrance,” you get an alert and see it in the ride chat.',
      ],
      capturas: [
        foto(
          'conductor',
          'en',
          'Divoox Driver with the Already with your rider? Ask for their PIN box, the 4 digits typed in, the helmet confirmed and the slider to start the ride.',
          'Type the rider’s PIN and slide to start.',
        ),
      ],
      preguntas: [
        'What do I do if I can’t get onto campus to pick up my rider?',
        'Can I start the ride away from the pickup point?',
        'Does the price change if I start away from the pickup point?',
      ],
      pasos: [
        'Wait at the entrance and message the rider in the chat if needed.',
        'Tap “Already with your rider? Start with their PIN.”',
        'Type the PIN the rider tells you.',
        'Slide to start the ride.',
      ],
    },
  },
};

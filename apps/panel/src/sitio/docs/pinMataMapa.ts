import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-PIN-MATA-MAPA (8 dic 2026, orden de Richard) — todos los países, Moto y Carro. Las guías públicas
 * «Si no dejan entrar a tu conductor» (pasajero, sección «Para pedir») y «Empieza el viaje en la
 * entrada» (conductor, sección «Repartidores»), en español e inglés. Desde C-INICIO-IMPOSIBLE-DE-OLVIDAR
 * (26 dic 2026) el viaje empieza sin código; los `id` no cambian para no romper enlaces. El ejemplo del texto es de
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
      titulo: 'Si no dejan entrar a tu conductor: encuéntrense en la entrada',
      resumen:
        'En universidades, residencias y conjuntos cerrados muchas veces no dejan entrar al conductor. Sal a la entrada: el viaje empieza desde ahí, sin ningún código.',
      explicacion: [
        'Por ejemplo: pides una moto desde tu salón en una universidad de El Vigía y al motorizado no lo dejan pasar. No tiene que llegar hasta tu salón.',
        'Mientras tu conductor viene, la pantalla de tu viaje tiene dos botones: «Voy a la entrada» y «Estoy afuera». Con un toque le llega un aviso a tu conductor en su app, y el mensaje queda en el chat del viaje.',
        'Cuando se encuentren, compara la placa y la foto con las de tu pantalla y súbete. Tu conductor inicia el viaje aunque esté lejos del punto que marcaste en el mapa. No tienes que dictarle nada.',
        'Si empiezan a menos de 1 km del punto que marcaste, el precio no cambia. Si empiezan más lejos, el viaje se cobra desde donde están, con la misma tarifa: en tu pantalla ves el precio nuevo y el de antes, y nada cambia hasta que tocas «Aceptar el precio». Si prefieres que te busque en tu punto, toca «No, búscame en el punto».',
        'Cuando tu conductor marca que llegó, te llega un aviso con sonido: «Tu conductor ya llegó». Desde ese momento corre el tiempo de espera, y en tu pantalla ves la cuenta regresiva de la espera gratis. Si tardas más, se cobra la espera.',
        'Cuando empieza, te llega «Tu viaje empezó». Si no vas en ese vehículo, toca «No estoy en el vehículo»; puedes avisarlo también hasta 30 minutos después de terminado.',
        'Si tu conductor llegó a tu punto pero inició el viaje a más de 1 km de ahí, el precio no cambia y la app te pregunta «¿Ya vas en el viaje?». Toca «Sí, voy en el viaje» o «No estoy en el vehículo».',
      ],
      capturas: [
        foto(
          'pin',
          'es',
          'La pantalla del viaje con el conductor, su placa y los botones Voy a la entrada y Estoy afuera.',
          'Avísale con «Voy a la entrada» o «Estoy afuera».',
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
        '¿Tengo que darle un código al conductor?',
        '¿Cómo le aviso al conductor que estoy afuera?',
        '¿Cambia el precio si el viaje empieza lejos de mi punto?',
      ],
      pasos: [
        'Mientras tu conductor viene, toca «Voy a la entrada» o «Estoy afuera».',
        'Sal a la entrada y busca a tu conductor.',
        'Comprueba la placa y la foto, y súbete.',
        'Si empiezan a más de 1 km de tu punto, revisa el precio y toca «Aceptar el precio».',
      ],
      nota: 'Sube solo al vehículo cuya placa ves en tu pantalla.',
    },
    conductor: {
      id: 'drive-start-with-pin',
      titulo: 'Empieza el viaje en la entrada si no te dejan pasar',
      resumen:
        'Si no te dejan entrar hasta el punto del mapa (una universidad, una residencia o un conjunto), espera en la entrada. Cuando tu pasajero esté contigo, empiezas desde donde están, sin código.',
      explicacion: [
        'Por ejemplo: te piden una moto desde un salón de una universidad de El Vigía y en la puerta no te dejan pasar. No tienes que entrar.',
        'Escríbele por el chat que estás en la entrada y desliza «Desliza al llegar». Se abre la pantalla «Viaje sin iniciar».',
        'Si el GPS dice que estás lejos pero ya llegaste (el punto del pasajero quedó mal marcado), igual puedes deslizar «Desliza al llegar». Al pasajero le llega el aviso con sonido y los dos ven la cuenta regresiva de la espera.',
        'Si marcas «Llegué» lejos del punto y el viaje no empieza, el cobro por espera o por cancelación no se hace solo: lo revisa el equipo.',
        'Cuando tu pasajero ya esté contigo, desliza «Ya tengo al pasajero · Desliza para iniciar». Aparecen el mapa y la ruta al destino.',
        'El viaje empieza a cualquier distancia del punto. A más de 1 km, la app te pregunta primero si tu pasajero ya va contigo, y ese inicio queda marcado para revisión.',
        'Si empiezan a menos de 1 km del punto, el precio no cambia. Si empiezan más lejos, el pasajero ve en su app el precio desde donde están y lo acepta. Cuando lo acepta, te llega un aviso y vuelves a deslizar para empezar. Si marcaste «Llegué» en el punto y olvidaste iniciar, el precio acordado no baja: el viaje empieza y tu pasajero confirma en su app que va contigo. Si no contesta, un viaje normal se cobra como siempre. Si dice que no iba en el vehículo, o casi no hubo viaje, nuestro equipo revisa el cobro.',
        'Cuando el pasajero toca «Estoy afuera» o «Voy a la entrada», te llega un aviso y lo ves en el chat del viaje.',
      ],
      capturas: [
        foto(
          'conductor',
          'es',
          'Divoox Driver con la pantalla «Viaje sin iniciar», el tiempo de espera, el pasajero y la barra negra para iniciar el viaje.',
          'Cuando tu pasajero esté contigo, desliza para iniciar.',
        ),
      ],
      preguntas: [
        '¿Qué hago si no me dejan entrar a la universidad a recoger al pasajero?',
        '¿Puedo empezar el viaje lejos del punto de recogida?',
        '¿Cambia el precio si empiezo lejos del punto?',
      ],
      pasos: [
        'Espera en la entrada y escríbele al pasajero por el chat si hace falta.',
        'Desliza «Desliza al llegar».',
        'Espera a que tu pasajero esté contigo.',
        'Desliza «Ya tengo al pasajero · Desliza para iniciar».',
      ],
    },
  },
  en: {
    pasajero: {
      id: 'ride-pin-at-the-entrance',
      titulo: 'If your driver can’t get in: meet them at the entrance',
      resumen:
        'Campuses, dorms and gated communities often don’t let drivers in. Go to the entrance: the ride starts from there, with no code.',
      explicacion: [
        'For example: you request a ride from your class on a campus in Michigan and the driver can’t get past the gate. They don’t need to reach your classroom.',
        'While your driver is on the way, your ride screen has two buttons: “Heading to the entrance” and “I’m outside.” One tap sends your driver an alert in their app, and the message stays in the ride chat.',
        'When you meet, check the plate and the photo against your screen and get in. Your driver starts the ride even if they’re far from the point you set on the map. You don’t have to read them anything.',
        'If you start less than 1 km (about 0.6 mi) from the point you set, the price doesn’t change. If you start farther away, the ride is charged from where you are, with the same rates: your screen shows the new price and the previous one, and nothing changes until you tap “Accept the price.” If you’d rather be picked up at your point, tap “No, pick me up at the point.”',
        'When your driver marks that they’ve arrived, you get an alert with sound: “Your driver has arrived.” From that moment your wait time starts, and your screen shows the countdown of the free wait. If you take longer, waiting is charged.',
        'When it starts, you get “Your ride started.” If you’re not in that vehicle, tap “I’m not in the vehicle”; you can also tell us up to 30 minutes after it ends.',
        'If your driver reached your pickup point but started the ride more than 1 km (about 0.6 mi) away from it, the price doesn’t change and the app asks “Are you on the ride?” Tap “Yes, I’m on the ride” or “I’m not in the vehicle.”',
      ],
      capturas: [
        foto(
          'pin',
          'en',
          'The ride screen with the driver, their plate, and the Heading to the entrance and I’m outside buttons.',
          'Let them know with “Heading to the entrance” or “I’m outside.”',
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
        'Do I have to give my driver a code?',
        'How do I tell my driver I’m outside?',
        'Does the price change if the ride starts far from my point?',
      ],
      pasos: [
        'While your driver is on the way, tap “Heading to the entrance” or “I’m outside.”',
        'Go to the entrance and look for your driver.',
        'Check the plate and the photo, and get in.',
        'If you start more than 1 km from your point, check the price and tap “Accept the price.”',
      ],
      nota: 'Only get in the vehicle whose plate you see on your screen.',
    },
    conductor: {
      id: 'drive-start-with-pin',
      titulo: 'Start the ride at the entrance if you can’t get in',
      resumen:
        'If you can’t get to the point on the map (a campus, a dorm or a gated community), wait at the entrance. Once your rider is with you, you start from where you are, with no code.',
      explicacion: [
        'For example: you get a ride request from a classroom on a campus in Michigan and security won’t let you in. You don’t need to go inside.',
        'Message them in the chat that you’re at the entrance and slide “Slide when you arrive.” The “Ride not started” screen opens.',
        'If GPS says you’re far but you’ve already arrived (the rider’s pin was set in the wrong spot), you can still use “Slide when you arrive.” The rider gets an alert with sound and you both see the wait countdown.',
        'If you mark “Arrived” far from the pickup point and the ride doesn’t start, the wait or cancellation fee isn’t charged automatically: our team reviews it.',
        'Once your rider is with you, slide “Rider on board · Slide to start.” The map and the route to the destination show.',
        'The ride starts at any distance from the pickup point. More than 1 km (about 0.6 mi) away, the app first asks whether your rider is already with you, and that start is flagged for review.',
        'If you start less than 1 km (about 0.6 mi) from the pickup point, the price doesn’t change. If you start farther away, the rider sees the price from where you are in their app and accepts it. When they do, you get an alert and slide again to start. If you marked “Arrived” at the point and forgot to start, the agreed price doesn’t go down: the ride starts and your rider confirms in their app that they’re with you. If they don’t answer, a normal ride is charged as usual. If they say they weren’t in the vehicle, or there was almost no ride, our team reviews the payment.',
        'When the rider taps “I’m outside” or “Heading to the entrance,” you get an alert and see it in the ride chat.',
      ],
      capturas: [
        foto(
          'conductor',
          'en',
          'Divoox Driver with the “Ride not started” screen, the wait time, the rider and the black bar to start the ride.',
          'Once your rider is with you, slide to start.',
        ),
      ],
      preguntas: [
        'What do I do if I can’t get onto campus to pick up my rider?',
        'Can I start the ride away from the pickup point?',
        'Does the price change if I start away from the pickup point?',
      ],
      pasos: [
        'Wait at the entrance and message the rider in the chat if needed.',
        'Slide “Slide when you arrive.”',
        'Wait until your rider is with you.',
        'Slide “Rider on board · Slide to start.”',
      ],
    },
  },
};

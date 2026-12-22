import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-VOZ-BIENVENIDA (22 dic 2026, Richard) — todos los países. Guía pública para el conductor (sección
 * «Conductores»), en español e inglés: la voz de Divoox que saluda y despide al pasajero.
 *
 * Capturas REALES de Divoox Driver (web) contra el servidor local, tomadas con
 * `scripts/recorrido/capturas-driver-voz-bienvenida.mjs` y guardadas en
 * `apps/panel/public/docs/voz-bienvenida-<ajuste|viaje>-<es|en>.webp`. En inglés, la del viaje es solo la
 * franja de arriba (sin direcciones ni montos de otro país). Datos neutros; nada del panel del equipo.
 */
export const VOZ_BIENVENIDA_PUBLICADA = true;

type Nombre = 'ajuste' | 'viaje';
const foto = (nombre: Nombre, idioma: Idioma, alt: string, pie: string): Captura => ({
  src: `/docs/voz-bienvenida-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const GUIA_VOZ_BIENVENIDA: Record<Idioma, Guia> = {
  es: {
    id: 'welcome-voice',
    titulo: 'La voz de bienvenida: tu celular saluda a tu pasajero',
    resumen:
      'En los viajes de Moto, Carro y Motocarro, tu celular saluda al pasajero por su nombre cuando inicias el viaje y lo despide al llegar, con la voz de Divoox. Viene encendida y la puedes apagar cuando quieras.',
    explicacion: [
      'Cuando llegas por tu pasajero y deslizas «Ya tengo al pasajero · Iniciar viaje», tu celular dice, por ejemplo: «¡Hola, Gloria! Te damos la bienvenida a Divoox. Iniciamos tu viaje». Al deslizar para terminar, dice: «Llegamos a tu destino. Esperamos que el viaje haya sido de tu agrado. No olvides calificarnos en la app», y se despide de Gloria por su nombre.',
      'Las frases cambian de un viaje a otro, para que no suene siempre igual. La voz habla en el idioma que usa tu pasajero en su app: español o inglés.',
      'La voz dice solo el nombre de pila del pasajero, y solo si es un nombre que tenemos grabado. Si no, saluda igual, sin el nombre. Nunca dice otros datos del pasajero.',
      'Mientras habla, baja un poco la música o el radio del celular y después lo devuelve a su volumen, como hacen las apps de mapas. Suena con el volumen de tu celular: si lo tienes bajo, se oye bajo.',
      'Es corta y le habla al pasajero: no te pide que hagas nada ni que mires la pantalla. Sigue manejando con atención.',
      'Para callarla en un viaje, toca el botón «Voz», con la bocina, en la pantalla del viaje: queda «Sin voz» al momento. Para volver a encenderla, tócalo otra vez.',
      'También la apagas o la enciendes en Cuenta → Mis datos y vehículo → «Voz de bienvenida». Es el mismo ajuste que la bocina y queda guardado en tu cuenta.',
      'No suena en envíos, paquetes, comida, carga ni Divoox Flex: solo cuando llevas personas.',
    ],
    capturas: [
      foto(
        'viaje',
        'es',
        'La pantalla del viaje de Divoox Driver esperando a Gloria, con el botón Voz con una bocina a la derecha, el cobro en efectivo y abajo el deslizador Ya tengo al pasajero · Desliza para iniciar.',
        'En el viaje, el botón «Voz» la calla al momento. Al deslizar para iniciar, saluda a tu pasajero.',
      ),
      foto(
        'ajuste',
        'es',
        'Mis datos y vehículo en Divoox Driver, con la tarjeta Voz de bienvenida, su explicación y el interruptor encendido.',
        'En Cuenta → Mis datos y vehículo, «Voz de bienvenida» la apaga o la enciende.',
      ),
    ],
    preguntas: [
      '¿Qué es la voz de bienvenida de Divoox Driver?',
      '¿Cómo apago la voz que saluda al pasajero?',
      '¿Por qué mi celular habla al iniciar el viaje?',
      '¿La voz dice el nombre del pasajero?',
      '¿La voz baja la música?',
    ],
    pasos: [
      'Llega por tu pasajero y desliza «Ya tengo al pasajero · Iniciar viaje»: la voz le da la bienvenida.',
      'Al llegar, desliza para terminar: la voz lo despide y le recuerda calificar.',
      'Para callarla, toca «Voz» en la pantalla del viaje.',
      'Para apagarla siempre, ve a Cuenta → Mis datos y vehículo → «Voz de bienvenida».',
    ],
    nota: 'Necesitas la versión más reciente de Divoox Driver. Si no la oyes, sube el volumen del celular y revisa que la voz esté encendida.',
  },
  en: {
    id: 'welcome-voice',
    titulo: 'The welcome voice: your phone greets your rider',
    resumen:
      'On Moto, Car and Motocarro rides, your phone greets the rider by name when you start the ride and says goodbye when you arrive, with the Divoox voice. It comes on by default and you can turn it off at any time.',
    explicacion: [
      'When you pick up your rider and slide “Rider on board · Start ride,” your phone says, for example: “Hi, Gloria! Welcome to Divoox. Your trip is starting now.” When you slide to end the ride, it says: “We’ve arrived at your destination. We hope you enjoyed the ride. Don’t forget to rate your trip in the app,” and says goodbye to Gloria by name.',
      'The phrases change from one ride to the next, so it does not always sound the same. The voice speaks the language your rider uses in their app: English or Spanish.',
      'The voice only says the rider’s first name, and only if it is a name we have recorded. If not, it greets them anyway, without the name. It never says any other rider information.',
      'While it speaks, it lowers your music or radio a little and then brings it back, like map apps do. It plays at your phone’s volume: if your volume is low, it sounds low.',
      'It is short and it speaks to the rider: it does not ask you to do anything or to look at the screen. Keep your attention on the road.',
      'To mute it during a ride, tap the “Voice” button, with the speaker, on the ride screen: it switches to “Muted” right away. Tap it again to turn it back on.',
      'You can also turn it off or on in Account → My details and vehicle → “Welcome voice.” It is the same setting as the speaker button and it is saved to your account.',
      'It does not play on deliveries, packages, food, freight or Divoox Flex: only when you are driving people.',
    ],
    capturas: [
      foto(
        'viaje',
        'en',
        'The top of the Divoox Driver ride screen waiting for Gloria, with the Voice button and its speaker icon on the right.',
        'On the ride, the “Voice” button mutes it right away. When you slide to start, it greets your rider.',
      ),
      foto(
        'ajuste',
        'en',
        'My details and vehicle in Divoox Driver, with the Welcome voice card, its explanation and the switch turned on.',
        'In Account → My details and vehicle, “Welcome voice” turns it off or on.',
      ),
    ],
    preguntas: [
      'What is the Divoox Driver welcome voice?',
      'How do I turn off the voice that greets the rider?',
      'Why does my phone talk when I start a ride?',
      'Does the voice say the rider’s name?',
      'Does the voice lower my music?',
    ],
    pasos: [
      'Pick up your rider and slide “Rider on board · Start ride”: the voice welcomes them.',
      'When you arrive, slide to end the ride: the voice says goodbye and reminds them to rate.',
      'To mute it, tap “Voice” on the ride screen.',
      'To turn it off for good, go to Account → My details and vehicle → “Welcome voice.”',
    ],
    nota: 'You need the latest version of Divoox Driver. If you cannot hear it, turn your phone’s volume up and check that the voice is on.',
  },
};

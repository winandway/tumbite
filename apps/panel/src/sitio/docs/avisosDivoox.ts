import type { Idioma } from '@tumbite/compartido';
import { TOPE_AVISOS_GENERALES_DIA } from '@tumbite/compartido';
import type { Guia } from './guias';

/**
 * C-AVISOS-GENERALES (13 dic 2026) — todos los países. La guía pública «Avisos de Divoox» para los
 * conductores: las novedades que manda Divoox llegan al celular y quedan en la bandeja de Divoox
 * Driver. Capturas reales de Driver a 375 px (guion scripts/docs/capturas-avisos-conductores.mjs), con
 * una cuenta de ejemplo. Lo del panel del equipo (escribir y mandar avisos) va en la ayuda interna.
 */
const dos = TOPE_AVISOS_GENERALES_DIA === 2 ? 'dos' : String(TOPE_AVISOS_GENERALES_DIA);
const two = TOPE_AVISOS_GENERALES_DIA === 2 ? 'two' : String(TOPE_AVISOS_GENERALES_DIA);

const ES: Guia = {
  id: 'divoox-notices',
  titulo: 'Avisos de Divoox: novedades para conductores',
  resumen:
    'Cuando hay algo nuevo en la app o algo que cambia para ti, Divoox te avisa al celular y lo deja guardado en «Avisos» de Divoox Driver, para que lo leas cuando quieras.',
  explicacion: [
    'Divoox te manda avisos con las novedades que te sirven: una función nueva, un arreglo, un cambio en tu ciudad o un recordatorio importante. Te llegan al celular aunque tengas la app cerrada.',
    'Cada aviso queda guardado en «Avisos», en la barra de abajo de Divoox Driver. El número rojo cuenta lo que todavía no viste y se va a cero al abrir la bandeja.',
    'Toca un aviso para leerlo entero. Algunos traen una imagen y un botón que te lleva directo a la pantalla de la que habla, por ejemplo «Cambiar mi foto» o «Recargar saldo».',
    `Para no molestarte, te llegan como mucho ${dos} avisos al celular por día. Si hay más, igual los ves en «Avisos». Solo un aviso urgente puede pasar de ahí.`,
    'Los avisos llegan en el idioma de tu cuenta.',
  ],
  capturas: [
    {
      src: '/docs/driver-avisos-bandeja-es.webp',
      alt: 'La bandeja «Avisos» de Divoox Driver con un aviso de Divoox sin leer.',
      pie: 'Lo nuevo lleva su punto; lo que ya leíste queda en gris.',
    },
    {
      src: '/docs/driver-avisos-abierto-es.webp',
      alt: 'Un aviso de Divoox abierto en Divoox Driver, con el texto completo y el botón «Cambiar mi foto».',
      pie: 'Al tocarlo se abre entero, con su botón.',
    },
  ],
  preguntas: [
    '¿Dónde veo las novedades de Divoox?',
    '¿Por qué me llegó un aviso de Divoox?',
    '¿Cuántos avisos me pueden llegar por día?',
    '¿Cómo dejo de ver el número rojo de avisos?',
  ],
  pasos: [
    'Permite los avisos de Divoox Driver la primera vez que abras la app.',
    'Cuando te llegue un aviso, tócalo: se abre «Avisos» con ese aviso abierto.',
    'Si no lo tocaste, entra a «Avisos» en la barra de abajo cuando quieras.',
    'Toca el aviso para leerlo entero y, si trae botón, tócalo para ir a esa pantalla.',
  ],
};

const EN: Guia = {
  id: 'divoox-notices',
  titulo: 'Divoox notices: updates for drivers',
  resumen:
    'When there is something new in the app or something changes for you, Divoox sends a notification to your phone and keeps it in “Inbox” in Divoox Driver, so you can read it whenever you want.',
  explicacion: [
    'Divoox sends you notices with updates that matter to you: a new feature, a fix, a change in your city or an important reminder. They reach your phone even when the app is closed.',
    'Every notice stays in “Inbox,” in the bottom bar of Divoox Driver. The red number counts what you haven’t seen yet and goes to zero when you open it.',
    'Tap a notice to read all of it. Some include an image and a button that takes you straight to the screen it talks about, like “Change my photo” or “Add balance.”',
    `To avoid bothering you, you get at most ${two} notices on your phone per day. If there are more, you still see them in “Inbox.” Only an urgent notice can go past that.`,
    'Notices arrive in your account’s language.',
  ],
  capturas: [
    {
      src: '/docs/driver-avisos-bandeja-en.webp',
      alt: 'The “Inbox” screen in Divoox Driver with an unread Divoox notice.',
      pie: 'New notices have a dot; the ones you already read turn gray.',
    },
    {
      src: '/docs/driver-avisos-abierto-en.webp',
      alt: 'A Divoox notice opened in Divoox Driver, with the full text and the “Change my photo” button.',
      pie: 'Tap it to open the full notice, with its button.',
    },
  ],
  preguntas: [
    'Where do I see updates from Divoox?',
    'Why did I get a notice from Divoox?',
    'How many notices can I get per day?',
    'How do I clear the red number on my inbox?',
  ],
  pasos: [
    'Allow Divoox Driver notifications the first time you open the app.',
    'When a notice arrives, tap it: “Inbox” opens with that notice open.',
    'If you didn’t tap it, open “Inbox” in the bottom bar whenever you want.',
    'Tap the notice to read all of it and, if it has a button, tap it to go to that screen.',
  ],
};

export const GUIA_AVISOS_DIVOOX: Record<Idioma, Guia> = { es: ES, en: EN };

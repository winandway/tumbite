import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-LLEGUE-LEJOS-HONESTO (17 dic 2026) — todos los países, Moto, Carro y Envíos. La guía pública
 * «Tu conductor dice que llegó, pero se ve lejos» (pasajero, sección «Para pedir»), en español e
 * inglés. Las capturas son de la app real (recorrido `e2e/recorrido/llegueLejos.spec.ts`) y se pasan a
 * `apps/panel/public/docs/recorrido-llegue-lejos-<nombre>-<es|en>.webp` con `npm run recorrido:docs`.
 * Del lado del conductor la pregunta es una ventana del sistema (no se puede capturar): va en texto.
 */
export const CAPTURAS_LLEGUE_LEJOS = {
  es: ['pasajero-es', 'confirmada-es'],
  en: ['pasajero-en'],
} as const;

const foto = (nombre: string, alt: string, pie: string): Captura => ({
  src: `/docs/recorrido-llegue-lejos-${nombre}.webp`,
  alt,
  pie,
});

const ES: Guia = {
  id: 'ride-driver-says-arrived',
  titulo: 'Tu conductor dice que llegó, pero se ve lejos',
  resumen:
    'A veces el conductor marca «Llegué» sin estar todavía en tu punto. Te lo decimos con claridad, te mostramos a cuántos metros está y la espera no corre hasta que de verdad esté contigo.',
  explicacion: [
    'En una calle con mala señal, en un conjunto cerrado o en una universidad, el conductor a veces marca «Llegué» desde la entrada o desde la cuadra de al lado. Cuando está a más de 300 metros de tu punto, la pantalla no dice «Tu conductor llegó»: dice «Tu conductor dice que llegó» y debajo te muestra a cuántos metros está.',
    'Mientras no esté en tu punto, no se cuenta la espera ni se cobra nada por esperar. Si lo ves llegar, toca «Ya lo veo»: desde ese momento empieza tu espera gratis, igual que siempre. Si su ubicación confirma que ya está a menos de 300 metros, empieza sola, sin que toques nada.',
    'Del lado del conductor, si desliza «Llegué» y está lejos del punto, la app le pregunta «Estás a 450 m del punto. ¿Llegaste?» antes de avisarte. Puede decir Sí o No.',
    'Mientras el conductor viene, también ves cuántos minutos y a cuántos kilómetros está, y cuando ya está cerca la pantalla dice «Tu conductor está llegando». El mapa se queda dentro de la app: tocarlo no te saca a otra aplicación.',
  ],
  capturas: [
    foto(
      'pasajero-es',
      'La pantalla del viaje con el título «Tu conductor dice que llegó» y una tarjeta que dice «Está a 600 m de tu punto» con el botón «Ya lo veo».',
      'El conductor marcó «Llegué» a 600 m: te lo decimos y no corre la espera.',
    ),
    foto(
      'confirmada-es',
      'La pantalla del viaje después de tocar «Ya lo veo»: «Tu conductor te espera · espera gratis 5:00».',
      'Después de «Ya lo veo» empieza tu espera gratis.',
    ),
  ],
  preguntas: [
    '¿Por qué dice «Tu conductor dice que llegó» y no «llegó»?',
    '¿Me cobran espera si el conductor marcó «Llegué» lejos?',
    '¿Qué hago si ya veo al conductor?',
    '¿Puedo ver a qué distancia viene mi conductor?',
  ],
  pasos: [
    'Mira el título de tu viaje: si dice «Tu conductor dice que llegó», todavía no está en tu punto.',
    'Revisa a cuántos metros está y mira el mapa.',
    'Si ya lo ves, toca «Ya lo veo»: empieza tu espera gratis.',
    'Si no lo ves, espera: no se cobra nada hasta que de verdad esté contigo. Puedes escribirle desde el chat del viaje.',
  ],
  nota: 'El PIN de tu viaje no cambia: dáselo al conductor cuando se encuentren.',
};

const EN: Guia = {
  id: 'ride-driver-says-arrived',
  titulo: 'Your driver says they arrived, but they look far',
  resumen:
    'Sometimes a driver taps “Arrived” before reaching your pickup. We tell you plainly, show you how far they are, and the wait doesn’t start until they’re really with you.',
  explicacion: [
    'On a street with weak signal, inside a gated community or on a campus, a driver sometimes taps “Arrived” from the gate or the next block. When they’re more than 300 meters from your pickup, the screen doesn’t say “Your driver has arrived”: it says “Your driver says they arrived” and shows how many meters away they are.',
    'Until they’re at your pickup, the wait doesn’t count and nothing is charged for waiting. If you see them arrive, tap “I see them”: your free wait starts right then, just like always. If their location confirms they’re within 300 meters, it starts by itself, without you tapping anything.',
    'On the driver’s side, if they slide “Arrived” while far from the pickup, the app asks “You’re 450 m from the pickup. Did you arrive?” before telling you. They can answer Yes or No.',
    'While your driver is on the way you also see how many minutes and how far away they are, and when they’re close the screen says “Your driver is arriving.” The map stays inside the app: tapping it doesn’t take you to another app.',
  ],
  capturas: [
    foto(
      'pasajero-en',
      'The ride screen titled “Your driver says they arrived” with a card saying “They are 600 m from your pickup point” and the “I see them” button.',
      'The driver tapped “Arrived” 600 m away: we tell you, and the wait doesn’t run.',
    ),
  ],
  preguntas: [
    'Why does it say “Your driver says they arrived” instead of “arrived”?',
    'Am I charged for waiting if the driver tapped “Arrived” from far away?',
    'What do I do if I can already see my driver?',
    'Can I see how far my driver is?',
  ],
  pasos: [
    'Look at the title of your ride: if it says “Your driver says they arrived,” they aren’t at your pickup yet.',
    'Check how many meters away they are and look at the map.',
    'If you can see them, tap “I see them”: your free wait starts.',
    'If you can’t see them, hold on: nothing is charged until they’re really with you. You can message them from the ride chat.',
  ],
  nota: 'Your ride PIN doesn’t change: give it to your driver when you meet.',
};

export const GUIA_LLEGUE_LEJOS: Record<Idioma, Guia> = { es: ES, en: EN };

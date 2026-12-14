import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-RANGO-FUNDADOR (14 dic 2026, Richard por Gerencia) — todos los países. La guía pública del rango
 * permanente de «Conductor fundador» («Para conductores»), en español e inglés. Sin topes, sin cifras
 * internas y sin nada del panel de operaciones (C-DOCS-SIN-INTERNO): el tope de cada ciudad vive en
 * la ayuda interna. Las capturas viven en el almacén (C-CAPTURAS-ALMACEN) y las toma
 * `scripts/recorrido/capturas-rango-fundador.mjs` (con una ciudad de ejemplo: C-DOCS-SIN-DATOS-REALES).
 */
export const CAPTURAS_RANGO_FUNDADOR = ['cuenta', 'perfil'] as const;

const foto = (
  nombre: (typeof CAPTURAS_RANGO_FUNDADOR)[number],
  idioma: Idioma,
  alt: string,
  pie: string,
): Captura => ({ src: `/docs/rango-fundador-${nombre}-${idioma}.webp`, alt, pie });

const ES: Guia = {
  id: 'founding-driver-rank',
  titulo: 'Conductor fundador: el rango de los primeros de tu ciudad',
  resumen:
    'Los primeros conductores aprobados de cada ciudad llevan el rango de «Conductor fundador», con su número dentro de la ciudad. Es un rango para siempre: no se pierde.',
  explicacion: [
    'Cuando Divoox abre en una ciudad, los primeros conductores que el equipo aprueba reciben el rango de «Conductor fundador». Cuenta el orden de aprobación, no el día en que te registraste.',
    'Cada fundador tiene su número dentro de su ciudad. Por ejemplo: «Conductor fundador #27 · Ciudad Ejemplo». Ese número es solo tuyo y no cambia.',
    'Lo ves en Divoox Driver, en «Cuenta», arriba de todo, con la frase «Fuiste de los primeros en mover tu ciudad con Divoox». También aparece en «Así te ven los pasajeros».',
    'Cuando te asignan un viaje, el pasajero ve en tu perfil la cinta «Conductor fundador» con tu número y la frase «De los primeros conductores de Divoox» en tu ciudad.',
    'El rango es permanente. No se quita, aunque pase el tiempo o lleguen muchos conductores nuevos.',
    'Cada ciudad tiene un número de cupos de fundador. Cuando se llenan, los conductores que se aprueban después tienen su perfil de siempre.',
  ],
  capturas: [
    foto(
      'cuenta',
      'es',
      'La pantalla Cuenta de Divoox Driver con la tarjeta negra «Conductor fundador», el número 27 en un círculo rojo, «Conductor fundador #27 · Ciudad Ejemplo» y la frase de orgullo.',
      'Tu rango, arriba de todo en «Cuenta».',
    ),
    foto(
      'perfil',
      'es',
      'El perfil del conductor tal como lo ve el pasajero, con la cinta roja «Conductor fundador #27 · Ciudad Ejemplo» debajo del nombre y el vehículo.',
      'Así lo ve el pasajero en tu perfil.',
    ),
  ],
  preguntas: [
    '¿Qué es un Conductor fundador?',
    '¿Cómo sé si soy Conductor fundador?',
    '¿Qué significa el número de mi rango?',
    '¿Puedo perder el rango de Conductor fundador?',
    '¿El pasajero ve que soy Conductor fundador?',
  ],
  pasos: [
    'Abre Divoox Driver y actualízalo a la última versión.',
    'Toca «Cuenta».',
    'Si eres fundador, arriba ves la tarjeta «Conductor fundador» con tu número y tu ciudad.',
    'Toca «Así te ven los pasajeros» para ver la cinta en tu perfil.',
  ],
  nota: 'Si no ves la tarjeta, tu ciudad ya llenó sus cupos de fundador antes de tu aprobación. Tu perfil sigue igual que siempre.',
};

const EN: Guia = {
  id: 'founding-driver-rank',
  titulo: 'Founding driver: the rank of the first drivers in your city',
  resumen:
    'The first approved drivers in each city hold the “Founding driver” rank, with their number within the city. It is a permanent rank: you never lose it.',
  explicacion: [
    'When Divoox opens in a city, the first drivers the team approves get the “Founding driver” rank. What counts is the order of approval, not the day you signed up.',
    'Each founder has their own number within their city. For example: “Founding driver #27 · Sample City.” That number is yours alone and never changes.',
    'You see it in Divoox Driver, at the very top of “Account,” with the line “You were one of the first to move your city with Divoox.” It also shows in “How riders see you.”',
    'When you are assigned a ride, the rider sees the “Founding driver” ribbon with your number on your profile, along with “One of the first Divoox drivers” in your city.',
    'The rank is permanent. It is never taken away, no matter how much time passes or how many new drivers join.',
    'Each city has a set number of founder spots. Once they are filled, drivers approved after that keep the usual profile.',
  ],
  capturas: [
    foto(
      'cuenta',
      'en',
      'The Account screen in Divoox Driver with the black “Founding driver” card, the number 27 in a red circle, “Founding driver #27 · Sample City” and the pride line.',
      'Your rank, at the very top of “Account.”',
    ),
    foto(
      'perfil',
      'en',
      'The driver profile as the rider sees it, with the red “Founding driver #27 · Sample City” ribbon under the name and vehicle.',
      'How the rider sees it on your profile.',
    ),
  ],
  preguntas: [
    'What is a Founding driver?',
    'How do I know if I am a Founding driver?',
    'What does the number on my rank mean?',
    'Can I lose the Founding driver rank?',
    'Can riders see that I am a Founding driver?',
  ],
  pasos: [
    'Open Divoox Driver and update it to the latest version.',
    'Tap “Account.”',
    'If you are a founder, you see the “Founding driver” card at the top with your number and city.',
    'Tap “How riders see you” to see the ribbon on your profile.',
  ],
  nota: 'If you don’t see the card, your city filled its founder spots before you were approved. Your profile stays the same as always.',
};

export const GUIA_RANGO_FUNDADOR: Record<Idioma, Guia> = { es: ES, en: EN };

import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-MOTORRATON (9 dic 2026, orden de Richard por Gerencia) — Venezuela. La guía pública del
 * conductor «Registrar tu motorratón» (sección «Repartidores»), en español e inglés.
 *
 * Las capturas REALES las toma `scripts/recorrido/capturas-motorraton.mjs` contra el servidor local
 * del recorrido: en español, una cuenta de Venezuela (donde «Motorratón» aparece); en inglés, una
 * cuenta de Novi, Michigan, con la pantalla de Estados Unidos, que es la que ve quien lee en inglés
 * (C-CAPTURAS-POR-IDIOMA; la guía en inglés dice dónde existe la opción, como las de Perú).
 * `npm run recorrido:docs` las deja en `apps/panel/public/docs/recorrido-motorraton-<nombre>-<es|en>.webp`.
 * Ninguna guía sin capturas: entra en Docs SOLO cuando `MOTORRATON_PUBLICADA` es true;
 * `motorraton.test.ts` se pone en rojo si las capturas existen y la guía sigue sin publicar, o al revés.
 */
export const MOTORRATON_PUBLICADA = true;

/** Los nombres de las capturas de la guía, en su orden. */
export const CAPTURAS_MOTORRATON = ['tipos', 'datos'] as const;

const foto = (
  nombre: (typeof CAPTURAS_MOTORRATON)[number],
  idioma: Idioma,
  alt: string,
  pie: string,
): Captura => ({
  src: `/docs/recorrido-motorraton-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

const ES: Guia = {
  id: 'drive-small-motorcycle',
  titulo: 'Registrar tu motorratón',
  resumen:
    'Si trabajas con una moto pequeña tipo scooter, elige «Motorratón» al agregar tu vehículo: es una moto más y recibes viajes de Moto y envíos.',
  explicacion: [
    'En Divoox Driver, al agregar tu vehículo, junto a Moto aparece «Motorratón»: la moto pequeña tipo scooter, de 100 a 150 cc.',
    'El motorratón es una moto más: haces viajes de Moto y envíos, y te pedimos los mismos papeles y fotos que a cualquier moto.',
    'La marca y el modelo los escribes tú, tal como salen en el título o carnet de circulación. No hay una lista cerrada: si tu modelo es poco conocido, igual lo registras.',
    '«Motorratón» aparece en los países donde Divoox lo ofrece. Si no lo ves, elige «Moto».',
  ],
  capturas: [
    foto(
      'tipos',
      'es',
      'La pantalla «¿Con qué vas a trabajar?» de Divoox Driver con «Motorratón» elegido, al lado de Moto, y el aviso de que es una moto más.',
      'Tocas «Motorratón»: recibes viajes de Moto y envíos.',
    ),
    foto(
      'datos',
      'es',
      'El paso «Datos de tu motorratón» con la marca, el modelo, el año, el color y la placa escritos a mano.',
      'La marca y el modelo los escribes tú.',
    ),
  ],
  preguntas: [
    '¿Cómo registro mi motorratón?',
    '¿Qué hago si mi modelo de moto no aparece?',
    '¿Con un motorratón puedo hacer viajes de Moto?',
  ],
  pasos: [
    'En Divoox Driver, toca «Cuenta» y entra a tu vehículo para agregar uno nuevo.',
    'Toca «Motorratón» y luego «Siguiente».',
    'Escribe la marca, el modelo, el año, el color y la placa.',
    'Toma la foto del frente y la de la placa, sube los papeles y envíalos a revisión.',
  ],
  nota: 'Nuestro equipo revisa tu motorratón como cualquier moto y te avisa apenas quede aprobado.',
};

const EN: Guia = {
  id: 'drive-small-motorcycle',
  titulo: 'Register a scooter or small motorcycle',
  resumen:
    'If you ride a small step-through motorcycle or scooter, choose “Scooter / small motorcycle” when you add your vehicle, in the countries where it is offered: it counts as a motorbike for rides and deliveries.',
  explicacion: [
    'In Divoox Driver, in the countries where it is offered, when you add your vehicle, “Scooter / small motorcycle” shows up next to Motorbike: a small step-through motorcycle or scooter, 100 to 150 cc.',
    'It counts as a motorbike: you do motorbike rides and deliveries, and it needs the same documents and photos as any motorbike.',
    'You type the make and model yourself, as they appear on the registration. There is no closed list: a less common model can be registered too.',
    'The option shows up only in the countries where Divoox offers it. In the United States, choose Motorbike.',
  ],
  capturas: [
    foto(
      'tipos',
      'en',
      'The “What will you work with?” screen in Divoox Driver in the United States, with Motorbike selected.',
      'In the United States you choose Motorbike. Where it is offered, “Scooter / small motorcycle” appears next to it.',
    ),
    foto(
      'datos',
      'en',
      'The “Your motorbike details” step with the make, model, year, color, and license plate typed in.',
      'You type the make and model yourself.',
    ),
  ],
  preguntas: [
    'How do I register a scooter or small motorcycle?',
    'What do I do if my motorbike model isn’t listed?',
    'Can I do motorbike rides with a small motorcycle?',
  ],
  pasos: [
    'In Divoox Driver, tap “Account” and open your vehicle to add a new one.',
    'Tap “Scooter / small motorcycle” (in the United States, “Motorbike”) and then “Next.”',
    'Enter the make, model, year, color, and license plate.',
    'Take the front and plate photos, upload the documents, and send them for review.',
  ],
  nota: 'Our team reviews it like any motorbike and lets you know as soon as it is approved.',
};

export const GUIA_MOTORRATON: Record<Idioma, Guia> = { es: ES, en: EN };

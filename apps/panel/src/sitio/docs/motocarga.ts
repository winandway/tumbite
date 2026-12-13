import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-MOTOCARGA (13 dic 2026, orden de Richard por Gerencia) — Venezuela. Las guías públicas de la
 * Motocarga (moto de tres ruedas con cajón de carga), en español e inglés:
 * - «Pedir una Motocarga» (sección «Pedir»): para lo que no cabe en una moto, con su propio precio;
 * - «Registrar tu motocarga» (sección «Repartidores»): se registra como una moto, con sus papeles.
 *
 * Las capturas REALES las toma `scripts/recorrido/capturas-motocarga.mjs` contra el servidor local del
 * recorrido: en español, cuentas de Venezuela (donde existe la Motocarga); en inglés, cuentas de Novi,
 * Michigan, con las pantallas de Estados Unidos, que son las que ve quien lee en inglés
 * (C-CAPTURAS-POR-IDIOMA; la guía en inglés dice dónde existe la opción, como la del motorratón).
 * Ninguna guía sin capturas: entran en Docs SOLO cuando `MOTOCARGA_PUBLICADA` es true;
 * `motocarga.test.ts` se pone en rojo si las capturas existen y las guías siguen sin publicar, o al revés.
 */
export const MOTOCARGA_PUBLICADA = true;

/** Los nombres de las capturas, en su orden. */
export const CAPTURAS_MOTOCARGA = ['cliente-pedir', 'driver-tipos'] as const;

const foto = (
  nombre: (typeof CAPTURAS_MOTOCARGA)[number],
  idioma: Idioma,
  alt: string,
  pie: string,
): Captura => ({
  src: `/docs/recorrido-motocarga-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

type Par = { cliente: Guia; conductor: Guia };

const ES: Par = {
  cliente: {
    id: 'order-cargo-trike',
    titulo: 'Pedir una Motocarga',
    resumen:
      'La Motocarga es una moto de tres ruedas con cajón de carga: para lo que no cabe en una moto. Cuesta más que una moto y menos que un carro.',
    explicacion: [
      'Al pedir Moto o Carro, en la fila «Carga y mudanzas» la primera opción es «Motocarga».',
      'Sirve para cajas, compras grandes, una silla, un ventilador: lo que no cabe en una moto pero no necesita un camión.',
      'Tiene su propio precio, entre el de la moto y el del carro de tu ciudad. Lo ves completo antes de confirmar.',
      'Como en un envío, escribes qué vas a llevar y quién lo recibe. Esa persona recibe un mensaje con el PIN de entrega y el enlace para seguir la motocarga.',
      'La Motocarga aparece en las ciudades donde Divoox la ofrece.',
    ],
    capturas: [
      foto(
        'cliente-pedir',
        'es',
        'La pantalla de Motocarga en la app Divoox con el dibujo de la motocarga, la línea «Para lo que no cabe en una moto» y su precio.',
        'Ves la Motocarga con su precio antes de confirmar.',
      ),
    ],
    preguntas: [
      '¿Qué es una Motocarga?',
      '¿Cuánto cuesta una Motocarga?',
      '¿Cómo pido una Motocarga para llevar cajas?',
    ],
    pasos: [
      'En la app Divoox, toca Moto o Carro.',
      'En «Carga y mudanzas», toca «Motocarga».',
      'Elige dónde se recoge y a dónde va.',
      'Escribe qué vas a llevar y quién lo recibe.',
      'Revisa el precio, elige cómo pagas y confirma.',
    ],
    nota: 'El conductor toma una foto de la carga al recogerla. Tenla lista para que el viaje empiece a tiempo.',
  },
  conductor: {
    id: 'drive-cargo-trike',
    titulo: 'Registrar tu motocarga',
    resumen:
      'Si trabajas con una moto de tres ruedas con cajón de carga, elige «Motocarga» al agregar tu vehículo: recibes los pedidos de Motocarga, de comida y envíos.',
    explicacion: [
      'En Divoox Driver, al agregar tu vehículo, junto a Moto aparece «Motocarga»: la moto de tres ruedas con cajón de carga.',
      'Te pedimos los mismos papeles y fotos que a cualquier moto.',
      'Con tu motocarga recibes los pedidos de Motocarga, que tienen su propio precio, además de comida y envíos. No lleva pasajeros.',
      'La marca y el modelo los escribes tú, tal como salen en el título o carnet de circulación.',
      '«Motocarga» aparece en los países donde Divoox la ofrece. Si no la ves, elige «Moto».',
    ],
    capturas: [
      foto(
        'driver-tipos',
        'es',
        'La pantalla «¿Con qué vas a trabajar?» de Divoox Driver con «Motocarga» elegida, al lado de Moto, y el aviso de que no lleva pasajeros.',
        'Tocas «Motocarga»: recibes pedidos de Motocarga, comida y envíos.',
      ),
    ],
    preguntas: [
      '¿Cómo registro mi motocarga?',
      '¿Con una motocarga puedo llevar pasajeros?',
      '¿Qué papeles pide una motocarga?',
    ],
    pasos: [
      'En Divoox Driver, toca «Cuenta» y entra a tu vehículo para agregar uno nuevo.',
      'Toca «Motocarga» y luego «Siguiente».',
      'Escribe la marca, el modelo, el año, el color y la placa.',
      'Toma la foto del frente y la de la placa, sube los papeles y envíalos a revisión.',
    ],
    nota: 'Nuestro equipo revisa tu motocarga como cualquier moto y te avisa apenas quede aprobada.',
  },
};

const EN: Par = {
  cliente: {
    id: 'order-cargo-trike',
    titulo: 'Order a Cargo trike',
    resumen:
      'A Cargo trike is a three-wheel motorcycle with a cargo box, for what won’t fit on a motorbike. In the countries where it is offered, it costs more than a motorbike and less than a car.',
    explicacion: [
      'In the countries where it is offered, “Cargo trike” is the first option in the “Cargo and moving” row when you order a motorbike or a car.',
      'It is for boxes, a big grocery run, a chair or a fan: what won’t fit on a motorbike but doesn’t need a truck.',
      'It has its own price, between the motorbike and the car price of your city. You see the full price before you confirm.',
      'As with a delivery, you tell us what you are sending and who receives it. They get a text with the delivery PIN and a link to follow it.',
      'In the United States, the “Cargo and moving” row shows pickups, vans and trucks.',
    ],
    capturas: [
      foto(
        'cliente-pedir',
        'en',
        'The Divoox app in the United States with the “Cargo and moving” row: pickup, van and trucks.',
        'In the United States you choose from pickups, vans and trucks. Where it is offered, “Cargo trike” comes first.',
      ),
    ],
    preguntas: [
      'What is a Cargo trike?',
      'How much does a Cargo trike cost?',
      'How do I order a Cargo trike to move boxes?',
    ],
    pasos: [
      'In the Divoox app, tap Motorbike or Car.',
      'In “Cargo and moving,” tap “Cargo trike.”',
      'Choose the pickup and the drop-off.',
      'Tell us what you are sending and who receives it.',
      'Check the price, choose how you pay, and confirm.',
    ],
    nota: 'The driver takes a photo of the cargo at pickup. Have it ready so the trip starts on time.',
  },
  conductor: {
    id: 'drive-cargo-trike',
    titulo: 'Register a cargo trike',
    resumen:
      'If you ride a three-wheel motorcycle with a cargo box, choose “Cargo trike” when you add your vehicle, in the countries where it is offered: you get Cargo trike jobs, food orders and deliveries.',
    explicacion: [
      'In Divoox Driver, in the countries where it is offered, “Cargo trike” shows up next to Motorbike when you add your vehicle.',
      'It needs the same documents and photos as any motorbike.',
      'With a cargo trike you get Cargo trike jobs, which have their own price, plus food orders and deliveries. It doesn’t carry passengers.',
      'You type the make and model yourself, as they appear on the registration.',
      'The option shows up only in the countries where Divoox offers it. In the United States, choose Motorbike.',
    ],
    capturas: [
      foto(
        'driver-tipos',
        'en',
        'The “What will you work with?” screen in Divoox Driver in the United States, with Motorbike selected.',
        'In the United States you choose Motorbike. Where it is offered, “Cargo trike” appears next to it.',
      ),
    ],
    preguntas: [
      'How do I register a cargo trike?',
      'Can I carry passengers with a cargo trike?',
      'What documents does a cargo trike need?',
    ],
    pasos: [
      'In Divoox Driver, tap “Account” and open your vehicle to add a new one.',
      'Tap “Cargo trike” (in the United States, “Motorbike”) and then “Next.”',
      'Enter the make, model, year, color, and license plate.',
      'Take the front and plate photos, upload the documents, and send them for review.',
    ],
    nota: 'Our team reviews it like any motorbike and lets you know as soon as it is approved.',
  },
};

export const GUIAS_MOTOCARGA: Record<Idioma, Par> = { es: ES, en: EN };

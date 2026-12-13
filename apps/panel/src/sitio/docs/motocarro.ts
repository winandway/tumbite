import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-MOTOCARRO (13 dic 2026, orden de Richard por Gerencia) — Venezuela. Las guías públicas del
 * Motocarro (la moto de tres ruedas cerrada, con techo: lleva pasajeros y carga), en español e inglés:
 * - «Pedir un Motocarro» (sección «Pedir»): al pedir Moto o Carro, su propia opción con su precio;
 * - «Registrar tu motocarro» (sección «Repartidores»): se registra con los papeles de una moto y dice
 *   cuántos pasajeros caben.
 * Reemplaza a la guía del motorratón (C-MOTORRATON, retirado: una moto pequeña es una «Moto»).
 *
 * Las capturas REALES las toma `scripts/recorrido/capturas-motocarro.mjs` contra el servidor local del
 * recorrido: en español, cuentas de Venezuela (donde existe el Motocarro); en inglés, cuentas de Novi,
 * Michigan, con las pantallas de Estados Unidos (C-CAPTURAS-POR-IDIOMA; la guía en inglés dice dónde
 * existe la opción). Ninguna guía sin capturas: entran en Docs SOLO cuando `MOTOCARRO_PUBLICADA` es
 * true; `motocarro.test.ts` se pone en rojo si las capturas existen y las guías siguen sin publicar, o
 * al revés.
 */
export const MOTOCARRO_PUBLICADA = true;

/** Los nombres de las capturas, en su orden. */
export const CAPTURAS_MOTOCARRO = ['cliente-opcion', 'cliente-pedir', 'driver-tipos'] as const;

const foto = (
  nombre: (typeof CAPTURAS_MOTOCARRO)[number],
  idioma: Idioma,
  alt: string,
  pie: string,
): Captura => ({
  src: `/docs/recorrido-motocarro-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

type Par = { cliente: Guia; conductor: Guia };

const ES: Par = {
  cliente: {
    id: 'order-covered-trike',
    titulo: 'Pedir un Motocarro',
    resumen:
      'El Motocarro es una moto de tres ruedas cerrada, con techo: viajas bajo techo y caben varios pasajeros, con sus bolsas o paquetes.',
    explicacion: [
      'Al pedir Moto o Carro, debajo del tipo de viaje aparece «Motocarro», con la línea «Viaja bajo techo, caben varios».',
      'Tócalo y se abre el pedido de Motocarro con la misma recogida y el mismo destino que ya escribiste.',
      'Tiene su propio precio, entre el de la moto y el del carro de tu ciudad. Lo ves completo antes de confirmar.',
      'Cuando el conductor acepta, ves su motocarro y cuántos puestos tiene.',
      'El Motocarro aparece en las ciudades donde Divoox lo ofrece.',
    ],
    capturas: [
      foto(
        'cliente-opcion',
        'es',
        'La pantalla de Moto en la app Divoox con la opción «Motocarro» debajo del tipo de viaje, con su dibujo y la línea «Viaja bajo techo, caben varios».',
        'Al pedir Moto o Carro, el Motocarro es su propia opción.',
      ),
      foto(
        'cliente-pedir',
        'es',
        'La pantalla de Motocarro en la app Divoox con el dibujo del motocarro, «Viaja bajo techo, caben varios» y su precio.',
        'Ves el Motocarro con su precio antes de confirmar.',
      ),
    ],
    preguntas: [
      '¿Qué es un Motocarro?',
      '¿Cuántas personas caben en un Motocarro?',
      '¿Cómo pido un Motocarro?',
    ],
    pasos: [
      'En la app Divoox, toca Moto o Carro.',
      'Elige dónde te recogen y a dónde vas.',
      'Debajo del tipo de viaje, toca «Motocarro».',
      'Revisa el precio, elige cómo pagas y confirma.',
    ],
    nota: 'Si en tu ciudad todavía no hay conductores con motocarro, toca «Avísame» y te escribimos apenas haya.',
  },
  conductor: {
    id: 'drive-covered-trike',
    titulo: 'Registrar tu motocarro',
    resumen:
      'Si trabajas con una moto de tres ruedas cerrada, con techo, elige «Motocarro» al agregar tu vehículo: recibes viajes de Motocarro con pasajeros, pedidos de Motocarga y envíos.',
    explicacion: [
      'En Divoox Driver, al agregar tu vehículo, justo después de Moto aparece «Motocarro»: la moto de tres ruedas cerrada, con techo, que lleva pasajeros y carga.',
      'Te pedimos los mismos papeles y fotos que a cualquier moto.',
      'Dices cuántos pasajeros caben, sin contarte a ti. Ese número es el que ve quien pide el viaje.',
      'Con tu motocarro recibes los viajes de Motocarro, con su propio precio, y también los pedidos de Motocarga y los envíos.',
      '«Motocarro» aparece en los países donde Divoox lo ofrece. Si tu moto es de dos ruedas, elige «Moto».',
    ],
    capturas: [
      foto(
        'driver-tipos',
        'es',
        'La pantalla «¿Con qué vas a trabajar?» de Divoox Driver con «Motocarro» elegido, el aviso de lo que hace y los puestos para pasajeros.',
        'Tocas «Motocarro» y dices cuántos pasajeros caben.',
      ),
    ],
    preguntas: [
      '¿Cómo registro mi motocarro?',
      '¿Qué papeles pide un motocarro?',
      '¿Con un motocarro puedo hacer envíos?',
    ],
    pasos: [
      'En Divoox Driver, toca «Cuenta» y entra a tu vehículo para agregar uno nuevo.',
      'Toca «Motocarro» y elige cuántos pasajeros caben.',
      'Escribe la marca, el modelo, el año, el color y la placa.',
      'Toma la foto del frente y la de la placa, sube los papeles y envíalos a revisión.',
    ],
    nota: 'Nuestro equipo revisa tu motocarro como cualquier moto y te avisa apenas quede aprobado.',
  },
};

const EN: Par = {
  cliente: {
    id: 'order-covered-trike',
    titulo: 'Order a Covered trike',
    resumen:
      'A Covered trike is an enclosed three-wheel motorcycle with a roof: you ride under cover, with room for several riders and their bags. It is offered in some countries.',
    explicacion: [
      'In the countries where it is offered, “Covered trike” shows up below the ride type when you order a motorbike or a car, with the line “Ride under a roof, room for several.”',
      'Tap it and the Covered trike order opens with the pickup and drop-off you already entered.',
      'It has its own price, between the motorbike and the car price of your city. You see the full price before you confirm.',
      'When the driver accepts, you see their covered trike and how many seats it has.',
      'In the United States, you choose between a motorbike and a car.',
    ],
    capturas: [
      foto(
        'cliente-opcion',
        'en',
        'The Divoox app in the United States, ordering a ride, with the ride type card.',
        'In the United States you see the ride type for your trip. Where it is offered, “Covered trike” appears below it.',
      ),
    ],
    preguntas: [
      'What is a Covered trike?',
      'How many people fit in a Covered trike?',
      'How do I order a Covered trike?',
    ],
    pasos: [
      'In the Divoox app, tap Motorbike or Car.',
      'Choose your pickup and your destination.',
      'Below the ride type, tap “Covered trike.”',
      'Check the price, choose how you pay, and confirm.',
    ],
    nota: 'If there are no covered trike drivers in your city yet, tap “Notify me” and we will let you know.',
  },
  conductor: {
    id: 'drive-covered-trike',
    titulo: 'Register a covered trike',
    resumen:
      'If you ride an enclosed three-wheel motorcycle with a roof, choose “Covered trike” when you add your vehicle, in the countries where it is offered: you get Covered trike rides, Cargo trike jobs and deliveries.',
    explicacion: [
      'In Divoox Driver, in the countries where it is offered, “Covered trike” shows up right after Motorbike when you add your vehicle.',
      'It needs the same documents and photos as any motorbike.',
      'You tell us how many passengers fit, not counting you. Riders see that number.',
      'With a covered trike you get Covered trike rides, which have their own price, plus Cargo trike jobs and deliveries.',
      'The option shows up only in the countries where Divoox offers it. In the United States, choose Motorbike.',
    ],
    capturas: [
      foto(
        'driver-tipos',
        'en',
        'The “What will you work with?” screen in Divoox Driver in the United States, with Motorbike selected.',
        'In the United States you choose Motorbike. Where it is offered, “Covered trike” appears next to it.',
      ),
    ],
    preguntas: [
      'How do I register a covered trike?',
      'What documents does a covered trike need?',
      'Can I make deliveries with a covered trike?',
    ],
    pasos: [
      'In Divoox Driver, tap “Account” and open your vehicle to add a new one.',
      'Tap “Covered trike” (in the United States, “Motorbike”) and choose how many passengers fit.',
      'Enter the make, model, year, color, and license plate.',
      'Take the front and plate photos, upload the documents, and send them for review.',
    ],
    nota: 'Our team reviews it like any motorbike and lets you know as soon as it is approved.',
  },
};

export const GUIAS_MOTOCARRO: Record<Idioma, Par> = { es: ES, en: EN };

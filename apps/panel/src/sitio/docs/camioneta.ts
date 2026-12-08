import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-CAMIONETA (6 dic 2026, orden de Richard por Gerencia) — todos los países. Las guías públicas de la
 * Camioneta: la del pasajero («Pedir una Camioneta», sección «Para pedir») y la del conductor
 * («Registrar tu camioneta, van o camión», sección «Repartidores»), en español e inglés.
 *
 * Las capturas REALES las toma `scripts/recorrido/capturas-carro.mjs` (español en El Vigía, inglés en
 * Novi, C-CAPTURAS-POR-IDIOMA) y `npm run recorrido:docs` las deja en
 * `apps/panel/public/docs/recorrido-carro-camioneta-<nombre>-v2-<es|en>.webp`. Ninguna guía sin
 * capturas: entran en Docs SOLO cuando `CAMIONETA_PUBLICADA` es true; `camioneta.test.ts` se pone en
 * rojo si las capturas ya existen y la guía sigue sin publicar, o si se publica sin ellas.
 */
export const CAMIONETA_PUBLICADA = true;

/** Los nombres de las capturas de cada guía, en su orden. */
export const CAPTURAS_CAMIONETA = {
  pasajero: ['camioneta-pasajero'],
  conductor: ['camioneta-driver', 'camioneta-driver-van'],
} as const;

const foto = (nombre: string, idioma: Idioma, alt: string, pie: string): Captura => ({
  src: `/docs/recorrido-carro-${nombre}-v2-${idioma}.webp`,
  alt,
  pie,
});

const ES: { pasajero: Guia; conductor: Guia } = {
  pasajero: {
    id: 'ride-suv',
    titulo: 'Pedir una Camioneta para hasta seis personas',
    resumen:
      'Elige Camioneta en «Elige tu carro» cuando van hasta seis personas o llevan más equipaje: ves su precio fijo antes de pedir.',
    explicacion: [
      'Camioneta es el viaje grande de Divoox Carro: te lleva una camioneta de pasajeros o una van con seis plazas o más, aprobada por nuestro equipo.',
      'Aparece en «Elige tu carro» en las ciudades que la tienen, junto a Carro y las demás categorías, cada una con su precio para el mismo recorrido. Si en tu ciudad no aparece, todavía no está disponible ahí.',
      'El precio es fijo: lo ves antes de pedir y no cambia por el tráfico. Cuesta algo más que Carro porque lleva a más personas.',
      'Cuando un conductor acepta, ves su camioneta con el color, las plazas y la placa, y en cuántos minutos llega.',
    ],
    capturas: [
      foto(
        'camioneta-pasajero',
        'es',
        'La lista «Elige tu carro» con Camioneta elegida, su precio fijo y el botón «Pedir Camioneta».',
        'Para seis personas eliges Camioneta y ves su precio antes de pedir.',
      ),
    ],
    preguntas: [
      '¿Cómo pido un carro para seis personas?',
      '¿Qué diferencia hay entre Carro y Camioneta?',
      '¿Por qué no me aparece Camioneta?',
    ],
    pasos: [
      'Abre Viajes y escribe tu destino.',
      'Toca «Ver precio».',
      'En «Elige tu carro», toca «Camioneta».',
      'Revisa el precio y la forma de pago, y toca «Pedir Camioneta».',
    ],
    nota: 'Camioneta lleva hasta seis pasajeros. Si son más, pide dos viajes.',
  },
  conductor: {
    id: 'drive-suv-van-truck',
    titulo: 'Registrar tu camioneta, van o camión',
    resumen:
      'Al registrar tu vehículo eliges si es auto, camioneta de pasajeros, van, pick-up o camión, y cuántas plazas tiene para pasajeros.',
    explicacion: [
      'En Divoox Driver, al registrar un vehículo de cuatro ruedas eliges su tipo: auto, camioneta de pasajeros, van, pick-up de cabina sencilla, pick-up doble cabina, camión 350 de estacas, camión cerrado o camión de mudanza.',
      'También eliges sus plazas para pasajeros, sin contarte a ti. Una camioneta de tres filas de asientos suele tener seis. Con seis plazas o más, además de Carro recibes los viajes de Camioneta.',
      'Los papeles son los mismos del carro: el título o carnet de circulación, la póliza, la que cubre a los pasajeros donde tu país la pide, y las fotos del vehículo.',
      'La pick-up doble cabina, de cuatro puertas, lleva pasajeros según sus plazas y también carga. La pick-up de cabina sencilla y los camiones son de carga: quedan registrados con sus papeles y no reciben viajes de pasajeros. Donde Carga y mudanzas está abierta, la activas en tus servicios: recibes los pedidos de tu tamaño y, si quieres, también los de vehículos más chicos. Cada pedido dice qué vehículo pidieron y cuántos ayudantes van.',
      'Si tu camioneta quedó registrada como auto, escríbele a soporte y nuestro equipo corrige el tipo sin que pierdas tu aprobación.',
    ],
    capturas: [
      foto(
        'camioneta-driver',
        'es',
        'El registro del carro en Divoox Driver con el tipo de vehículo «Camioneta de pasajeros» elegido y sus plazas para pasajeros.',
        'Eliges el tipo de vehículo y sus plazas.',
      ),
      foto(
        'camioneta-driver-van',
        'es',
        'El mismo registro con «Van» elegida y sus plazas para pasajeros.',
        'Una van también lleva pasajeros y recibe los viajes de Camioneta.',
      ),
    ],
    preguntas: [
      '¿Cómo registro mi camioneta en Divoox Driver?',
      '¿Cuántas plazas pongo si mi camioneta tiene tres filas?',
      '¿Puedo registrar un camión o una pick-up?',
      '¿Qué hago si mi camioneta quedó registrada como auto?',
    ],
    pasos: [
      'En Divoox Driver, toca «Cuenta» y entra a tu vehículo para registrar uno nuevo.',
      'Elige el tipo: camioneta de pasajeros, van, pick-up o camión.',
      'Elige sus plazas para pasajeros, sin contarte a ti.',
      'Escribe la marca, el modelo, el año, el color y la placa.',
      'Sube los papeles y las fotos, y envíalos a revisión.',
    ],
    nota: 'Con seis plazas o más recibes también los viajes de Camioneta.',
  },
};

const EN: { pasajero: Guia; conductor: Guia } = {
  pasajero: {
    id: 'ride-suv',
    titulo: 'Request an SUV for up to six people',
    resumen:
      'Choose SUV under “Choose your car” when up to six people ride or you carry more luggage: you see its fixed price before you request.',
    explicacion: [
      'SUV is the large ride of Divoox Car: a passenger SUV or van with six or more seats, approved by our team, takes you.',
      'It shows up under “Choose your car” in cities that offer it, next to Car and the other categories, each with its price for the same route. If you don’t see it, it isn’t available in your city yet.',
      'The price is fixed: you see it before you request and it doesn’t change with traffic. It costs a bit more than Car because it carries more people.',
      'When a driver accepts, you see their SUV with its color, seats, and plate, and how many minutes away it is.',
    ],
    capturas: [
      foto(
        'camioneta-pasajero',
        'en',
        'The “Choose your car” list with SUV selected, its fixed price, and the “Request SUV” button.',
        'For six people, choose SUV and see its price before you request.',
      ),
    ],
    preguntas: [
      'How do I request a car for six people?',
      'What’s the difference between Car and SUV?',
      'Why don’t I see SUV?',
    ],
    pasos: [
      'Open Rides and enter your destination.',
      'Tap “See price.”',
      'Under “Choose your car,” tap “SUV.”',
      'Check the price and how you pay, and tap “Request SUV.”',
    ],
    nota: 'An SUV carries up to six riders. If you are more, request two rides.',
  },
  conductor: {
    id: 'drive-suv-van-truck',
    titulo: 'Register your SUV, van, or truck',
    resumen:
      'When you register your vehicle you choose whether it’s a car, SUV, van, pickup, or truck, and how many passenger seats it has.',
    explicacion: [
      'In Divoox Driver, when you register a four-wheel vehicle you choose its type: car, SUV, van, single-cab pickup, crew-cab pickup, stake-bed truck (350), box truck, or moving truck.',
      'You also choose its passenger seats, not counting you. A three-row SUV usually has six. With six seats or more, you get SUV rides on top of Car rides.',
      'The documents are the same as for a car: the title or registration card, the insurance policy, the rider coverage where your state requires it, and the vehicle photos.',
      'A four-door crew-cab pickup carries riders based on its seats, and cargo too. Single-cab pickups and trucks are for cargo: they stay registered with their documents and don’t get passenger rides. Where Cargo and moving is open, you turn it on in your services: you get requests for your size and, if you want, for smaller vehicles too. Each request shows the vehicle asked for and how many helpers go along.',
      'If your SUV was registered as a car, contact support and our team fixes the type without losing your approval.',
    ],
    capturas: [
      foto(
        'camioneta-driver',
        'en',
        'Car signup in Divoox Driver with the “SUV” vehicle type selected and its passenger seats.',
        'Choose the vehicle type and its seats.',
      ),
      foto(
        'camioneta-driver-van',
        'en',
        'The same signup with “Van” selected and its passenger seats.',
        'A van also carries riders and gets SUV rides.',
      ),
    ],
    preguntas: [
      'How do I register my SUV in Divoox Driver?',
      'How many seats do I choose if my SUV has three rows?',
      'Can I register a truck or a pickup?',
      'What do I do if my SUV was registered as a car?',
    ],
    pasos: [
      'In Divoox Driver, tap “Account” and open your vehicle to register a new one.',
      'Choose the type: SUV, van, pickup, or truck.',
      'Choose its passenger seats, not counting you.',
      'Enter the make, model, year, color, and license plate.',
      'Upload the documents and photos, and send them for review.',
    ],
    nota: 'With six seats or more you also get SUV rides.',
  },
};

export const GUIAS_CAMIONETA: Record<Idioma, { pasajero: Guia; conductor: Guia }> = {
  es: ES,
  en: EN,
};

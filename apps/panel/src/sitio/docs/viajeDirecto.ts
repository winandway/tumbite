import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-VIAJE-DIRECTO (17 dic 2026) — todos los países. Las guías públicas «Pide el viaje directo a tu
 * conductor» (pasajero, sección «Para pedir») y «Tu código para pasajeros» (conductor, sección
 * «Repartidores»), en español e inglés.
 *
 * Las capturas REALES las toma `scripts/recorrido/capturas-viaje-directo.mjs` (español en El Vigía,
 * inglés en Novi, C-CAPTURAS-POR-IDIOMA) y las deja en
 * `apps/panel/public/docs/recorrido-viaje-directo-<nombre>-<es|en>.webp`. Ninguna guía sin capturas:
 * entran en Docs SOLO cuando `VIAJE_DIRECTO_PUBLICADA` es true; `viajeDirecto.test.ts` se pone en
 * rojo si las capturas existen y la guía no está publicada, o al revés.
 */
export const VIAJE_DIRECTO_PUBLICADA = true;

export const CAPTURAS_VIAJE_DIRECTO = [
  'pasajero-fila',
  'pasajero-confirmar',
  'pasajero-elegido',
  'driver-codigo',
  'driver-oferta',
] as const;
type NombreCaptura = (typeof CAPTURAS_VIAJE_DIRECTO)[number];

const foto = (nombre: NombreCaptura, idioma: Idioma, alt: string, pie: string): Captura => ({
  src: `/docs/recorrido-viaje-directo-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

type Guias = { pasajero: Guia; conductor: Guia };

const ES: Guias = {
  pasajero: {
    id: 'direct-ride',
    titulo: 'Pide el viaje directo a tu conductor',
    resumen:
      '¿Ya estás con tu conductor, por ejemplo en la parada? Escribe su código o escanea su QR y el viaje le llega solo a él.',
    explicacion: [
      'Pasa mucho en las paradas: subes al carro o a la moto y el conductor te dice que pidas el viaje por Divoox. Con el código del conductor, ese viaje le llega a él y no a otro conductor que esté cerca.',
      'Cada conductor tiene su código, que son unos pocos números (por ejemplo, 0428). Lo ve en Divoox Driver, en grande y con un QR. Si escaneas el QR con la cámara, Divoox se abre con su código ya puesto.',
      'Antes de pedir ves su foto, su primer nombre, su vehículo y su placa, para que confirmes que es la persona que tienes al lado. Nada más: su teléfono y sus datos siguen protegidos.',
      'El viaje le llega solo a él durante 1 minuto. Si no lo acepta, te avisamos y buscamos enseguida al conductor más cercano. El precio es el mismo de siempre y lo ves antes de pedir.',
      'Funciona cuando el conductor está conectado y junto a tu punto de recogida. Es para salir ya: no sirve para reservar. Cuando acepta tu viaje, queda como tu conductor de confianza para las próximas veces.',
    ],
    capturas: [
      foto(
        'pasajero-fila',
        'es',
        'La pantalla para pedir Moto con el precio del viaje y la línea «¿Ya estás con tu conductor? Pídele el viaje directo con su código».',
        'Al pedir, toca «¿Ya estás con tu conductor?».',
      ),
      foto(
        'pasajero-confirmar',
        'es',
        'La hoja «Pedir directo a tu conductor» con el código 0428 escrito y el conductor encontrado: su primer nombre, su moto y su placa, con los botones «Sí, pedir a» y «No es mi conductor».',
        'Escribe su código y confirma que es él.',
      ),
      foto(
        'pasajero-elegido',
        'es',
        'La pantalla para pedir con «Directo a» y la tarjeta del conductor elegido, y debajo el aviso de que el viaje le llega solo a él por 60 segundos.',
        'Tu viaje le llega solo a él.',
      ),
    ],
    preguntas: [
      '¿Cómo le pido el viaje al conductor que ya está conmigo?',
      '¿Dónde está el código del conductor?',
      '¿Qué pasa si el conductor no acepta?',
      '¿Cuesta más pedir directo?',
    ],
    pasos: [
      'Pide al conductor su código, o escanea su QR con la cámara.',
      'En Divoox, elige a dónde vas y revisa el precio.',
      'Toca «¿Ya estás con tu conductor?», escribe el código y toca «Buscar».',
      'Revisa la foto, el nombre, el vehículo y la placa, y toca «Sí, pedir a» con su nombre.',
      'Pide el viaje como siempre: le llega solo a él.',
    ],
    nota: 'Paga solo el precio que marca Divoox. Si te cobran de más o algo no cuadra, escríbenos desde «Ayuda» en tu viaje.',
  },
  conductor: {
    id: 'rider-code',
    titulo: 'Tu código para pasajeros',
    resumen:
      'Cuando el pasajero ya está contigo, dile tu código: pide el viaje en Divoox y te llega solo a ti.',
    explicacion: [
      'En las paradas pasa todo el tiempo: el pasajero sube contigo y le pides que pida el viaje por Divoox. Con tu código, ese viaje te llega a ti y no a otro conductor que esté cerca.',
      'Tu código está en Divoox Driver, en «Cuenta», en «Mi código para pasajeros». Lo ves en grande, para dictarlo, y con un QR que el pasajero puede escanear con la cámara. También puedes mandarlo por WhatsApp.',
      'Cuando el pasajero lo pide con tu código, la oferta te llega solo a ti durante 1 minuto y dice en grande «Viaje directo» con su nombre. Si no la aceptas, pasa al conductor más cercano; no pierdes nada por eso.',
      'Para recibirlo tienes que estar conectado, libre y junto al punto de recogida. Cada conductor recibe unos pocos viajes directos por hora, para que nadie se salte el turno de los demás.',
      'El precio, la comisión y tu bono son los de siempre. Cobra solo el precio que marca Divoox. Cuando aceptas, quedas como conductor de confianza de ese pasajero.',
    ],
    capturas: [
      foto(
        'driver-codigo',
        'es',
        'La pantalla «Mi código para pasajeros» de Divoox Driver con el número 0428 en grande, el código QR y cómo funciona.',
        'Tu código en grande y tu QR, en «Cuenta».',
      ),
      foto(
        'driver-oferta',
        'es',
        'La oferta en Divoox Driver con el rótulo «Viaje directo» y el nombre del pasajero, el aviso «Te pidió con tu código · solo para ti» y el botón para aceptar.',
        'La oferta dice «Viaje directo» y es solo para ti por un minuto.',
      ),
    ],
    preguntas: [
      '¿Dónde veo mi código para pasajeros?',
      '¿Qué pasa si no acepto un viaje directo?',
      '¿Gano lo mismo en un viaje directo?',
    ],
    pasos: [
      'Conéctate en Divoox Driver.',
      'Abre «Cuenta» y toca «Mi código para pasajeros».',
      'Dile tu código al pasajero o deja que escanee tu QR.',
      'Acepta la oferta «Viaje directo» y haz el viaje como siempre.',
    ],
    nota: 'Cobrar aparte o pedir más de lo que marca Divoox no está permitido: pierdes la protección de Divoox y puede cerrar tu cuenta.',
  },
};

const EN: Guias = {
  pasajero: {
    id: 'direct-ride',
    titulo: 'Request the ride directly from your driver',
    resumen:
      'Already with your driver, for example at a taxi stand? Enter their code or scan their QR and the ride goes only to them.',
    explicacion: [
      'It happens a lot at taxi stands: you get in and the driver asks you to request the ride on Divoox. With the driver’s code, that ride goes to them, not to another driver nearby.',
      'Every driver has a code of a few numbers (for example, 0428). They see it in Divoox Driver, in large numbers and with a QR. If you scan the QR with your camera, Divoox opens with their code already filled in.',
      'Before requesting, you see their photo, first name, vehicle, and license plate, so you can confirm it’s the person next to you. Nothing else: their phone number and details stay protected.',
      'The ride goes only to them for 1 minute. If they don’t accept, we let you know and find you the nearest driver right away. The price is the usual one and you see it before you request.',
      'It works when the driver is online and right by your pickup point. It’s for leaving now: you can’t use it to book ahead. Once they accept your ride, they become your trusted driver for next time.',
    ],
    capturas: [
      foto(
        'pasajero-fila',
        'en',
        'The ride request screen with the price and the line “Already with your driver? Request the ride straight to them with their code.”',
        'When requesting, tap “Already with your driver?”.',
      ),
      foto(
        'pasajero-confirmar',
        'en',
        'The “Request your driver directly” sheet with code 0428 entered and the driver found: first name, vehicle, and license plate, with the “Yes, request” and “Not my driver” buttons.',
        'Enter their code and confirm it’s them.',
      ),
      foto(
        'pasajero-elegido',
        'en',
        'The ride request screen showing “Direct to” and the chosen driver’s card, with the note that the ride goes only to them for 60 seconds.',
        'Your ride goes only to them.',
      ),
    ],
    preguntas: [
      'How do I request a ride from the driver who’s already with me?',
      'Where is the driver’s code?',
      'What happens if the driver doesn’t accept?',
      'Does a direct request cost more?',
    ],
    pasos: [
      'Ask the driver for their code, or scan their QR with your camera.',
      'In Divoox, choose where you’re going and check the price.',
      'Tap “Already with your driver?”, enter the code, and tap “Search.”',
      'Check the photo, name, vehicle, and plate, and tap “Yes, request” with their name.',
      'Request the ride as usual: it goes only to them.',
    ],
    nota: 'Pay only the price Divoox shows. If you’re charged more or something doesn’t add up, contact us from “Help” in your ride.',
  },
  conductor: {
    id: 'rider-code',
    titulo: 'Your rider code',
    resumen:
      'When the rider is already with you, tell them your code: they request the ride on Divoox and it comes only to you.',
    explicacion: [
      'It happens all the time at taxi stands: the rider gets in and you ask them to request the ride on Divoox. With your code, that ride comes to you, not to another driver nearby.',
      'Your code is in Divoox Driver, under “Account,” in “My rider code.” You see it in large numbers, to read it out, and with a QR the rider can scan with their camera. You can also send it on WhatsApp.',
      'When the rider requests with your code, the offer comes only to you for 1 minute and says “Direct ride” in large letters with their name. If you don’t accept, it goes to the nearest driver; you don’t lose anything for that.',
      'To receive it you must be online, free, and right by the pickup point. Each driver receives a few direct rides per hour, so nobody skips the line of the other drivers.',
      'The price, the fee, and your bonus are the usual ones. Charge only the price Divoox shows. When you accept, you become that rider’s trusted driver.',
    ],
    capturas: [
      foto(
        'driver-codigo',
        'en',
        'The “My rider code” screen in Divoox Driver with the number 0428 in large type, the QR code, and how it works.',
        'Your code in large numbers and your QR, under “Account.”',
      ),
      foto(
        'driver-oferta',
        'en',
        'The offer in Divoox Driver labeled “Direct ride” with the rider’s name, the note “Requested with your code · just for you,” and the accept button.',
        'The offer says “Direct ride” and it’s only for you for one minute.',
      ),
    ],
    preguntas: [
      'Where do I see my rider code?',
      'What happens if I don’t accept a direct ride?',
      'Do I earn the same on a direct ride?',
    ],
    pasos: [
      'Go online in Divoox Driver.',
      'Open “Account” and tap “My rider code.”',
      'Tell the rider your code or let them scan your QR.',
      'Accept the “Direct ride” offer and do the ride as usual.',
    ],
    nota: 'Charging separately or asking for more than Divoox shows isn’t allowed: you lose Divoox protection and it may close your account.',
  },
};

export const GUIAS_VIAJE_DIRECTO: Record<Idioma, Guias> = { es: ES, en: EN };

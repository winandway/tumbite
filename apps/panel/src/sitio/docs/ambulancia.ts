import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-AMBULANCIA (17 dic 2026, orden de Richard por Gerencia) — todos los países donde el equipo lo
 * encienda. Las guías públicas, en español e inglés:
 * - «Llamar a una ambulancia» (sección «Pedir»): la lista de ambulancias de tu zona, llamar al dueño o
 *   mandarle tu ubicación; el precio se acuerda por teléfono;
 * - «Registrar tu ambulancia» (sección «Repartidores»): el tipo «Ambulancia», tu celular, el permiso
 *   sanitario y el seguro.
 *
 * Las capturas REALES las toma `scripts/recorrido/capturas-ambulancia-docs.mjs` contra el servidor local
 * del recorrido, a 375 px: en español, cuentas de Venezuela; en inglés, cuentas de Novi, Michigan
 * (C-CAPTURAS-POR-IDIOMA). Ninguna guía sin capturas: entran en Docs SOLO cuando `AMBULANCIA_PUBLICADA`
 * es true; `ambulancia.test.ts` se pone en rojo si las capturas existen y las guías siguen sin
 * publicar, o al revés.
 */
export const AMBULANCIA_PUBLICADA = true;

/** Los nombres de las capturas, en su orden. */
export const CAPTURAS_AMBULANCIA = [
  'cliente-lista',
  'cliente-enviada',
  'driver-tipo',
  'driver-datos',
] as const;

const foto = (
  nombre: (typeof CAPTURAS_AMBULANCIA)[number],
  idioma: Idioma,
  alt: string,
  pie: string,
): Captura => ({
  src: `/docs/recorrido-ambulancia-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

type Par = { cliente: Guia; conductor: Guia };

const ES: Par = {
  cliente: {
    id: 'call-an-ambulance',
    titulo: 'Llamar a una ambulancia',
    resumen:
      'Ves las ambulancias privadas de tu zona, llamas directo a su dueño o le mandas tu ubicación, y acuerdan el precio por teléfono. Divoox no cobra ni pone tarifas.',
    explicacion: [
      'Abre la app Divoox y toca «Ambulancia». Solo aparece en las zonas donde ya hay una ambulancia disponible.',
      'Arriba siempre ves el aviso: en emergencias graves llama también al 911/171.',
      'Cada ambulancia muestra el nombre de su dueño, el vehículo y una nota. Toca «Llamar» y habla directo con el dueño: ahí acuerdan el precio y la hora.',
      'Si prefieres, escribe tu celular y toca «Enviar mi ubicación»: el dueño recibe un aviso con tu número y el lugar donde estás, y te llama.',
      'Puedes llamar sin cuenta. Para enviar tu ubicación, entra con tu cuenta. Puedes mandar hasta cinco solicitudes por hora.',
    ],
    capturas: [
      foto(
        'cliente-lista',
        'es',
        'La pantalla «Ambulancia» de la app Divoox con el aviso del 911/171 arriba y una ambulancia con su dueño y el botón «Llamar».',
        'Ves las ambulancias de tu zona y las llamas directo.',
      ),
      foto(
        'cliente-enviada',
        'es',
        'La pantalla «Ambulancia» con el celular escrito y el mensaje de que la solicitud fue enviada al dueño.',
        'Envías tu ubicación y el dueño te llama.',
      ),
    ],
    preguntas: [
      '¿Cómo llamo a una ambulancia con Divoox?',
      '¿Cuánto cuesta una ambulancia en Divoox?',
      '¿Por qué no veo «Ambulancia» en mi ciudad?',
      '¿Divoox reemplaza al número de emergencias?',
    ],
    pasos: [
      'Abre la app Divoox y toca «Ambulancia».',
      'Elige una ambulancia de la lista.',
      'Toca «Llamar», o escribe tu celular y toca «Enviar mi ubicación».',
      'Acuerda el precio y la hora con el dueño por teléfono.',
    ],
    nota: 'Divoox no es un servicio de emergencias: en una emergencia grave llama también al 911/171.',
  },
  conductor: {
    id: 'list-your-ambulance',
    titulo: 'Registrar tu ambulancia',
    resumen:
      'Si tienes una ambulancia, súbela a Divoox Driver: los clientes de tu zona te llaman directo y acuerdan el precio contigo. No recibes viajes por la app: te llaman a tu celular.',
    explicacion: [
      'En Divoox Driver, al agregar un vehículo de cuatro ruedas, elige «Ambulancia» como tipo.',
      'Escribe la marca, el modelo, el año, el color y la placa, y el celular donde quieres que te llamen.',
      'Sube las fotos y los papeles de siempre y, además, el permiso sanitario y el seguro de la ambulancia. Sin los dos, no se aprueba.',
      'Nuestro equipo revisa los papeles. Cuando aprueba la ambulancia, aparece a los clientes de tu zona.',
      'Cuando un cliente te manda su ubicación, recibes un aviso con su número y el lugar. Tú lo llamas y acuerdan el precio.',
    ],
    capturas: [
      foto(
        'driver-tipo',
        'es',
        'Los tipos de vehículo de cuatro ruedas en Divoox Driver con «Ambulancia» elegido.',
        'Eliges «Ambulancia» como tipo de vehículo.',
      ),
      foto(
        'driver-datos',
        'es',
        'Los datos de la ambulancia en Divoox Driver con la placa y la casilla del celular donde te llamarán.',
        'Escribes tus datos y el celular donde te llamarán.',
      ),
    ],
    preguntas: [
      '¿Cómo registro mi ambulancia en Divoox?',
      '¿Qué papeles necesita una ambulancia?',
      '¿Quién fija el precio?',
    ],
    pasos: [
      'En Divoox Driver, abre tu cuenta y agrega un vehículo.',
      'Elige «Carro» y luego «Ambulancia».',
      'Escribe tus datos y el celular donde te llamarán.',
      'Sube las fotos, el permiso sanitario y el seguro.',
      'Envíala a revisión y espera la aprobación.',
    ],
    nota: 'El permiso sanitario y el seguro tienen que estar vigentes: sube de nuevo los papeles cuando los renueves.',
  },
};

const EN: Par = {
  cliente: {
    id: 'call-an-ambulance',
    titulo: 'Call an ambulance',
    resumen:
      'You see the private ambulances in your area, call the owner directly or send your location, and agree on the price by phone. Divoox does not charge or set fares.',
    explicacion: [
      'Open the Divoox app and tap “Ambulance.” It only shows in areas where an ambulance is available.',
      'The notice is always on top: in a serious emergency, also call 911.',
      'Each ambulance shows its owner’s name, the vehicle and a note. Tap “Call” and talk to the owner: you agree on the price and the time there.',
      'If you prefer, enter your phone and tap “Send my location”: the owner gets a notice with your number and where you are, and calls you.',
      'You can call without an account. To send your location, sign in. You can send up to five requests per hour.',
    ],
    capturas: [
      foto(
        'cliente-lista',
        'en',
        'The “Ambulance” screen of the Divoox app with the 911 notice on top and an ambulance with its owner and the “Call” button.',
        'You see the ambulances in your area and call them directly.',
      ),
      foto(
        'cliente-enviada',
        'en',
        'The “Ambulance” screen with the phone number entered and the message that the request was sent to the owner.',
        'You send your location and the owner calls you.',
      ),
    ],
    preguntas: [
      'How do I call an ambulance with Divoox?',
      'How much does an ambulance cost on Divoox?',
      'Why don’t I see “Ambulance” in my city?',
      'Does Divoox replace the emergency number?',
    ],
    pasos: [
      'Open the Divoox app and tap “Ambulance.”',
      'Choose an ambulance from the list.',
      'Tap “Call,” or enter your phone and tap “Send my location.”',
      'Agree on the price and the time with the owner by phone.',
    ],
    nota: 'Divoox is not an emergency service: in a serious emergency, also call 911.',
  },
  conductor: {
    id: 'list-your-ambulance',
    titulo: 'List your ambulance',
    resumen:
      'If you own an ambulance, add it in Divoox Driver: customers in your area call you directly and agree on the price with you. You do not get rides in the app: they call your phone.',
    explicacion: [
      'In Divoox Driver, when you add a four-wheel vehicle, choose “Ambulance” as the type.',
      'Enter the make, model, year, color and plate, and the phone number where you want to be called.',
      'Upload the usual photos and documents and, besides, the ambulance health permit and insurance. Without both, it is not approved.',
      'Our team reviews the papers. When the ambulance is approved, it shows to customers in your area.',
      'When a customer sends you their location, you get a notice with their number and the place. You call them and agree on the price.',
    ],
    capturas: [
      foto(
        'driver-tipo',
        'en',
        'The four-wheel vehicle types in Divoox Driver with “Ambulance” selected.',
        'Choose “Ambulance” as the vehicle type.',
      ),
      foto(
        'driver-datos',
        'en',
        'The ambulance details in Divoox Driver with the plate and the phone field where you will be called.',
        'Enter your details and the phone where you will be called.',
      ),
    ],
    preguntas: [
      'How do I list my ambulance on Divoox?',
      'What documents does an ambulance need?',
      'Who sets the price?',
    ],
    pasos: [
      'In Divoox Driver, open your account and add a vehicle.',
      'Choose “Car” and then “Ambulance.”',
      'Enter your details and the phone where you will be called.',
      'Upload the photos, the health permit and the insurance.',
      'Send it for review and wait for approval.',
    ],
    nota: 'The health permit and the insurance must be current: upload them again when you renew them.',
  },
};

export const GUIAS_AMBULANCIA: { es: Par; en: Par } = { es: ES, en: EN };

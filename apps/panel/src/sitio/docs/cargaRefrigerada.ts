import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-CARGA-REFRIGERADA (13 dic 2026, orden de Richard por Gerencia) — todos los países donde Carga esté
 * abierta. Las guías públicas del camión refrigerado, en español e inglés:
 * - «Pedir carga refrigerada» (sección «Pedir»): el vehículo «Refrigerado» con la temperatura y la
 *   mercancía, y que solo la lleva un camión refrigerado aprobado;
 * - «Registrar tu camión refrigerado» (sección «Repartidores»): la carrocería, la foto del equipo de frío
 *   y el permiso sanitario.
 *
 * Las capturas REALES las toma `scripts/recorrido/capturas-refrigerado.mjs` contra el servidor local del
 * recorrido, a 375 px: en español, cuentas de Venezuela; en inglés, cuentas de Novi, Michigan
 * (C-CAPTURAS-POR-IDIOMA). Ninguna guía sin capturas: entran en Docs SOLO cuando
 * `REFRIGERADO_PUBLICADA` es true; `cargaRefrigerada.test.ts` se pone en rojo si las capturas existen y
 * las guías siguen sin publicar, o al revés.
 */
export const REFRIGERADO_PUBLICADA = true;

/** Los nombres de las capturas, en su orden. */
export const CAPTURAS_REFRIGERADO = [
  'cliente-fila',
  'cliente-frio',
  'cliente-precio',
  'driver-tipo',
  'driver-papeles',
] as const;

const foto = (
  nombre: (typeof CAPTURAS_REFRIGERADO)[number],
  idioma: Idioma,
  alt: string,
  pie: string,
): Captura => ({
  src: `/docs/recorrido-refrigerado-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

type Par = { cliente: Guia; conductor: Guia };

const ES: Par = {
  cliente: {
    id: 'refrigerated-cargo',
    titulo: 'Pedir carga refrigerada',
    resumen:
      'Para alimentos y medicinas que tienen que viajar en frío: eliges «Refrigerado», dices a qué temperatura va y qué llevas, y solo un camión refrigerado aprobado va por tu carga.',
    explicacion: [
      'Abre Carro o Moto y baja hasta la fila «Carga y mudanzas». Toca «Refrigerado».',
      'Marca dónde se recoge y adónde va. Luego eliges la temperatura: refrigerado, de 0 a 4 °C; fresco, de 2 a 8 °C; o congelado, de −18 °C o menos.',
      'Después dices qué mercancía llevas: carnes y embutidos, pollo y pescado, lácteos, frutas y verduras, congelados, comida preparada, medicinas, flores u otra.',
      'El pedido solo llega a conductores con un camión refrigerado aprobado por nuestro equipo, con la foto de su equipo de frío y su permiso sanitario revisados. Un camión seco nunca lo recibe.',
      'El conductor ve la temperatura y la mercancía antes de aceptar y durante todo el viaje. El precio lo ves completo antes de pedir, con los ayudantes que sumes.',
      'Las guías y permisos de la mercancía, cuando la ley los pide, los lleva quien envía.',
    ],
    capturas: [
      foto(
        'cliente-fila',
        'es',
        'La fila «Carga y mudanzas» de la app Divoox con la tarjeta «Refrigerado», el dibujo de un camión con cava fría y la línea «Alimentos y medicinas en frío».',
        'En «Carga y mudanzas», toca «Refrigerado».',
      ),
      foto(
        'cliente-frio',
        'es',
        'Las opciones de temperatura y de mercancía de la carga refrigerada, con «Congelado» y «Pollo y pescado» marcados.',
        'Eliges la temperatura y qué mercancía llevas.',
      ),
      foto(
        'cliente-precio',
        'es',
        'La tarjeta «Camión refrigerado» elegida, con lo que carga, para qué sirve y su precio para el trayecto.',
        'Ves el precio completo antes de pedir.',
      ),
    ],
    preguntas: [
      '¿Puedo mandar comida congelada en Divoox?',
      '¿Cómo pido un camión refrigerado?',
      '¿A qué temperatura va la carga refrigerada?',
      '¿Quién lleva mi carga refrigerada?',
    ],
    pasos: [
      'Abre Carro o Moto y toca «Refrigerado» en «Carga y mudanzas».',
      'Marca la recogida y el destino.',
      'Elige la temperatura y qué mercancía llevas.',
      'Escribe qué llevas y quién lo recibe.',
      'Revisa el precio y toca pedir.',
    ],
    nota: 'Ten la mercancía lista y fría al momento de la recogida: el conductor toma una foto de la carga antes de salir.',
  },
  conductor: {
    id: 'drive-refrigerated-truck',
    titulo: 'Registrar tu camión refrigerado',
    resumen:
      'Si tu camión tiene cava fría con equipo de frío, regístralo como «Camión refrigerado»: además de los papeles del carro, subes la foto del equipo de frío y el permiso sanitario, y recibes los pedidos de carga refrigerada.',
    explicacion: [
      'En Divoox Driver, al agregar un vehículo de cuatro ruedas, elige «Camión refrigerado» en el tipo de vehículo.',
      'Escribe la marca, el modelo, el año, el color y la placa, como salen en el título o carnet de circulación.',
      'Además de las fotos y papeles de siempre, subes dos más: la foto del equipo de frío, por fuera, con su marca a la vista, y el permiso sanitario del vehículo para transportar alimentos. Sin los dos, el camión no se aprueba.',
      'Con el camión aprobado y Carga activa en tus servicios, recibes los pedidos de carga refrigerada, que solo van a camiones refrigerados. También puedes recibir la carga seca de tu tamaño.',
      'Cada pedido dice la temperatura y la mercancía antes de que lo aceptes. Enciende el equipo de frío antes de llegar a la recogida.',
    ],
    capturas: [
      foto(
        'driver-tipo',
        'es',
        'Los tipos de vehículo de cuatro ruedas en Divoox Driver, con «Camión refrigerado» elegido y su descripción «Cava con equipo de frío».',
        'Eliges «Camión refrigerado» como tipo de vehículo.',
      ),
      foto(
        'driver-papeles',
        'es',
        'Los dos papeles propios del camión refrigerado en Divoox Driver: la foto del equipo de frío y el permiso sanitario del vehículo, cada uno con «Tomar foto» y «Subir archivo».',
        'Subes la foto del equipo de frío y el permiso sanitario.',
      ),
    ],
    preguntas: [
      '¿Cómo registro mi camión refrigerado?',
      '¿Qué papeles pide un camión refrigerado?',
      '¿Mi camión refrigerado puede llevar carga seca?',
    ],
    pasos: [
      'En Divoox Driver, toca «Cuenta» y entra a tu vehículo para agregar uno nuevo.',
      'Elige «Carro» y luego «Camión refrigerado».',
      'Escribe la marca, el modelo, el año, el color y la placa.',
      'Sube las fotos y papeles, con la foto del equipo de frío y el permiso sanitario.',
      'Envíalo a revisión y activa Carga en tus servicios.',
    ],
    nota: 'El permiso sanitario se renueva cada año: súbelo de nuevo cuando lo renueves.',
  },
};

const EN: Par = {
  cliente: {
    id: 'refrigerated-cargo',
    titulo: 'Order refrigerated cargo',
    resumen:
      'For food and medicine that must stay cold: choose “Refrigerated,” tell us the temperature and what you are shipping, and only an approved refrigerated truck picks up your load.',
    explicacion: [
      'Open Car or Moto and scroll to the “Cargo and moving” row. Tap “Refrigerated.”',
      'Set where the load is picked up and where it goes. Then choose the temperature: chilled, 32 to 39 °F; cool, 36 to 46 °F; or frozen, 0 °F or below.',
      'Next, tell us what you are shipping: meat and deli, poultry and fish, dairy, fruit and vegetables, frozen food, prepared food, medicine, flowers or something else.',
      'The request only goes to drivers with a refrigerated truck approved by our team, with the photo of its cooling unit and its health permit reviewed. A dry truck never gets it.',
      'The driver sees the temperature and the goods before accepting and during the whole trip. You see the full price before you request, including any helpers you add.',
      'Refrigerated cargo is available where Cargo and moving is open.',
    ],
    capturas: [
      foto(
        'cliente-fila',
        'en',
        'The “Cargo and moving” row in the Divoox app with the “Refrigerated” card, a drawing of a truck with a cold box and the line “Cold food and medicine.”',
        'In “Cargo and moving,” tap “Refrigerated.”',
      ),
      foto(
        'cliente-frio',
        'en',
        'The temperature and goods options for refrigerated cargo, with “Frozen” and “Poultry and fish” selected.',
        'Choose the temperature and what you are shipping.',
      ),
      foto(
        'cliente-precio',
        'en',
        'The selected “Refrigerated truck” card, with its load limit, what it is for and its price for the trip.',
        'You see the full price before you request.',
      ),
    ],
    preguntas: [
      'Can I ship frozen food with Divoox?',
      'How do I order a refrigerated truck?',
      'What temperature does refrigerated cargo travel at?',
      'Who carries my refrigerated cargo?',
    ],
    pasos: [
      'Open Car or Moto and tap “Refrigerated” in “Cargo and moving.”',
      'Set pickup and drop-off.',
      'Choose the temperature and what you are shipping.',
      'Tell us what you are moving and who receives it.',
      'Check the price and tap request.',
    ],
    nota: 'Have the goods ready and cold at pickup: the driver takes a photo of the load before leaving.',
  },
  conductor: {
    id: 'drive-refrigerated-truck',
    titulo: 'Register your refrigerated truck',
    resumen:
      'If your truck has an insulated box with a cooling unit, register it as a “Refrigerated truck”: on top of the car documents, you upload a photo of the cooling unit and the health permit, and you get refrigerated cargo requests.',
    explicacion: [
      'In Divoox Driver, when you add a four-wheel vehicle, choose “Refrigerated truck” as the vehicle type.',
      'Enter the make, model, year, color and plate, as they appear on the registration.',
      'Besides the usual photos and documents, you upload two more: a photo of the cooling unit from the outside, with its brand visible, and the vehicle health permit for food transport. Without both, the truck is not approved.',
      'Once the truck is approved and Cargo is on in your services, you get refrigerated cargo requests, which only go to refrigerated trucks. You can also get dry cargo of your size.',
      'Each request shows the temperature and the goods before you accept it. Turn on the cooling unit before you reach the pickup.',
    ],
    capturas: [
      foto(
        'driver-tipo',
        'en',
        'The four-wheel vehicle types in Divoox Driver, with “Refrigerated truck” selected and its description “Box with a cooling unit.”',
        'Choose “Refrigerated truck” as the vehicle type.',
      ),
      foto(
        'driver-papeles',
        'en',
        'The two documents of the refrigerated truck in Divoox Driver: the photo of the cooling unit and the vehicle health permit, each with “Take photo” and “Upload file.”',
        'Upload the cooling unit photo and the health permit.',
      ),
    ],
    preguntas: [
      'How do I register my refrigerated truck?',
      'What documents does a refrigerated truck need?',
      'Can my refrigerated truck carry dry cargo?',
    ],
    pasos: [
      'In Divoox Driver, tap “Account” and open your vehicle to add a new one.',
      'Choose “Car” and then “Refrigerated truck.”',
      'Enter the make, model, year, color and plate.',
      'Upload the photos and documents, including the cooling unit photo and the health permit.',
      'Send it for review and turn on Cargo in your services.',
    ],
    nota: 'The health permit is renewed every year: upload it again when you renew it.',
  },
};

export const GUIAS_REFRIGERADO: { es: Par; en: Par } = { es: ES, en: EN };

import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-VIAJE-TERCERO (6 dic 2026, borrador aprobado por Richard) — todos los países con Moto o Carro.
 * La guía pública «Pide un viaje para otra persona», en español e inglés, paso a paso para las tres
 * partes: quien pide (app Divoox), la persona que viaja sin la app (su enlace) y el conductor (Divoox
 * Driver). Sin ciudades ni datos reales. Gerencia la usa como enlace de soporte.
 *
 * Las capturas son de la app web real con un viaje de ejemplo neutro: las toma el candado visual en
 * la nube (`e2e/visual/candadoVisual.spec.ts`, celular de 375) y `scripts/docs/capturas-viaje-tercero.mjs`
 * las convierte a `apps/panel/public/docs/recorrido-viaje-tercero-<nombre>-<es|en>.webp`.
 */
export const VIAJE_TERCERO_PUBLICADA = true;

export const CAPTURAS_VIAJE_TERCERO = [
  'chip',
  'hoja',
  'formulario',
  'pedir',
  'pago',
  'en-curso',
  'enlace',
  'oferta',
  'recogida',
] as const;

const foto = (nombre: string, idioma: Idioma, alt: string, pie: string): Captura => ({
  src: `/docs/recorrido-viaje-tercero-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const GUIA_VIAJE_TERCERO: Record<Idioma, Guia> = {
  es: {
    id: 'ride-for-someone-else',
    titulo: 'Pide un viaje para otra persona',
    resumen:
      'Pide un Moto o un Carro para alguien que no tiene la app: un familiar, un amigo o una visita. Tú lo pagas y lo sigues en vivo; la persona no paga nada y recibe por mensaje la placa y el seguimiento.',
    explicacion: [
      'No es un servicio aparte: es la misma pantalla de siempre para pedir Moto o Carro. Arriba a la derecha está «Para mí». Tócalo y elige para quién es el viaje: para ti, una de las personas que guardaste o «Otra persona».',
      'Para otra persona pones su nombre y apellido. El celular es opcional: si lo pones, le mandamos un mensaje de texto con la placa del vehículo y un enlace para seguir el viaje en vivo con la foto del conductor. No necesita la app.',
      'Después marcas dónde está la persona (no tu ubicación) y a dónde va. El viaje para otra persona se pide para ahora.',
      'Pagas tú. Con saldo, tarjeta o pago móvil, el conductor ve el viaje como pagado y no le cobra nada a la persona. Con pago móvil, el conductor confirma que le llegó antes de que la persona suba. El efectivo solo se puede si vas a estar con la persona en el punto de recogida: marcas la casilla y tu celular tiene que estar cerca de ese punto.',
      'Sigues el viaje igual que si viajaras tú. El viaje empieza sin código: la persona compara la placa y la foto del conductor antes de subir, y tú recibes el aviso cuando arranca. Si no va en ese vehículo, toca «Mi pasajero no está en el vehículo»: le avisamos al conductor y nuestro equipo revisa el viaje.',
      'El botón de seguridad funciona desde tu app y desde el enlace de la persona. Avisa al equipo de Divoox con la ubicación del vehículo.',
      'Cuando la persona llega, te avisamos al celular y calificas al conductor en su nombre. El enlace de la persona deja de funcionar al terminar el viaje.',
      'Si eres conductor, la oferta te dice que el viaje es para otra persona, su nombre y si ya está pagado. Si es en efectivo, dice a quién cobrarle: a quien pidió, que estará en el punto. Al recoger, llamas a la persona por su nombre y, si es en efectivo, marcas «Cobré en efectivo» antes de iniciar.',
    ],
    capturas: [
      foto(
        'chip',
        'es',
        'La pantalla para pedir un Carro con el botón Para mí arriba a la derecha.',
        'Arriba a la derecha, toca «Para mí».',
      ),
      foto(
        'hoja',
        'es',
        'La hoja ¿Para quién es el viaje? con las opciones Para mí, una persona guardada y Otra persona.',
        'Elige para quién es el viaje.',
      ),
      foto(
        'formulario',
        'es',
        'El formulario Otra persona con el nombre y apellido, el celular opcional y la casilla para guardarla.',
        'Su nombre y, si quieres, su celular.',
      ),
      foto(
        'pedir',
        'es',
        'La pantalla para pedir con Para Rosa arriba, Recoger a Rosa en y Llevar a Rosa a, y el precio del viaje.',
        'Dónde la recogen y a dónde va.',
      ),
      foto(
        'pago',
        'es',
        'La pantalla Pagar el viaje de Rosa con Efectivo elegido y la casilla Voy a estar con Rosa cuando la recojan marcada.',
        'Pagas tú. El efectivo, solo si estás con ella.',
      ),
      foto(
        'en-curso',
        'es',
        'El viaje en curso con el título Carlos va por Rosa y la tarjeta «¿El viaje empezó y Rosa no va en el vehículo?» con su botón.',
        'Sigues el viaje y avisas si la persona no va en el vehículo.',
      ),
      foto(
        'enlace',
        'es',
        'El enlace que abre la persona sin app: Tu viaje, Rosa, viaje pedido por Ana, pagado, el conductor, la placa y el botón Seguridad.',
        'Lo que ve la persona en su celular, sin la app.',
      ),
      foto(
        'oferta',
        'es',
        'La oferta en Divoox Driver con la franja Pasajero: Rosa, viaje para otra persona, y Cobrar en efectivo al subir, paga Ana, que estará en el punto.',
        'El conductor sabe para quién es y a quién cobrarle.',
      ),
      foto(
        'recogida',
        'es',
        'La recogida en Divoox Driver: Viaje para otra persona, pedido por Ana, y la casilla Cobré en efectivo marcada.',
        'Al recoger, en efectivo: «Cobré en efectivo».',
      ),
    ],
    preguntas: [
      '¿Cómo pido un viaje para otra persona?',
      '¿Puedo pedir un viaje para alguien que no tiene la app?',
      '¿Quién paga el viaje para otra persona?',
      '¿Puedo pagar en efectivo un viaje para otra persona?',
      '¿Cómo sabe la persona qué carro la recoge?',
      '¿Qué hago si el viaje empezó y la persona no va en el vehículo?',
      '¿Puedo seguir en vivo el viaje de otra persona?',
      '¿Qué ve el conductor en un viaje para otra persona?',
    ],
    pasos: [
      'En la pantalla para pedir Moto o Carro, toca «Para mí» arriba a la derecha.',
      'Elige una persona guardada o «Otra persona», y escribe su nombre y, si quieres, su celular.',
      'Marca dónde está la persona y a dónde va.',
      'Toca el botón para seguir y elige cómo pagas. En efectivo, marca que vas a estar con ella.',
      'Toca «Pedir Carro para…» (o Moto). Si pusiste su celular, le llega un mensaje con la placa y el enlace.',
      'Sigue el viaje en tu app. La persona comprueba la placa y la foto, y se sube.',
      'Cuando llegue, te avisamos. Califica al conductor.',
    ],
    nota: 'La persona nunca paga ni ve precios. Si el conductor intenta cobrarle, escríbele a soporte: quien pidió el viaje, en la app, en «Mi cuenta», «Ayuda»; la persona, en divoox.com/support. El botón «Seguridad» es solo para emergencias.',
  },
  en: {
    id: 'ride-for-someone-else',
    titulo: 'Request a ride for someone else',
    resumen:
      'Request a Moto or a Car for someone who doesn’t have the app: a relative, a friend or a guest. You pay and follow it live; they don’t pay anything and get the plate and live tracking by text.',
    explicacion: [
      'It isn’t a separate service: it’s the same screen you always use to request a Moto or a Car. At the top right you’ll see “For me.” Tap it and choose who the ride is for: you, someone you saved, or “Someone else.”',
      'For someone else, enter their first and last name. Their mobile number is optional: if you add it, we text them the vehicle’s plate and a link to follow the ride live with the driver’s photo. They don’t need the app.',
      'Then set where they are (not your location) and where they’re going. A ride for someone else is requested for now.',
      'You pay. With balance or card, the driver sees the ride as paid and never charges them. Cash is only allowed if you’ll be with them at the pickup point: you check the box and your phone has to be near that point.',
      'You follow the ride as if you were riding. The ride starts without a code: they check the plate and the driver’s photo before getting in, and you get an alert when it starts. If they’re not in that vehicle, tap “My rider is not in the vehicle”: we let the driver know and our team reviews the ride.',
      'The safety button works from your app and from their link. It alerts the Divoox team with the vehicle’s location.',
      'When they arrive, we notify you and you rate the driver on their behalf. Their link stops working when the ride ends.',
      'If you’re a driver, the offer tells you the ride is for someone else, their name and whether it’s already paid. If it’s cash, it tells you who to collect from: the requester, who will be at the pickup point. At pickup, call them by name and, if it’s cash, check “I collected cash” before starting.',
    ],
    capturas: [
      foto(
        'chip',
        'en',
        'The screen to request a Car with the For me button at the top right.',
        'At the top right, tap “For me.”',
      ),
      foto(
        'hoja',
        'en',
        'The Who is the ride for? sheet with For me, a saved person and Someone else.',
        'Choose who the ride is for.',
      ),
      foto(
        'formulario',
        'en',
        'The Someone else form with first and last name, the optional mobile number and the box to save them.',
        'Their name and, if you want, their mobile number.',
      ),
      foto(
        'pedir',
        'en',
        'The request screen with For Rose at the top, Pick up Rose at and Take Rose to, and the ride price.',
        'Where they’re picked up and where they’re going.',
      ),
      foto(
        'pago',
        'en',
        'The Pay for Rose’s ride screen with Cash selected and the box I’ll be with Rose at pickup checked.',
        'You pay. Cash only if you’re with them.',
      ),
      foto(
        'en-curso',
        'en',
        'The ride in progress titled Alex is on the way to pick up Rose and the “Did the ride start without Rose?” card with its button.',
        'You follow the ride and tell us if they’re not in the vehicle.',
      ),
      foto(
        'enlace',
        'en',
        'The link the rider opens without the app: Your ride, Rose, requested by Emma, paid, the driver, the plate and the Safety button.',
        'What they see on their phone, without the app.',
      ),
      foto(
        'oferta',
        'en',
        'The offer in Divoox Driver with the band Rider: Rose, ride for someone else, and Collect cash at pickup, Emma pays and will be at the pickup point.',
        'The driver knows who it’s for and who to collect from.',
      ),
      foto(
        'recogida',
        'en',
        'Pickup in Divoox Driver: Ride for someone else, requested by Emma, and the I collected cash box checked.',
        'At pickup, for cash: “I collected cash.”',
      ),
    ],
    preguntas: [
      'How do I request a ride for someone else?',
      'Can I request a ride for someone who doesn’t have the app?',
      'Who pays for a ride for someone else?',
      'Can I pay cash for a ride for someone else?',
      'How does the rider know which car is picking them up?',
      'What do I do if the ride started and they’re not in the vehicle?',
      'Can I follow someone else’s ride live?',
      'What does the driver see on a ride for someone else?',
    ],
    pasos: [
      'On the screen to request a Moto or a Car, tap “For me” at the top right.',
      'Choose a saved person or “Someone else,” and enter their name and, if you want, their mobile number.',
      'Set where they are and where they’re going.',
      'Tap the button to continue and choose how you pay. For cash, check that you’ll be with them.',
      'Tap “Request Car for…” (or Moto). If you added their number, they get a text with the plate and the link.',
      'Follow the ride in your app. They check the plate and the photo, and get in.',
      'When they arrive, we notify you. Rate the driver.',
    ],
    nota: 'The rider never pays or sees prices. If the driver tries to charge them, contact support: whoever requested the ride, in the app under “My account,” “Help”; the rider, at divoox.com/support. The “Safety” button is only for emergencies.',
  },
};

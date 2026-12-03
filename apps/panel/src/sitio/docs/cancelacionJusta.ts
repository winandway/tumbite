import type { Idioma } from '@tumbite/compartido';
import type { Guia } from './guias';

/**
 * C-CANCELACION-JUSTA (2 dic 2026, Richard: «si el cliente cancela, se le cobra al cliente como saldo
 * deudor y se le suma directamente al mototaxista») — todos los países. Dos guías públicas, en español
 * e inglés: cuándo es gratis cancelar y cuándo se paga (pasajero), y cómo cobra el conductor las
 * cancelaciones de sus pasajeros. Capturas reales del recorrido de Carro, con datos de prueba neutros.
 * Lo que frena el abuso (topes) no se publica.
 */
const PASAJERO_ES: Guia = {
  id: 'cancel-a-ride',
  titulo: 'Cancelar un viaje: cuándo es gratis y cuándo pagas',
  resumen:
    'Cancelar es gratis en los primeros minutos o si tu conductor todavía no avanzó hacia ti. Si ya hizo camino para buscarte, pagas lo que recorrió, y ese monto va completo a tu conductor.',
  explicacion: [
    'Mientras buscamos conductor, cancelar no cuesta nada. Cuando un conductor acepta, tienes unos minutos para cancelar gratis, y también es gratis si tu conductor todavía no se movió hacia ti.',
    'Si tu conductor ya hizo camino para buscarte, cancelar tiene un cargo: lo que recorrió, con la tarifa por kilómetro de tu ciudad, con un mínimo y un tope. Antes de cancelar la app te dice cuánto y por qué, por ejemplo: «Si cancelas ahora pagas 1,00, porque tu conductor ya recorrió 1,5 km para buscarte». Solo se cancela cuando lo confirmas.',
    'Si tienes Saldo Divoox, el cargo se descuenta de tu saldo y tu conductor lo recibe al instante. Si no tienes saldo, queda pendiente: lo pagas al recargar tu saldo o en tu próximo viaje, y no puedes pedir otro viaje hasta pagarlo. La app te ofrece pagarlo en ese mismo viaje.',
    'Si tu conductor llega, te espera en el punto y no te presentas, después de 5 minutos puede marcar «No se presentó». Eso tiene el mismo cargo, que también va completo a tu conductor.',
  ],
  capturas: [
    {
      src: '/docs/recorrido-carro-pasajero-conductor-v2-es.webp',
      alt: 'La pantalla del viaje en Carro con el título «Tu conductor va en camino», el mapa y la tarjeta del conductor con su vehículo y su placa. Abajo está el botón para cancelar el viaje con la nota de lo que cuesta cancelar ahora.',
      pie: 'Con el conductor en camino, debajo de «Cancelar el viaje» ves si cancelar es gratis o cuánto pagarías.',
    },
  ],
  preguntas: [
    '¿Cuánto cuesta cancelar un viaje?',
    '¿Por qué me cobraron por cancelar?',
    '¿Por qué no puedo pedir otro viaje?',
    '¿Qué es «No se presentó»?',
  ],
  pasos: [
    'En la pantalla de tu viaje, mira la nota debajo de «Cancelar el viaje»: dice si es gratis o cuánto pagarías.',
    'Toca «Cancelar el viaje». Si tiene cargo, la app te dice cuánto y por qué.',
    'Toca «Cancelar y pagar» para confirmar, o «No, seguir esperando».',
    'Si te queda un monto pendiente, recarga tu saldo o toca «Pagarlos en este viaje» al pedir el siguiente.',
  ],
  nota: 'El cargo de una cancelación nunca se queda en Divoox: va completo al conductor que hizo el camino para buscarte.',
};

const PASAJERO_EN: Guia = {
  id: 'cancel-a-ride',
  titulo: 'Canceling a ride: when it’s free and when you pay',
  resumen:
    'Canceling is free in the first few minutes or if your driver hasn’t started heading your way. If they already drove toward you, you pay for the distance they covered, and that amount goes entirely to your driver.',
  explicacion: [
    'While we look for a driver, canceling costs nothing. Once a driver accepts, you have a few minutes to cancel for free, and it’s also free if your driver hasn’t moved toward you yet.',
    'If your driver already drove toward you, canceling has a fee: the distance they covered, at your city’s distance rate, with a minimum and a cap. Before you cancel, the app tells you how much and why, for example: “If you cancel now you pay $1.00, because your driver already drove 1.5 km to pick you up.” The ride is only canceled once you confirm.',
    'If you have Divoox Balance, the fee comes out of your balance and your driver gets it right away. If you don’t, it stays pending: you pay it when you top up your balance or on your next ride, and you can’t request another ride until you pay it. The app offers to add it to that ride.',
    'If your driver arrives, waits at the pickup spot, and you don’t show up, after 5 minutes they can mark “No-show.” That has the same fee, which also goes entirely to your driver.',
  ],
  capturas: [
    {
      src: '/docs/recorrido-carro-pasajero-conductor-v2-en.webp',
      alt: 'The Car ride screen with the title “Your driver is on the way,” the map, and the driver card with their vehicle and plate. Below is the button to cancel the ride with a note about what canceling costs right now.',
      pie: 'With your driver on the way, below “Cancel ride” you see whether canceling is free or how much you’d pay.',
    },
  ],
  preguntas: [
    'How much does it cost to cancel a ride?',
    'Why was I charged for canceling?',
    'Why can’t I request another ride?',
    'What is a “No-show”?',
  ],
  pasos: [
    'On your ride screen, check the note below “Cancel ride”: it says whether it’s free or how much you’d pay.',
    'Tap “Cancel ride.” If there’s a fee, the app tells you how much and why.',
    'Tap “Cancel and pay” to confirm, or “No, keep waiting.”',
    'If you have an amount pending, top up your balance or tap “Pay it on this ride” when you request the next one.',
  ],
  nota: 'A cancellation fee never stays with Divoox: it goes entirely to the driver who drove to pick you up.',
};

const CONDUCTOR_ES: Guia = {
  id: 'cancellation-fees-drivers',
  titulo: 'Cobra las cancelaciones de tus pasajeros',
  resumen:
    'Si un pasajero cancela cuando ya hiciste camino para buscarlo, o no se presenta, te paga lo que recorriste. Lo recibes completo y sin comisión: al instante si tiene saldo, o en cuanto pague.',
  explicacion: [
    'Cuando aceptas un viaje y vas hacia la recogida, tu GPS cuenta lo que avanzas. Si el pasajero cancela después de los primeros minutos, paga ese recorrido con la tarifa por kilómetro de tu ciudad, con un mínimo y un tope.',
    'Si llegas, esperas en el punto y el pasajero no aparece, después de 5 minutos puedes tocar «No se presentó». También cobras lo que recorriste para buscarlo.',
    'Si el pasajero tiene Saldo Divoox, el monto pasa a tus ganancias al instante. Si no tiene, en «Mis viajes» lo ves como «Por cobrar»: lo recibes en cuanto el pasajero pague, al recargar su saldo o en su próximo viaje. Mientras tanto, ese pasajero no puede pedir otro viaje.',
    'Cada cancelación queda en «Mis viajes» con su estado: «Por cobrar» o «Cobrado». Lo cobrado va a tus ganancias sin comisión.',
  ],
  capturas: [
    {
      src: '/docs/recorrido-carro-driver-viaje-v2-es.webp',
      alt: 'La pantalla de Divoox Driver en un viaje de Carro, camino a la recogida, con el mapa, el pasajero y los botones del viaje.',
      pie: 'Mientras vas a la recogida, tu GPS cuenta lo que avanzas: si el pasajero cancela, eso es lo que cobras.',
    },
  ],
  preguntas: [
    '¿Me pagan si el pasajero cancela?',
    '¿Cuándo recibo el pago de una cancelación?',
    '¿Qué significa «Por cobrar»?',
    '¿Cuándo puedo marcar «No se presentó»?',
  ],
  pasos: [
    'Acepta el viaje y ve hacia la recogida con tu ubicación encendida.',
    'Si el pasajero cancela, te llega el aviso y quedas libre para otro viaje.',
    'Abre «Mis viajes»: en «Cancelaciones» ves cuánto cobraste y cuánto está «Por cobrar».',
    'Si llegaste y el pasajero no aparece, espera 5 minutos y toca «No se presentó».',
  ],
  nota: 'Divoox no se queda con nada de una cancelación: lo que paga el pasajero va completo a ti.',
};

const CONDUCTOR_EN: Guia = {
  id: 'cancellation-fees-drivers',
  titulo: 'Get paid for your riders’ cancellations',
  resumen:
    'If a rider cancels after you already drove toward them, or doesn’t show up, they pay for the distance you covered. You get all of it, with no commission: right away if they have balance, or as soon as they pay.',
  explicacion: [
    'When you accept a ride and head to the pickup, your GPS counts how far you drive. If the rider cancels after the first few minutes, they pay for that distance at your city’s distance rate, with a minimum and a cap.',
    'If you arrive, wait at the pickup spot, and the rider doesn’t show up, after 5 minutes you can tap “No-show.” You also get paid for the distance you drove to pick them up.',
    'If the rider has Divoox Balance, the amount goes to your earnings right away. If not, you see it in “My rides” as “To collect”: you get it as soon as the rider pays, when they top up their balance or on their next ride. Meanwhile, that rider can’t request another ride.',
    'Every cancellation stays in “My rides” with its status: “To collect” or “Collected.” What you collect goes to your earnings with no commission.',
  ],
  capturas: [
    {
      src: '/docs/recorrido-carro-driver-viaje-v2-en.webp',
      alt: 'The Divoox Driver screen during a Car ride, heading to the pickup, with the map, the rider, and the ride buttons.',
      pie: 'While you head to the pickup, your GPS counts how far you drive: if the rider cancels, that’s what you get paid.',
    },
  ],
  preguntas: [
    'Do I get paid if the rider cancels?',
    'When do I get paid for a cancellation?',
    'What does “To collect” mean?',
    'When can I mark “No-show”?',
  ],
  pasos: [
    'Accept the ride and head to the pickup with your location on.',
    'If the rider cancels, you get a notification and you’re free for another ride.',
    'Open “My rides”: under “Cancellations” you see what you collected and what’s “To collect.”',
    'If you arrived and the rider doesn’t show up, wait 5 minutes and tap “No-show.”',
  ],
  nota: 'Divoox keeps nothing from a cancellation: what the rider pays goes entirely to you.',
};

export const GUIAS_CANCELACION: Record<Idioma, { pasajero: Guia; conductor: Guia }> = {
  es: { pasajero: PASAJERO_ES, conductor: CONDUCTOR_ES },
  en: { pasajero: PASAJERO_EN, conductor: CONDUCTOR_EN },
};

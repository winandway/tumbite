import type { Idioma } from '@tumbite/compartido';
import type { Guia } from './guias';

/**
 * C-CANCELACION-JUSTA (2 dic 2026, Richard: «si el cliente cancela, se le cobra al cliente como saldo
 * deudor y se le suma directamente al mototaxista») — todos los países. Dos guías públicas, en español
 * e inglés: cuándo es gratis cancelar y cuándo se paga (pasajero), y cómo cobra el conductor las
 * cancelaciones de sus pasajeros. Capturas reales del recorrido de Carro, con datos de prueba neutros.
 * Lo que frena el abuso (topes) no se publica. C-CANCELACION-TIEMPO-Y-DISTANCIA (7 dic 2026): tiempo y
 * distancia, hasta el precio del viaje.
 */
const PASAJERO_ES: Guia = {
  id: 'cancel-a-ride',
  titulo: 'Cancelar un viaje: cuándo es gratis y cuándo pagas',
  resumen:
    'Cancelar es gratis en los primeros minutos o si tu conductor todavía no avanzó hacia ti. Si ya hizo camino para buscarte, pagas lo que recorrió, y ese monto va completo a tu conductor.',
  explicacion: [
    'Mientras buscamos conductor, cancelar no cuesta nada. Cuando un conductor acepta, tienes unos minutos para cancelar gratis, y también es gratis si tu conductor todavía no se movió hacia ti.',
    'Si tu conductor ya hizo camino para buscarte, cancelar tiene un cargo: el tiempo y la distancia que manejó hacia ti, con la tarifa por kilómetro y por minuto de tu ciudad y un mínimo. Nunca pagas más que el precio del viaje. Antes de cancelar la app te dice cuánto y por qué, por ejemplo: «Si cancelas ahora pagas 1,00, porque tu conductor ya recorrió 1,5 km para buscarte». Solo se cancela cuando lo confirmas.',
    'Tu conductor recibe el cargo al instante. Si tienes Saldo Divoox, se descuenta de tu saldo en ese momento; si no tienes, queda pendiente y se paga solo: cuando recargas tu saldo. No se suma al precio de tu próximo viaje ni se lo cobra otro conductor. Puedes seguir pidiendo viajes.',
    'Si cancelas con cargo varias veces, te lo recordamos con amabilidad para que pagues lo pendiente y canceles solo cuando de verdad lo necesites. Esas cancelaciones se olvidan solas cuando completas varios viajes sin cancelar.',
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
    '¿Cuándo se paga lo que quedó pendiente?',
    '¿Qué es «No se presentó»?',
  ],
  pasos: [
    'En la pantalla de tu viaje, mira la nota debajo de «Cancelar el viaje»: dice si es gratis o cuánto pagarías.',
    'Toca «Cancelar el viaje». Si tiene cargo, la app te dice cuánto y por qué.',
    'Toca «Cancelar y pagar» para confirmar, o «No, seguir esperando».',
    'Si te queda un monto pendiente, se paga solo al recargar tu saldo.',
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
    'If your driver already drove toward you, canceling has a fee: the time and distance they drove toward you, at your city’s per-kilometer and per-minute rates, with a minimum. You never pay more than the ride’s price. Before you cancel, the app tells you how much and why, for example: “If you cancel now you pay $1.00, because your driver already drove 1.5 km to pick you up.” The ride is only canceled once you confirm.',
    'Your driver gets the fee right away. If you have Divoox Balance, it comes out of your balance at that moment; if you don’t, it stays pending and is paid automatically: when you top up your balance. It isn’t added to the price of your next ride, and no other driver charges you for it. You can keep requesting rides.',
    'If you cancel with a fee several times, we kindly remind you to pay what’s pending and to cancel only when you really need to. Those cancellations are forgotten on their own once you complete several rides without canceling.',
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
    'When is what’s pending paid?',
    'What is a “No-show”?',
  ],
  pasos: [
    'On your ride screen, check the note below “Cancel ride”: it says whether it’s free or how much you’d pay.',
    'Tap “Cancel ride.” If there’s a fee, the app tells you how much and why.',
    'Tap “Cancel and pay” to confirm, or “No, keep waiting.”',
    'If you have an amount pending, it’s paid automatically when you top up your balance.',
  ],
  nota: 'A cancellation fee never stays with Divoox: it goes entirely to the driver who drove to pick you up.',
};

const CONDUCTOR_ES: Guia = {
  id: 'cancellation-fees-drivers',
  titulo: 'Cobra las cancelaciones de tus pasajeros',
  resumen:
    'Si un pasajero cancela cuando ya hiciste camino para buscarlo, o no se presenta, te pagamos lo que recorriste al instante, en tu saldo para trabajar, aunque el pasajero todavía no haya pagado.',
  explicacion: [
    'Cuando aceptas un viaje y vas hacia la recogida, tu GPS cuenta lo que avanzas y la app cuenta los minutos. Si el pasajero cancela después de los primeros minutos, te pagamos lo mayor entre el cargo fijo de tu ciudad y tu tiempo y tu distancia, con la tarifa por kilómetro y por minuto, hasta el precio del viaje.',
    'Si llegas, esperas en el punto y el pasajero no aparece, después de 5 minutos puedes tocar «No se presentó». También cobras lo que recorriste para buscarlo.',
    'Te lo acreditamos al momento en tu saldo para trabajar, el mismo de tu regalo de arranque: paga tus comisiones y tus carreras dentro de Divoox. No es efectivo y no se retira. El aviso de la cancelación te dice cuánto: «El pasajero canceló: te pagamos 1,52».',
    'Cada cancelación queda en «Mis viajes», en «Cancelaciones»: «Te acreditamos 0,50 por la cancelación del…». Lo que el pasajero debe se lo cobramos nosotros: nunca se descuenta de tus ganancias, tampoco si llevas a un pasajero que debe la cancelación de otro viaje.',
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
    '¿Puedo retirar lo de las cancelaciones?',
    '¿Cuándo puedo marcar «No se presentó»?',
  ],
  pasos: [
    'Acepta el viaje y ve hacia la recogida con tu ubicación encendida.',
    'Si el pasajero cancela, te llega el aviso con lo que te pagamos y quedas libre para otro viaje.',
    'Abre «Mis viajes»: en «Cancelaciones» ves cada monto que te acreditamos.',
    'Si llegaste y el pasajero no aparece, espera 5 minutos y toca «No se presentó».',
  ],
  nota: 'Divoox no se queda con nada de una cancelación: el monto completo es para ti, al instante.',
};

const CONDUCTOR_EN: Guia = {
  id: 'cancellation-fees-drivers',
  titulo: 'Get paid for your riders’ cancellations',
  resumen:
    'If a rider cancels after you already drove toward them, or doesn’t show up, we pay you for the distance you covered right away, in your balance to work with, even if the rider hasn’t paid yet.',
  explicacion: [
    'When you accept a ride and head to the pickup, your GPS counts how far you drive and the app counts the minutes. If the rider cancels after the first few minutes, we pay you the higher of your city’s fixed fee and your time and distance, at the per-kilometer and per-minute rates, up to the ride’s price.',
    'If you arrive, wait at the pickup spot, and the rider doesn’t show up, after 5 minutes you can tap “No-show.” You also get paid for the distance you drove to pick them up.',
    'We credit it at that moment to your balance to work with, the same one as your starter gift: it pays your commissions and rides inside Divoox. It’s not cash and can’t be withdrawn. The cancellation notification tells you how much: “The rider canceled: you get $1.52.”',
    'Every cancellation stays in “My rides,” under “Cancellations”: “We credited you $0.50 for the cancellation on…”. We collect what the rider owes: it’s never taken out of your earnings, even if you drive a rider who owes for canceling another ride.',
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
    'Can I withdraw what I get from cancellations?',
    'When can I mark “No-show”?',
  ],
  pasos: [
    'Accept the ride and head to the pickup with your location on.',
    'If the rider cancels, you get a notification with what we paid you and you’re free for another ride.',
    'Open “My rides”: under “Cancellations” you see each amount we credited you.',
    'If you arrived and the rider doesn’t show up, wait 5 minutes and tap “No-show.”',
  ],
  nota: 'Divoox keeps nothing from a cancellation: the full amount is yours, right away.',
};

export const GUIAS_CANCELACION: Record<Idioma, { pasajero: Guia; conductor: Guia }> = {
  es: { pasajero: PASAJERO_ES, conductor: CONDUCTOR_ES },
  en: { pasajero: PASAJERO_EN, conductor: CONDUCTOR_EN },
};

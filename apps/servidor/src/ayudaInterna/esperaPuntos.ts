import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-ESPERA-PUNTOS (13 dic 2026, regla aprobada por Richard) — Venezuela (viajes en dólares con «Servicio
 * Divoox»). La sección «Puntos de espera» de la ficha del cliente: qué dice cada número y cada
 * movimiento, y qué hacer cuando alguien pregunta por sus puntos. Ayuda INTERNA (nunca va a Docs
 * públicos). Las capturas las saca scripts/recorrido/capturas-espera-puntos-panel.mjs.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `puntos-espera-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const esperaPuntosAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'customer-wait-points',
    titulo: 'Puntos de espera de un cliente: saldo y movimientos',
    resumen:
      'En la ficha de cada cliente, la sección «Puntos de espera» muestra cuántos puntos tiene, cuánto valen, lo ganado y lo usado, y cada movimiento con su viaje. Solo se mira: nadie suma ni quita puntos a mano.',
    explicacion: [
      'La regla es una promoción que se configura por país y por ciudad en Configuración → «Espera con puntos». La de fábrica: los primeros 2 minutos de espera al conductor no dan puntos; desde ahí, 1 punto por minuto completo, hasta 10 por viaje, y 10 puntos valen 1 dólar. Se acreditan solo si el viaje termina. Cada viaje usa la regla que regía cuando se pidió, y cada punto guarda el valor con que se ganó.',
      'Los puntos pagan solo el Servicio Divoox de los viajes en dólares, nunca el viaje del conductor. El conductor recibe su viaje completo y a Divoox le queda la comisión menos lo que pagaron los puntos.',
      'Los movimientos: «Ganados por esperar» (con los minutos que esperó), «Usados en el servicio» (cuando un viaje nuevo los usó) y «Devueltos (viaje no hecho)» (cuando ese viaje se canceló o no consiguió conductor: los puntos vuelven solos, una sola vez).',
      'La columna «Viaje» lleva el comienzo del número del viaje, para buscarlo en Pedidos.',
      'El libro de puntos no se puede editar ni borrar. Si un cliente reclama puntos que no ve, revisa el viaje: si se canceló o no hubo conductor, no da puntos; si terminó y esperó más que los minutos sin puntos de su ciudad, aparecen solos.',
    ],
    capturas: [
      cap(
        'ficha',
        'es',
        'La sección «Puntos de espera» de la ficha de un cliente: puntos disponibles, cuánto valen, ganados y usados en total, la regla en una línea y la tabla de movimientos con fecha, tipo, puntos, minutos esperados, monto y viaje.',
        'Los puntos de espera de un cliente y cada movimiento.',
      ),
    ],
    preguntas: [
      '¿Dónde veo los puntos de espera de un cliente?',
      '¿Por qué un viaje no le dio puntos?',
      '¿Puedo darle puntos a un cliente?',
    ],
    pasos: [
      'Abre Clientes y entra a la ficha de la persona.',
      'Baja hasta «Puntos de espera»: arriba el saldo y su valor, abajo cada movimiento con su viaje.',
      'Si reclama, busca el viaje en Pedidos con su número y mira si terminó y cuánto esperó.',
    ],
    nota: 'Nadie suma ni quita puntos a mano: el libro lo impide y el canario de salud avisa si un saldo queda en negativo.',
  },
  en: {
    id: 'customer-wait-points',
    titulo: 'A customer’s wait points: balance and activity',
    resumen:
      'On each customer’s page, the “Wait points” section shows how many points they have, what they are worth, what they earned and used, and every movement with its ride. View only: nobody adds or removes points by hand.',
    explicacion: [
      'The rule is a promotion set per country and per city in Settings → “Wait points”. The default: the first 2 minutes waiting for a driver earn no points; after that, 1 point per full minute, up to 10 per ride, and 10 points are worth USD 1. Points are credited only if the ride is completed. Each ride uses the rule in force when it was requested, and each point keeps the value it was earned with.',
      'Points only pay the Divoox service fee on rides in US dollars, never the driver’s fare. The driver gets the full fare, and Divoox keeps its commission minus what the points paid.',
      'The movements: “Earned by waiting” (with the minutes waited), “Used on the service fee” (when a new ride used them) and “Returned (ride not completed)” (when that ride was canceled or found no driver: the points come back automatically, only once).',
      'The “Ride” column shows the start of the ride number, so you can look it up in Orders.',
      'The points ledger cannot be edited or deleted. If a customer asks about points they do not see, check the ride: canceled rides and rides without a driver earn nothing; completed rides that waited longer than their city’s no-points minutes show up automatically.',
    ],
    capturas: [
      cap(
        'ficha',
        'en',
        'The “Wait points” section on a customer’s page: points available, what they are worth, total earned and used, the rule in one line, and the activity table with date, type, points, minutes waited, amount and ride.',
        'A customer’s wait points and every movement.',
      ),
    ],
    preguntas: [
      'Where do I see a customer’s wait points?',
      'Why didn’t a ride earn points?',
      'Can I give a customer points?',
    ],
    pasos: [
      'Open Customers and go to the person’s page.',
      'Scroll to “Wait points”: the balance and its value at the top, every movement with its ride below.',
      'If they ask about it, find the ride in Orders by its number and check whether it was completed and how long they waited.',
    ],
    nota: 'Nobody adds or removes points by hand: the ledger blocks it and the health check warns if a balance goes negative.',
  },
};

/**
 * C-ESPERA-PUNTOS-PROMO (13 dic 2026, Richard por Gerencia) — por país y por ciudad. La pantalla de la
 * promoción en Configuración: encender o apagar, sus números, el ejemplo en vivo y el historial.
 */
export const promoEsperaPuntosAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'wait-points-promotion',
    titulo: 'Espera con puntos: encender la promoción y fijar sus números',
    resumen:
      'En Configuración, «Espera con puntos» tiene una tarjeta por país y una por cada ciudad. En cada una se enciende o se apaga la promoción y se fijan sus números; la frase de ejemplo dice al momento cuánto gana un cliente que espera 7 minutos.',
    explicacion: [
      'Los números: minutos sin puntos al empezar, puntos por minuto, cuántos puntos valen cuánto (por ejemplo 10 puntos = 0,50 USD) y el tope de puntos por viaje.',
      'Una ciudad sin regla propia sigue la de su país; un país sin regla sigue la de fábrica (2 minutos sin puntos, 1 por minuto, 10 puntos = 1 USD, tope 10). «Usar la regla del país» quita la regla propia de una ciudad.',
      'Apagada: el pasajero no ve la tarjeta verde y nadie gana puntos nuevos. Los puntos que ya tiene se siguen usando.',
      'Un cambio vale solo para las esperas nuevas. Un viaje que ya estaba buscando conductor sigue con la regla con que se pidió, y los puntos ya ganados conservan su valor.',
      'El descuento lo paga Divoox de su parte. Al conductor nunca se le descuenta nada: cobra su viaje completo. Hay una prueba en el código que falla si eso cambia.',
      'Cada cambio queda en el historial de la misma pantalla: quién, cuándo, cómo estaba y cómo quedó. El historial no se borra.',
    ],
    capturas: [
      cap(
        'promo',
        'es',
        'La sección «Espera con puntos» en Configuración: la tarjeta del país y la de una ciudad, cada una con su interruptor, los minutos sin puntos, los puntos por minuto, el tope, cuántos puntos valen cuánto y la frase de ejemplo; abajo, el historial de cambios.',
        'La promoción de espera con puntos, por país y por ciudad.',
      ),
    ],
    preguntas: [
      '¿Cómo apago los puntos de espera en una ciudad?',
      '¿Cómo cambio cuánto valen los puntos?',
      '¿Quién cambió la promoción y cuándo?',
    ],
    pasos: [
      'Abre Configuración y baja hasta «Espera con puntos».',
      'Busca la tarjeta del país o de la ciudad y cambia el interruptor o los números.',
      'Lee la frase de ejemplo para comprobar el resultado y toca «Guardar».',
      'Mira el historial abajo: el cambio aparece con tu nombre y la hora.',
    ],
    nota: 'Lo que escribes se guarda solo como borrador: si sales sin guardar, al volver sigue ahí.',
  },
  en: {
    id: 'wait-points-promotion',
    titulo: 'Wait points: turn the promotion on and set its numbers',
    resumen:
      'In Settings, “Wait points” has one card per country and one per city. Each card turns the promotion on or off and sets its numbers; the example sentence shows right away what a rider who waits 7 minutes earns.',
    explicacion: [
      'The numbers: minutes with no points at the start, points per minute, how many points are worth how much (for example 10 points = USD 0.50) and the points cap per ride.',
      'A city with no rule of its own follows its country; a country with no rule follows the default (2 minutes with no points, 1 per minute, 10 points = USD 1, cap 10). “Use the country’s rule” removes a city’s own rule.',
      'Off: riders don’t see the green card and no one earns new points. Points they already have can still be used.',
      'A change applies only to new waits. A ride that was already looking for a driver keeps the rule it was requested with, and points already earned keep their value.',
      'Divoox pays the discount out of its own share. The driver is never charged anything: they get the full fare. A test in the code fails if that ever changes.',
      'Every change goes into the history on the same screen: who, when, what it was and what it became. The history can’t be deleted.',
    ],
    capturas: [
      cap(
        'promo',
        'en',
        'The “Wait points” section in Settings: the country card and a city card, each with its switch, minutes with no points, points per minute, cap, how many points are worth how much and the example sentence; below, the change history.',
        'The wait points promotion, per country and per city.',
      ),
    ],
    preguntas: [
      'How do I turn off wait points in a city?',
      'How do I change what points are worth?',
      'Who changed the promotion and when?',
    ],
    pasos: [
      'Open Settings and scroll to “Wait points”.',
      'Find the country or city card and change the switch or the numbers.',
      'Read the example sentence to check the result and tap “Save”.',
      'Check the history below: the change shows up with your name and the time.',
    ],
    nota: 'What you type is saved as a draft: if you leave without saving, it is still there when you come back.',
  },
};

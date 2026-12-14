import type { CapturaAyuda, GuiaAyuda, IdiomaAyuda } from './guias';

/**
 * C-RACHA-DIVOOX (14 dic 2026, Richard por Gerencia) — por ciudad; de fábrica, encendida en Venezuela.
 * La ayuda INTERNA de la Racha Divoox (nunca va a Docs públicos): la página de Dinero con el costo del
 * mes y el ranking, y la tarjeta de Configuración con los números por ciudad. Las capturas las saca
 * scripts/recorrido/capturas-racha.mjs.
 */
const cap = (nombre: string, idioma: IdiomaAyuda, alt: string, pie: string): CapturaAyuda => ({
  archivo: `racha-super-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const rachaAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'driver-streak',
    titulo: 'Racha Divoox: costo del mes y ranking',
    resumen:
      'En Dinero → «Racha Divoox» ves cuánto descuento ganaron los conductores este mes en cada ciudad, cuánto ya se usó en comisiones, el tope del mes y lo que sigue por usar; abajo, el ranking de conductores por días seguidos.',
    explicacion: [
      'La racha premia estar conectado: cada hora válida en su ciudad le da al conductor centavos de descuento en la comisión de Divoox de sus próximos viajes. Nunca es efectivo ni se retira, y vence a los 60 días (o lo que diga la ciudad).',
      '«Ganado» es lo que se acreditó este mes; «Usado en comisiones», lo que ya se descontó en viajes terminados (con cuántos viajes); «Tope del mes», el máximo de descuento de la ciudad (un porcentaje del servicio de Divoox del mes anterior); «Por usar», lo que los conductores todavía tienen vivo.',
      'Cuando una ciudad llega a su tope, ese mes ya no se descuenta más en esa ciudad: lo ganado espera al mes siguiente (si no vence antes). Si el mes anterior no tuvo servicio, ese mes no hay descuento.',
      'El ranking ordena por días seguidos y muestra la mejor racha, si tiene guardado el día de descanso protegido y su descuento por usar.',
      'Cada descuento queda en el libro del dinero: sale de la comisión de Divoox y vuelve al saldo del conductor. El canario de salud avisa si un descuento pasara del máximo por viaje o si una ciudad pasara su tope.',
    ],
    capturas: [
      cap(
        'costo',
        'es',
        'La página «Racha Divoox» del superadmin: la tabla del costo del mes por ciudad (ganado, usado en comisiones, viajes, tope del mes y por usar) y el ranking de conductores con sus días, su mejor racha, el descanso y su descuento por usar.',
        'El costo del mes y el ranking de la racha.',
      ),
    ],
    preguntas: [
      '¿Cuánto nos cuesta la racha este mes?',
      '¿Qué conductor tiene la racha más larga?',
      '¿Qué pasa cuando una ciudad llega a su tope?',
    ],
    pasos: [
      'Abre Dinero → «Racha Divoox».',
      'Mira la tabla del costo del mes: una fila por ciudad y el total abajo.',
      'Baja al ranking para ver a los conductores con más días seguidos.',
    ],
  },
  en: {
    id: 'driver-streak',
    titulo: 'Divoox Streak: monthly cost and ranking',
    resumen:
      'In Money → “Divoox Streak” you see how much discount drivers earned this month in each city, how much has already been used on fees, the monthly cap and what is still to use; below, the driver ranking by days in a row.',
    explicacion: [
      'The streak rewards staying online: every valid hour in their city gives the driver cents off the Divoox fee on their next rides. It is never cash, it can’t be withdrawn, and it expires after 60 days (or what the city sets).',
      '“Earned” is what was credited this month; “Used on fees,” what has already been taken off completed rides (with how many rides); “Monthly cap,” the city’s maximum discount (a percentage of last month’s Divoox fees); “Still to use,” what drivers still have available.',
      'When a city reaches its cap, no more discount is applied in that city that month: what was earned waits for the next month (unless it expires first). If last month had no fees, there is no discount that month.',
      'The ranking sorts by days in a row and shows the best streak, whether they have a protected rest day saved and their discount still to use.',
      'Every discount goes into the money ledger: it comes out of the Divoox fee and goes back to the driver’s balance. The health check warns if a discount ever went over the per-ride maximum or a city went over its cap.',
    ],
    capturas: [
      cap(
        'costo',
        'en',
        'The superadmin “Divoox Streak” page: the monthly cost table by city (earned, used on fees, rides, monthly cap and still to use) and the driver ranking with their days, best streak, rest day and discount still to use.',
        'The streak’s monthly cost and ranking.',
      ),
    ],
    preguntas: [
      'How much is the streak costing us this month?',
      'Which driver has the longest streak?',
      'What happens when a city reaches its cap?',
    ],
    pasos: [
      'Open Money → “Divoox Streak.”',
      'Check the monthly cost table: one row per city and the total at the bottom.',
      'Scroll down to the ranking to see the drivers with the most days in a row.',
    ],
  },
};

export const rachaConfigAyuda: Record<IdiomaAyuda, GuiaAyuda> = {
  es: {
    id: 'driver-streak-settings',
    titulo: 'Racha Divoox: los números de cada ciudad',
    resumen:
      'En Configuración, «Racha Divoox por ciudad» tiene una tarjeta para todas las ciudades y una por ciudad. En cada una se enciende o se apaga la racha y se fijan sus números; la frase de ejemplo dice al momento cuánto gana un conductor en su día 7.',
    explicacion: [
      'Los números: centavos por hora, rechazo máximo por hora, minutos para volver (si se desconecta él), a los cuántos minutos le llega el aviso al celular, horas para que el día cuente, el multiplicador por días, los bonos, el descuento máximo por viaje, el vencimiento y el tope del mes.',
      'Una ciudad sin regla propia sigue la de todas; si no hay regla de todas, la de fábrica: 1 centavo por hora, más de la mitad rechazadas no cuenta, 25 minutos para volver, aviso a los 15, 4 horas, ×1 / ×1,2 / ×1,5 / ×2 en los días 1, 3, 5 y 7, bonos de 2, 5 y 30 centavos a los 3, 7 y 30 días, hasta el 50 % de la comisión por viaje, vence a los 60 días y tope del 50 % del servicio del mes anterior. De fábrica está encendida solo en Venezuela.',
      'El descuento por viaje nunca puede pasar del 50 % de la comisión: la pantalla no deja guardarlo, el servidor lo rechaza y la base de datos tampoco lo acepta.',
      'El aviso tiene que llegar antes de que el conductor pierda lo de hoy (menos minutos que los de volver).',
      'Apagar la racha en una ciudad deja de sumar desde el próximo minuto; los conductores siguen usando lo que ya ganaron hasta que venza.',
      'Cada cambio queda en el historial de la misma pantalla: quién, cuándo, cómo estaba y cómo quedó. El historial no se edita ni se borra.',
    ],
    capturas: [
      cap(
        'config',
        'es',
        'La tarjeta «Racha Divoox por ciudad» en Configuración: el interruptor, los números de la ciudad, el multiplicador y los bonos, la frase de ejemplo y los botones «Guardar» y «Usar la regla de todas».',
        'Los números de la racha en una ciudad.',
      ),
    ],
    preguntas: [
      '¿Cómo apago la racha en una ciudad?',
      '¿Cómo cambio cuántos centavos da cada hora?',
      '¿Quién cambió la racha y cuándo?',
    ],
    pasos: [
      'Abre Configuración y baja hasta «Racha Divoox por ciudad».',
      'Busca la tarjeta de la ciudad (o la de todas) y cambia el interruptor o los números.',
      'Lee la frase de ejemplo para comprobar el resultado y toca «Guardar».',
      'Mira el historial abajo: el cambio aparece con tu nombre y la hora.',
    ],
    nota: 'Lo que escribes se guarda solo como borrador: si sales sin guardar, al volver sigue ahí.',
  },
  en: {
    id: 'driver-streak-settings',
    titulo: 'Divoox Streak: each city’s numbers',
    resumen:
      'In Settings, “Divoox Streak by city” has one card for all cities and one per city. Each card turns the streak on or off and sets its numbers; the example sentence shows right away what a driver earns on day 7.',
    explicacion: [
      'The numbers: cents per hour, max declines per hour, minutes to come back (if they go offline themselves), after how many minutes the phone alert arrives, hours for the day to count, the multiplier by day, the bonuses, the max discount per ride, the expiration and the monthly cap.',
      'A city with no rule of its own follows the all-cities rule; with no all-cities rule, the default: 1 cent per hour, more than half declined doesn’t count, 25 minutes to come back, alert at 15, 4 hours, ×1 / ×1.2 / ×1.5 / ×2 on days 1, 3, 5 and 7, bonuses of 2, 5 and 30 cents at 3, 7 and 30 days, up to 50% of the fee per ride, expires after 60 days and a cap of 50% of last month’s fees. By default it is on only in Venezuela.',
      'The discount per ride can never go over 50% of the fee: the screen won’t save it, the server rejects it and the database doesn’t accept it either.',
      'The alert has to arrive before the driver loses today’s discount (fewer minutes than the time to come back).',
      'Turning the streak off in a city stops adding from the next minute; drivers keep using what they already earned until it expires.',
      'Every change goes into the history on the same screen: who, when, what it was and what it became. The history can’t be edited or deleted.',
    ],
    capturas: [
      cap(
        'config',
        'en',
        'The “Divoox Streak by city” card in Settings: the switch, the city’s numbers, the multiplier and bonuses, the example sentence and the “Save” and “Use the all-cities rule” buttons.',
        'The streak’s numbers in one city.',
      ),
    ],
    preguntas: [
      'How do I turn off the streak in a city?',
      'How do I change how many cents each hour gives?',
      'Who changed the streak and when?',
    ],
    pasos: [
      'Open Settings and scroll to “Divoox Streak by city.”',
      'Find the city’s card (or the all-cities one) and change the switch or the numbers.',
      'Read the example sentence to check the result and tap “Save.”',
      'Check the history below: the change shows up with your name and the time.',
    ],
    nota: 'What you type is saved as a draft: if you leave without saving, it is still there when you come back.',
  },
};

import type { Idioma } from '@tumbite/compartido';
import type { Captura, Guia } from './guias';

/**
 * C-POR-HORAS (14 dic 2026, aprobado por Richard) — todos los países, se enciende por ciudad. Las
 * guías públicas «Pide un carro por horas» (pasajero, sección «Para pedir») y «Viajes por horas»
 * (conductor, sección «Repartidores»), en español e inglés. Sin ciudades ni datos reales, y sin los
 * precios de ninguna ciudad (los fija cada ciudad).
 *
 * Las capturas son de las apps web reales (Divoox y Driver) en un celular de 375, tomadas con
 * `scripts/docs/capturar-por-horas.mjs` contra el recorrido local o una vista previa:
 * `apps/panel/public/docs/recorrido-por-horas-<nombre>-<es|en>.webp`.
 */
export const POR_HORAS_PUBLICADA = true;

export const CAPTURAS_POR_HORAS = {
  pasajero: ['elegir', 'revisar', 'reloj'],
  conductor: ['oferta', 'reloj-driver'],
} as const;

const foto = (nombre: string, idioma: Idioma, alt: string, pie: string): Captura => ({
  src: `/docs/recorrido-por-horas-${nombre}-${idioma}.webp`,
  alt,
  pie,
});

export const GUIAS_POR_HORAS: Record<Idioma, { pasajero: Guia; conductor: Guia }> = {
  es: {
    pasajero: {
      id: 'ride-by-the-hour',
      titulo: 'Pide un carro por horas',
      resumen:
        'Reserva un carro con conductor por horas enteras, de 1 a 8. Haces todas las paradas que quieras dentro de la ciudad y el precio queda cerrado al pedir.',
      explicacion: [
        'En Carro, arriba, elige «Por horas». Toca cuántas horas lo necesitas: 1, 2, 3, 4 o «Más», hasta 8. Ves el total en grande y el precio de cada hora, de día y de noche.',
        'Cada hora se cobra con la tarifa del momento en que empieza: de día o de noche. La tarjeta que dice «Aplica ahora» es la de la hora de tu pedido.',
        'Elige dónde te buscamos y, si quieres, agrega tus paradas. Las paradas y los kilómetros dentro de la ciudad están incluidos, y el conductor te espera en el carro en cada parada. El servicio es dentro de la ciudad: una parada fuera de ella no se acepta.',
        'Toca «Revisar y pedir». Revisa el resumen, el total y la forma de pago, y toca «Pedir carro por N horas». El precio es cerrado: no cambia durante el servicio.',
        'El reloj empieza cuando te subes, o a los diez minutos de que tu conductor llegue si todavía no has salido. En la pantalla ves cuánto tiempo te queda y a qué hora terminas.',
        'Quince minutos antes del final te avisamos. Si necesitas más tiempo, toca «Agregar 1 hora»: ves su precio antes de tocar y se la pagas al conductor.',
        'Si terminas antes, pagas las horas que pediste. Si te pasas sin agregar una hora, tienes cinco minutos de cortesía; después, cada minuto se cobra al precio de la hora dividido entre sesenta.',
        'Se paga con tu saldo Divoox (se descuenta al pedir), en efectivo o con pago móvil (al subir al carro, al conductor).',
        'Durante el servicio, desde la misma pantalla llamas o le escribes a tu conductor, compartes tu viaje, agregas una parada con «+ Parada» y abres el Centro de seguridad.',
        'En las ciudades con Moto por horas es igual: una sola tarifa por hora, un pasajero y el casco incluido (tu conductor lleva uno para ti).',
      ],
      capturas: [
        foto(
          'elegir',
          'es',
          'La pantalla Por horas con los botones de 1 a 4 horas y Más, el total del servicio, el precio de la hora de día y de noche, la recogida y el botón Revisar y pedir.',
          'Elige cuántas horas y ves el total al momento.',
        ),
        foto(
          'revisar',
          'es',
          'El resumen del pedido por horas con la recogida, las paradas, las horas con su precio, el total, las reglas del servicio y el botón Pedir carro por 2 horas.',
          'Antes de pedir revisas el total y las reglas.',
        ),
        foto(
          'reloj',
          'es',
          'El servicio por horas en curso con el mapa, el reloj y la hora en que terminas, el conductor con su placa, los botones Llamar, Mensaje y Compartir, la próxima parada, el Centro de seguridad y el botón Agregar 1 hora con su precio.',
          'Durante el servicio ves el tiempo que te queda, tu conductor y tu próxima parada.',
        ),
      ],
      preguntas: [
        '¿Cómo pido un carro por horas?',
        '¿Cuántas paradas puedo hacer en un servicio por horas?',
        '¿Qué pasa si termino antes de tiempo?',
        '¿Puedo agregar más horas durante el servicio?',
        '¿Cuándo empieza a contar el reloj?',
      ],
      pasos: [
        'En Carro, toca «Por horas».',
        'Elige cuántas horas lo necesitas.',
        'Elige dónde te buscamos y agrega tus paradas si quieres.',
        'Toca «Revisar y pedir» y luego «Pedir carro por N horas».',
      ],
      nota: 'Por horas aparece solo en las ciudades donde el servicio está disponible.',
    },
    conductor: {
      id: 'drive-by-the-hour',
      titulo: 'Viajes por horas',
      resumen:
        'Un pasajero te reserva por horas enteras. La oferta te dice cuántas horas son y cuánto ganas. Durante el servicio ves el mismo reloj que el pasajero.',
      explicacion: [
        'La oferta dice «Por horas» y cuántas horas son, con lo que ganas por todo el servicio. Acéptala como cualquier viaje.',
        'Ve a la recogida y toca «Llegué». El reloj empieza cuando el pasajero sube, o a los diez minutos de tu llegada si todavía no ha salido.',
        'Si el pasajero paga en efectivo o con pago móvil, cobras las horas al subir, antes de iniciar el viaje.',
        'Lleva al pasajero a todas las paradas que te pida dentro de la ciudad y espéralo en el carro en cada una. Las paradas y los kilómetros dentro de la ciudad ya están incluidos en el precio.',
        'Quince minutos antes del final, los dos reciben un aviso. Si el pasajero agrega una hora, ves la hora nueva en tu reloj y cobras su precio en mano.',
        'Si el pasajero se pasa del tiempo sin agregar una hora, tiene cinco minutos de cortesía; después cada minuto se suma a lo que cobras.',
      ],
      capturas: [
        foto(
          'oferta',
          'es',
          'La oferta de un viaje por horas en Divoox Driver con la ganancia por las horas del servicio y la recogida.',
          'La oferta dice cuántas horas son y cuánto ganas.',
        ),
        foto(
          'reloj-driver',
          'es',
          'El reloj del servicio por horas en Divoox Driver con el tiempo que queda y la hora en que termina.',
          'Durante el servicio ves el tiempo que queda.',
        ),
      ],
      preguntas: [
        '¿Qué es un viaje por horas?',
        '¿Cuándo empieza a contar el reloj de un viaje por horas?',
        '¿Qué hago si el pasajero quiere más tiempo?',
      ],
      pasos: [
        'Acepta la oferta «Por horas».',
        'Toca «Llegué» en la recogida y, si paga en efectivo o pago móvil, cobra las horas al subir.',
        'Lleva al pasajero a sus paradas dentro de la ciudad.',
        'Termina el viaje cuando el reloj llegue a cero o cuando el pasajero termine.',
      ],
    },
  },
  en: {
    pasajero: {
      id: 'ride-by-the-hour',
      titulo: 'Book a car by the hour',
      resumen:
        'Book a car with a driver for whole hours, from 1 to 8. Make as many stops as you want inside the city, and the price is locked in when you book.',
      explicacion: [
        'In Car, at the top, choose “By the hour.” Tap how many hours you need: 1, 2, 3, 4 or “More,” up to 8. You see the total in large type and the price of each hour, by day and by night.',
        'Each hour is charged at the rate of the time it starts: day or night. The card that says “Applies now” is the one for the hour you book.',
        'Choose where we pick you up and, if you want, add your stops. Stops and miles inside the city are included, and your driver waits in the car at each stop. The service is inside the city: a stop outside it is not accepted.',
        'Tap “Review and book.” Check the summary, the total and the payment method, and tap “Book car for N hours.” The price is locked: it does not change during the service.',
        'The clock starts when you get in, or ten minutes after your driver arrives if you have not come out yet. On screen you see how much time is left and when you finish.',
        'We let you know fifteen minutes before the end. If you need more time, tap “Add 1 hour”: you see its price before you tap, and you pay it to your driver.',
        'If you finish early, you pay for the hours you booked. If you go over without adding an hour, you get five courtesy minutes; after that, each minute is charged at the hourly price divided by sixty.',
        'You pay with your Divoox balance (taken when you book), or in cash (to your driver when you get in).',
        'During the service, from the same screen you call or message your driver, share your trip, add a stop with “+ Stop” and open the Safety center.',
        'In cities with Moto by the hour it works the same way: one hourly rate, one rider and the helmet included (your driver brings one for you).',
      ],
      capturas: [
        foto(
          'elegir',
          'en',
          'The By the hour screen with the 1 to 4 hour buttons and More, the service total, the day and night hourly prices, the pickup and the Review and book button.',
          'Choose how many hours and see the total right away.',
        ),
        foto(
          'revisar',
          'en',
          'The hourly booking summary with the pickup, the stops, the hours with their price, the total, the service rules and the Book car for 2 hours button.',
          'Before you book, you check the total and the rules.',
        ),
        foto(
          'reloj',
          'en',
          'The hourly service in progress with the map, the clock and the time you finish, the driver with the license plate, the Call, Message and Share buttons, the next stop, the Safety center and the Add 1 hour button with its price.',
          'During the service you see the time you have left, your driver and your next stop.',
        ),
      ],
      preguntas: [
        'How do I book a car by the hour?',
        'How many stops can I make on an hourly booking?',
        'What happens if I finish early?',
        'Can I add more hours during the service?',
        'When does the clock start?',
      ],
      pasos: [
        'In Car, tap “By the hour.”',
        'Choose how many hours you need.',
        'Choose where we pick you up and add your stops if you want.',
        'Tap “Review and book,” then “Book car for N hours.”',
      ],
      nota: 'By the hour shows up only in cities where the service is available.',
    },
    conductor: {
      id: 'drive-by-the-hour',
      titulo: 'Rides by the hour',
      resumen:
        'A rider books you for whole hours. The offer tells you how many hours and how much you earn. During the service you see the same clock as the rider.',
      explicacion: [
        'The offer says “By the hour” and how many hours, with what you earn for the whole service. Accept it like any ride.',
        'Go to the pickup and tap “I’m here.” The clock starts when the rider gets in, or ten minutes after you arrive if they have not come out yet.',
        'If the rider pays in cash, you collect the hours when they get in, before you start the ride.',
        'Take the rider to every stop they ask for inside the city and wait in the car at each one. Stops and miles inside the city are already included in the price.',
        'Fifteen minutes before the end, you both get a notification. If the rider adds an hour, you see the new hour on your clock and collect its price in hand.',
        'If the rider goes over without adding an hour, they get five courtesy minutes; after that, each minute is added to what you collect.',
      ],
      capturas: [
        foto(
          'oferta',
          'en',
          'An hourly ride offer in Divoox Driver with the earnings for the hours of the service and the pickup.',
          'The offer says how many hours and how much you earn.',
        ),
        foto(
          'reloj-driver',
          'en',
          'The hourly service clock in Divoox Driver with the time left and the time it ends.',
          'During the service you see the time left.',
        ),
      ],
      preguntas: [
        'What is a ride by the hour?',
        'When does the clock of an hourly ride start?',
        'What do I do if the rider wants more time?',
      ],
      pasos: [
        'Accept the “By the hour” offer.',
        'Tap “I’m here” at the pickup and, if they pay in cash, collect the hours when they get in.',
        'Take the rider to their stops inside the city.',
        'End the ride when the clock reaches zero or when the rider is done.',
      ],
    },
  },
};

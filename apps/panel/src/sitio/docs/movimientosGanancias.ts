import type { Idioma } from '@tumbite/compartido';
import type { Guia } from './guias';

/**
 * C-AJUSTE-CON-NOMBRE (10 dic 2026, Richard: los conductores no entienden «Ajuste -$1.43») — todos los
 * países. Guía pública del conductor: qué es cada movimiento de Ganancias y por qué un saldo puede salir
 * en negativo. Capturas de las pantallas reales de Driver con datos neutros, cada idioma la suya.
 */
const ES: Guia = {
  id: 'earnings-activity',
  titulo: 'Entiende tus movimientos de Ganancias',
  resumen:
    'Cada movimiento dice qué fue. Lo que un pasajero debe de otro viaje no se suma al tuyo ni se te descuenta. Si tu saldo sale en negativo, no tienes que pagar nada ahora.',
  explicacion: [
    'En «Ganancias», en «Billetera», cada movimiento tiene su nombre y su fecha: entregas, propinas, propina extra del cliente, premios por tus metas, retiros y lo que Divoox te abona por los regalos o el Saldo Divoox de un pasajero.',
    'Si un pasajero debe la cancelación de otro viaje, esa deuda es con Divoox. No se suma a tu carrera, no tienes que cobrarla y no sale de tus ganancias.',
    'Hasta el 31 de diciembre de 2026 podía sumarse a un viaje en efectivo. Si la cobraste en uno de esos viajes, la ves en tu historial como «Cancelación que cobraste para Divoox», con la fecha del viaje.',
    'Si lo que tienes que devolver es más que lo que tienes abonado, el saldo sale como «Se descontará de tus ganancias». Se descuenta solo de lo próximo que Divoox te abone. No tienes que pagar nada ahora.',
  ],
  capturas: [
    {
      src: '/docs/movimientos-billetera-es.webp',
      alt: 'La billetera de Divoox Driver con la tarjeta «Se descontará de tus ganancias» y el movimiento «Cancelación que cobraste para Divoox», con su explicación.',
      pie: 'Un saldo en negativo, en palabras, y un movimiento de un viaje anterior al cambio.',
    },
  ],
  preguntas: [
    '¿Qué es «Cancelación que cobraste para Divoox»?',
    '¿Por qué mi saldo está en negativo?',
    '¿Tengo que pagarle algo a Divoox?',
    '¿Qué significa un «ajuste» en mis ganancias?',
  ],
  pasos: [
    'Abre «Ganancias» y toca «Billetera».',
    'Mira la tarjeta de arriba: tu saldo para retirar o, si está en negativo, de qué es.',
    'Baja a «Movimientos»: cada uno dice qué fue y cuándo.',
    'Si algo no te cuadra, escríbenos desde «Ayuda» con la fecha del movimiento.',
  ],
};

const EN: Guia = {
  id: 'earnings-activity',
  titulo: 'Understand your Earnings activity',
  resumen:
    'Every line says what it was. What a rider owes from another ride isn’t added to yours or taken out of your earnings. If your balance shows negative, you don’t have to pay anything now.',
  explicacion: [
    'In “Earnings,” under “Wallet,” every line has its own name and date: deliveries, tips, extra tips from customers, rewards for your goals, withdrawals, and what Divoox adds for a rider’s gift or Divoox Balance.',
    'If a rider owes a fee for canceling another ride, they owe it to Divoox. It isn’t added to your fare, you don’t have to collect it, and it doesn’t come out of your earnings.',
    'Until December 31, 2026, it could be added to a cash ride. If you collected it on one of those rides, you see it in your history as “Cancellation fee you collected for Divoox,” with the trip date.',
    'If what goes back is more than what you have added, the balance shows as “Will come out of your earnings.” It comes out of the next money Divoox adds. You don’t have to pay anything now.',
  ],
  capturas: [
    {
      src: '/docs/movimientos-billetera-en.webp',
      alt: 'The Divoox Driver wallet with the “Will come out of your earnings” card and the “Cancellation fee you collected for Divoox” line, with its explanation.',
      pie: 'A negative balance in plain words, and a line from a ride before the change.',
    },
  ],
  preguntas: [
    'What is “Cancellation fee you collected for Divoox”?',
    'Why is my balance negative?',
    'Do I have to pay Divoox anything?',
    'What does an “adjustment” in my earnings mean?',
  ],
  pasos: [
    'Open “Earnings” and tap “Wallet.”',
    'Look at the top card: your balance to withdraw or, if it’s negative, what it comes from.',
    'Scroll to “Activity”: every line says what it was and when.',
    'If something doesn’t add up, message us from “Help” with the date of the line.',
  ],
};

export const GUIA_MOVIMIENTOS: Record<Idioma, Guia> = { es: ES, en: EN };

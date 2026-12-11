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
    'Cada movimiento dice qué fue. Si cobraste una cancelación que el pasajero debía, ese monto es de Divoox; si tu saldo sale en negativo, no tienes que pagar nada ahora.',
  explicacion: [
    'En «Ganancias», en «Billetera», cada movimiento tiene su nombre y su fecha: entregas, propinas, propina extra del cliente, premios por tus metas, retiros y lo que Divoox te abona por los regalos o el Saldo Divoox de un pasajero.',
    'A veces un pasajero debe una cancelación de un viaje anterior y la paga contigo, junto con tu carrera. Esa parte es de Divoox y no de tu carrera. Por eso la ves como «Cancelación que cobraste para Divoox», con la fecha del viaje. El resto es tuyo.',
    'Al terminar un viaje así cobrado en efectivo o a tu celular, la pantalla del cobro te muestra el total, cuánto es tu carrera y cuánto es la cancelación anterior.',
    'Si lo que tienes que devolver es más que lo que tienes abonado, el saldo sale como «Se descontará de tus ganancias». Se descuenta solo de lo próximo que Divoox te abone. No tienes que pagar nada ahora.',
  ],
  capturas: [
    {
      src: '/docs/movimientos-cierre-es.webp',
      alt: 'La pantalla de Divoox Driver al terminar un viaje: el cobro al pasajero y el desglose entre la carrera y la cancelación anterior.',
      pie: 'Al terminar: cuánto cobras, cuánto es tu carrera y cuánto es la cancelación anterior.',
    },
    {
      src: '/docs/movimientos-billetera-es.webp',
      alt: 'La billetera de Divoox Driver con la tarjeta «Se descontará de tus ganancias» y el movimiento «Cancelación que cobraste para Divoox», con su explicación.',
      pie: 'Un saldo en negativo, en palabras, y el movimiento que dice qué fue.',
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
    'Every line says what it was. If you collected a cancellation fee the rider owed, that amount belongs to Divoox; if your balance shows negative, you don’t have to pay anything now.',
  explicacion: [
    'In “Earnings,” under “Wallet,” every line has its own name and date: deliveries, tips, extra tips from customers, rewards for your goals, withdrawals, and what Divoox adds for a rider’s gift or Divoox Balance.',
    'Sometimes a rider owes a cancellation fee from an earlier trip and pays it to you along with your fare. That part belongs to Divoox, not to your fare. You see it as “Cancellation fee you collected for Divoox,” with the trip date. The rest is yours.',
    'When you finish a trip like that paid in cash or to your phone, the collection screen shows the total, how much is your fare, and how much is the earlier fee.',
    'If what goes back is more than what you have added, the balance shows as “Will come out of your earnings.” It comes out of the next money Divoox adds. You don’t have to pay anything now.',
  ],
  capturas: [
    {
      src: '/docs/movimientos-cierre-en.webp',
      alt: 'The Divoox Driver screen at the end of a trip: the amount to collect and the split between the fare and the earlier cancellation fee.',
      pie: 'At the end: what you collect, your fare, and the earlier fee.',
    },
    {
      src: '/docs/movimientos-billetera-en.webp',
      alt: 'The Divoox Driver wallet with the “Will come out of your earnings” card and the “Cancellation fee you collected for Divoox” line, with its explanation.',
      pie: 'A negative balance in plain words, and the line that says what it was.',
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

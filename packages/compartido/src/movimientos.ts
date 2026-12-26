/**
 * C-AJUSTE-CON-NOMBRE (10 dic 2026, Richard: los conductores ven «Ajuste -$1.43» y no entienden) —
 * todos los países. Cada movimiento de la billetera se nombra según de dónde salió (el servidor lo
 * dice en `origen`) y un saldo negativo se explica en palabras. Solo textos: aquí no se mueve dinero.
 */
import type { Idioma } from './idiomas';

export type MovimientoNombrable = {
  monto: number;
  concepto: string;
  origen?: string | null;
  /** El viaje en que se cobró la cancelación («AAAA-MM-DD hh:mm:ss», UTC) y cómo se pagó. */
  viajeFecha?: string | null;
  metodoViaje?: string | null;
};

export type NombreMovimiento = { titulo: string; explicacion: string | null };

type Textos = {
  cancelacion: string;
  /** Pago en mano (efectivo, a su celular o la diferencia del saldo): se la entregó al conductor. */
  cancelacionEnMano: (dia: string) => string;
  /** Tarjeta: la autorización es solo por el viaje; no se afirma que el pasajero la pagó. */
  cancelacionTarjeta: string;
  cancelacionTarjetaDetalle: (dia: string) => string;
  origenes: Record<string, [string, string]>;
  cobroDevuelto: [string, string];
  retiroDevuelto: [string, string];
  ajuste: [string, string];
  negativoTitulo: string;
  negativoCancelaciones: string;
  negativoOtros: string;
};

const T: Record<Idioma, Textos> = {
  es: {
    cancelacion: 'Cancelación que cobraste para Divoox',
    cancelacionEnMano: (dia) =>
      `En tu viaje${dia}, el pasajero debía una cancelación anterior y te la pagó junto con la carrera. Ese monto es de Divoox; el resto es tuyo.`,
    cancelacionTarjeta: 'Cancelación anterior anotada en tu saldo',
    cancelacionTarjetaDetalle: (dia) =>
      `En tu viaje${dia}, pagado con tarjeta, se anotó una cancelación que el pasajero debía. Escríbenos desde Ayuda para revisarlo.`,
    origenes: {
      cancelacion_pagada: [
        'Cancelación que te pagaron',
        'El pasajero canceló o no se presentó, y el cargo es para ti.',
      ],
      anulacion_cancelacion: [
        'Te devolvimos el cargo de una cancelación',
        'El dinero volvió a tu billetera. Esta devolución no se suma a tus ganancias del periodo.',
      ],
      cobro_rechazado: [
        'Viaje no aprobado: el pago volvió al pasajero',
        'Revisamos ese viaje y no pudimos comprobar que tu pasajero iba contigo. Te devolvimos la comisión. Si crees que es un error, escríbenos desde Ayuda.',
      ],
      propina_extra: ['Propina extra del cliente', 'El cliente la sumó después de la entrega.'],
      devolucion: [
        'Devolución de un pedido a tu cargo',
        'Divoox le devolvió dinero al cliente y ese monto se cargó a tu saldo.',
      ],
      anuncio: ['Publicidad en Divoox', 'Un pedido que llegó por tu anuncio.'],
      premio: [
        'Premio por tus metas',
        'Lo ganaste con Divoox Rewards. Se usa en la app; no se retira.',
      ],
      regalo_a_saldo: [
        'De tus ganancias al saldo para comisiones',
        'Ese dinero no se perdió. Pasó de tus ganancias al saldo para viajes, donde se usa para pagar comisiones. Ya no está disponible para retirar.',
      ],
      // C-DEVOLVER-A-GANANCIAS: la excepción que hace el equipo a mano.
      saldo_a_ganancias: [
        'Divoox devolvió a tus ganancias lo que habías pasado a tu saldo',
        'Lo hizo nuestro equipo a mano, por esta vez. Salió de tu saldo para comisiones y ya lo puedes retirar.',
      ],
      regalo_pagado: ['Regalos que Divoox te pagó', 'Ya lo recibiste, así que sale de tu saldo.'],
      cobro_efectivo: ['Cobro en efectivo', 'Salió de tu saldo para cobrarlo en efectivo.'],
    },
    cobroDevuelto: ['Cobro en efectivo anulado', 'El dinero volvió a tu saldo.'],
    retiroDevuelto: ['Retiro anulado: volvió a tu saldo', 'El dinero volvió a tu saldo.'],
    ajuste: [
      'Ajuste hecho por Divoox',
      'Si no sabes de qué es, escríbenos desde Ayuda y te lo explicamos.',
    ],
    negativoTitulo: 'Se descontará de tus ganancias',
    negativoCancelaciones:
      'Son cancelaciones que cobraste en tus viajes y son de Divoox. Se descuentan solas de lo próximo que Divoox te abone aquí. No tienes que pagar nada ahora.',
    negativoOtros:
      'Son cargos de Divoox; cada uno está en «Movimientos». Se descuentan solos de lo próximo que Divoox te abone aquí. No tienes que pagar nada ahora.',
  },
  en: {
    cancelacion: 'Cancellation fee you collected for Divoox',
    cancelacionEnMano: (dia) =>
      `On your trip${dia}, the rider owed an earlier cancellation fee and paid it to you along with the fare. That amount belongs to Divoox; the rest is yours.`,
    cancelacionTarjeta: 'Earlier cancellation fee noted on your balance',
    cancelacionTarjetaDetalle: (dia) =>
      `On your trip${dia}, paid by card, a cancellation fee the rider owed was noted on your balance. Message us from Help so we can review it.`,
    origenes: {
      cancelacion_pagada: [
        'Cancellation fee paid to you',
        'The rider canceled or didn’t show up, and the fee is yours.',
      ],
      anulacion_cancelacion: [
        'We refunded a cancellation fee',
        'The money is back in your wallet. This refund does not count toward your earnings for the period.',
      ],
      cobro_rechazado: [
        'Trip not approved: the payment went back to the rider',
        'We reviewed that trip and couldn’t confirm your rider was with you. We returned your commission. If you think this is a mistake, message us from Help.',
      ],
      propina_extra: ['Extra tip from the customer', 'The customer added it after the delivery.'],
      devolucion: [
        'Refund for an order charged to you',
        'Divoox refunded the customer and that amount was charged to your balance.',
      ],
      anuncio: ['Divoox advertising', 'An order that came from your ad.'],
      premio: [
        'Reward for your goals',
        'You earned it with Divoox Rewards. It’s used in the app and can’t be withdrawn.',
      ],
      regalo_a_saldo: [
        'From earnings to your balance for commissions',
        'This money was not lost. It moved from your earnings to your trip balance to cover fees. It is no longer available to withdraw.',
      ],
      saldo_a_ganancias: [
        'Divoox moved back to your earnings what you had moved to your balance',
        'Our team did this by hand, this one time. It left your balance for commissions and you can now withdraw it.',
      ],
      regalo_pagado: [
        'Gifts Divoox paid you',
        'You already received it, so it leaves your balance.',
      ],
      cobro_efectivo: ['Cash pickup', 'It left your balance so you can collect it in cash.'],
    },
    cobroDevuelto: ['Cash pickup canceled', 'The money is back in your balance.'],
    retiroDevuelto: [
      'Withdrawal canceled: back in your balance',
      'The money is back in your balance.',
    ],
    ajuste: [
      'Adjustment made by Divoox',
      'If you don’t know what it is, message us from Help and we’ll explain it.',
    ],
    negativoTitulo: 'Will come out of your earnings',
    negativoCancelaciones:
      'These are cancellation fees you collected on your trips, and they belong to Divoox. They come out of the next money Divoox adds here. You don’t have to pay anything now.',
    negativoOtros:
      'These are Divoox charges; each one is under “Activity.” They come out of the next money Divoox adds here. You don’t have to pay anything now.',
  },
};

const dia = (fecha: string | null | undefined, idioma: Idioma): string => {
  if (!fecha) return '';
  const d = new Date(`${fecha.replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return '';
  const texto = d.toLocaleDateString(idioma === 'es' ? 'es' : 'en-US', {
    day: 'numeric',
    month: 'long',
  });
  return idioma === 'es' ? ` del ${texto}` : ` on ${texto}`;
};

const textos = (idioma: Idioma): Textos => (idioma === 'es' ? T.es : T.en);

/**
 * El nombre de un movimiento que necesita explicación. Devuelve `null` en los de siempre (venta,
 * entrega, propina, retiro al banco, regalo, Saldo Divoox, retiro por pago móvil ya apartado), que la
 * pantalla nombra por su concepto.
 */
export function nombrarMovimiento(m: MovimientoNombrable, idioma: Idioma): NombreMovimiento | null {
  const t = textos(idioma);
  const par = ([titulo, explicacion]: [string, string]) => ({ titulo, explicacion });
  if (m.origen === 'cancelacion_cobrada') {
    const cuando = dia(m.viajeFecha, idioma);
    return m.metodoViaje === 'tarjeta'
      ? { titulo: t.cancelacionTarjeta, explicacion: t.cancelacionTarjetaDetalle(cuando) }
      : { titulo: t.cancelacion, explicacion: t.cancelacionEnMano(cuando) };
  }
  if (m.origen === 'cobro_efectivo' && m.monto > 0) return par(t.cobroDevuelto);
  const conocido = m.origen ? t.origenes[m.origen] : undefined;
  if (conocido) return par(conocido);
  return m.concepto === 'ajuste' ? par(t.ajuste) : null;
}

/** Igual, pero siempre con título (para las pruebas y las listas sin nombres propios). */
export function nombreMovimiento(m: MovimientoNombrable, idioma: Idioma): NombreMovimiento {
  const n = nombrarMovimiento(m, idioma);
  if (n) return n;
  if (m.origen === 'pago_movil' && m.monto > 0) {
    const [titulo, explicacion] = textos(idioma).retiroDevuelto;
    return { titulo, explicacion };
  }
  return { titulo: m.concepto, explicacion: null };
}

/**
 * La tarjeta de un saldo negativo, en palabras. Es verdad porque el saldo es la suma de los
 * movimientos: lo negativo se compensa solo con lo siguiente que Divoox abone, y nada se cobra aparte.
 */
export function explicarNegativo(
  saldo: number,
  movimientos: MovimientoNombrable[],
  idioma: Idioma,
): { titulo: string; texto: string } | null {
  if (saldo >= 0) return null;
  const t = textos(idioma);
  const cargos = movimientos.filter((m) => m.monto < 0 && m.concepto !== 'retiro');
  const soloCancelaciones =
    cargos.length > 0 &&
    cargos.every((m) => m.origen === 'cancelacion_cobrada' && m.metodoViaje !== 'tarjeta');
  return {
    titulo: t.negativoTitulo,
    texto: soloCancelaciones ? t.negativoCancelaciones : t.negativoOtros,
  };
}

/**
 * Al terminar un viaje cuyo total incluye una cancelación anterior: qué parte es la carrera y qué
 * parte es de Divoox. `null` si no hubo cancelación. Montos en centavos de la moneda del viaje.
 */
export function desgloseCancelacion(
  total: number | null | undefined,
  deuda: number | null | undefined,
  idioma: Idioma,
) {
  if (total == null || !deuda || deuda <= 0 || deuda > total) return null;
  const es = idioma === 'es';
  return {
    titulo: es
      ? 'El total incluye una cancelación anterior'
      : 'The total includes an earlier cancellation fee',
    lineas: [
      { texto: es ? 'Total del viaje' : 'Trip total', monto: total },
      { texto: es ? 'Tu carrera' : 'Your fare', monto: total - deuda },
      { texto: es ? 'Cancelación anterior (de Divoox)' : 'Earlier fee (Divoox’s)', monto: deuda },
    ],
    ayuda: es
      ? 'El pasajero la debía. La verás en Ganancias como «Cancelación que cobraste para Divoox»; no tienes que pagar nada ahora.'
      : 'The rider owed it. You’ll see it in Earnings as “Cancellation fee you collected for Divoox”; you don’t have to pay anything now.',
  };
}

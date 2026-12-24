import type { Idioma } from '@tumbite/compartido';

/**
 * C-ETIQUETAS-BILLETERA (9 dic 2026, Richard) — todos los países. Cada movimiento de la billetera de
 * Driver con el nombre de lo que de verdad pasó. El servidor dice de dónde salió (`origen`, por su
 * referencia); el concepto contable solo es el último recurso. Antes el cobro en efectivo con el
 * Gerente salía «Retiro a tu banco» y pasar las ganancias al saldo salía «Ajuste».
 * C-PROMO-PASADA-A-SALDO (12 dic 2026): ningún movimiento dice «Ajuste» a secas, y lo pasado al saldo
 * indica el traslado sin atribuir una promoción que el origen no acredita.
 */
export type MovimientoEtiqueta = {
  monto: number;
  concepto: 'venta' | 'entrega' | 'propina' | 'retiro' | 'ajuste' | 'regalo';
  origen?: string | null;
};

const T = {
  es: {
    conceptos: {
      venta: 'Venta',
      entrega: 'Entrega',
      propina: 'Propina',
      retiro: 'Retiro a tu banco',
      ajuste: 'Ajuste hecho por Divoox',
      regalo: 'Regalo',
    },
    anulacion: 'Te devolvimos el cargo de una cancelación',
    saldoPasajero: 'Saldo Divoox del pasajero',
    retiroPagoMovil: 'Retiro a tu pago móvil',
    devueltoPagoMovil: 'Retiro anulado: volvió a tu saldo',
    cobroEfectivo: 'Cobro en efectivo con tu Gerente',
    cobroEfectivoDevuelto: 'Código vencido: volvió a tus ganancias',
    regaloASaldo: 'De tus ganancias al saldo para comisiones',
    saldoAGanancias: 'Divoox devolvió a tus ganancias lo que habías pasado a tu saldo',
  },
  en: {
    conceptos: {
      venta: 'Sale',
      entrega: 'Delivery',
      propina: 'Tip',
      retiro: 'Withdrawal to your bank',
      ajuste: 'Adjustment made by Divoox',
      regalo: 'Gift',
    },
    anulacion: 'We refunded a cancellation fee',
    saldoPasajero: 'Rider’s Divoox Balance',
    retiroPagoMovil: 'Withdrawal to your mobile payment',
    devueltoPagoMovil: 'Withdrawal canceled: back in your balance',
    cobroEfectivo: 'Cash pickup with your Zone Manager',
    cobroEfectivoDevuelto: 'Code expired: back in your earnings',
    regaloASaldo: 'From earnings to your balance for commissions',
    saldoAGanancias: 'Divoox moved back to your earnings what you had moved to your balance',
  },
};

export function etiquetaMovimiento(m: MovimientoEtiqueta, idioma: Idioma): string {
  const t = idioma === 'en' ? T.en : T.es;
  switch (m.origen) {
    case 'saldo_divoox':
      return t.saldoPasajero;
    case 'pago_movil':
      return m.monto < 0 ? t.retiroPagoMovil : t.devueltoPagoMovil;
    case 'cobro_efectivo':
      return t.cobroEfectivo;
    case 'cobro_efectivo_devuelto':
      return t.cobroEfectivoDevuelto;
    case 'regalo_a_saldo':
      return t.regaloASaldo;
    case 'anulacion_cancelacion':
      return t.anulacion;
    case 'saldo_a_ganancias':
      return t.saldoAGanancias;
    default:
      return new Map(Object.entries(t.conceptos)).get(m.concepto) ?? m.concepto;
  }
}

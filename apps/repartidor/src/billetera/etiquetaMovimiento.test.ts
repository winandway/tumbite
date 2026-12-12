import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { etiquetaMovimiento } from './etiquetaMovimiento';

/**
 * C-ETIQUETAS-BILLETERA (9 dic 2026, Richard) — todos los países. Cada movimiento con el nombre de lo
 * que de verdad pasó, en los dos idiomas.
 */
describe('C-ETIQUETAS-BILLETERA: la billetera de Driver', () => {
  it('el cobro en efectivo con el Gerente no sale «Retiro a tu banco»', () => {
    const m = { monto: -500, concepto: 'retiro' as const, origen: 'cobro_efectivo' };
    expect(etiquetaMovimiento(m, 'es')).toBe('Cobro en efectivo con tu Gerente');
    expect(etiquetaMovimiento(m, 'en')).toBe('Cash pickup with your Zone Manager');
  });
  it('el código vencido vuelve a sus ganancias con su nombre', () => {
    const m = { monto: 500, concepto: 'retiro' as const, origen: 'cobro_efectivo_devuelto' };
    expect(etiquetaMovimiento(m, 'es')).toBe('Código vencido: volvió a tus ganancias');
    expect(etiquetaMovimiento(m, 'en')).toBe('Code expired: back in your earnings');
  });
  it('pasar las ganancias al saldo para trabajar no sale «Ajuste»', () => {
    const m = { monto: -300, concepto: 'ajuste' as const, origen: 'regalo_a_saldo' };
    expect(etiquetaMovimiento(m, 'es')).toBe(
      'Pagado con promoción: pasado a tu saldo para comisiones',
    );
    expect(etiquetaMovimiento(m, 'en')).toBe(
      'Paid with a promotion: moved to your balance for commissions',
    );
  });
  it('lo de siempre se queda igual', () => {
    expect(etiquetaMovimiento({ monto: -200, concepto: 'retiro' }, 'es')).toBe('Retiro a tu banco');
    expect(
      etiquetaMovimiento({ monto: 100, concepto: 'regalo', origen: 'saldo_divoox' }, 'es'),
    ).toBe('Saldo Divoox del pasajero');
    expect(
      etiquetaMovimiento({ monto: -100, concepto: 'retiro', origen: 'pago_movil' }, 'en'),
    ).toBe('Withdrawal to your mobile payment');
  });
  it('la billetera usa esta pieza (nada de etiquetas sueltas)', () => {
    const fuente = readFileSync(new URL('../Billetera.tsx', import.meta.url), 'utf8');
    expect(fuente).toContain('etiquetaMovimiento(m, idioma)');
  });
});

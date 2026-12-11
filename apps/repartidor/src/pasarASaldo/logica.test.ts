import { describe, expect, it } from 'vitest';
import { montoAPasar, mostrarPasarASaldo } from './logica';

/**
 * C-GANANCIAS-A-SALDO (8 dic 2026, Richard): el conductor usa sus ganancias como saldo para trabajar,
 * con un toque. «Pasar todo» o el monto que escriba; nunca más de lo que tiene.
 */
describe('C-GANANCIAS-A-SALDO: pasar ganancias a mi saldo', () => {
  it('se ofrece solo cuando hay ganancias que se pueden pasar', () => {
    expect(mostrarPasarASaldo(null)).toBe(false);
    expect(mostrarPasarASaldo({ regalosPorCobrar: 0 })).toBe(false);
    expect(mostrarPasarASaldo({})).toBe(false);
    expect(mostrarPasarASaldo({ regalosPorCobrar: 500 })).toBe(true);
  });

  it('vacío es «todo»; un monto válido pasa en centavos; nunca más de lo que tiene ni cero', () => {
    expect(montoAPasar('', 3140)).toEqual({ monto: 3140 });
    expect(montoAPasar('10', 3140)).toEqual({ monto: 1000 });
    expect(montoAPasar('10,50', 3140)).toEqual({ monto: 1050 });
    expect(montoAPasar('31.40', 3140)).toEqual({ monto: 3140 });
    expect(montoAPasar('40', 3140)).toEqual({ fallo: 'mucho' });
    expect(montoAPasar('0', 3140)).toEqual({ fallo: 'monto' });
    expect(montoAPasar('abc', 3140)).toEqual({ fallo: 'monto' });
  });
});

import { describe, expect, it } from 'vitest';
import { centavosDe, falloRetiro } from './logica';

describe('C-RETIRO-PAGO-MOVIL: la pantalla avisa antes de mandar', () => {
  const v = { monto: '20', banco: '0102', cedula: 'V-12345678', telefono: '0414-0000001' };
  it('con todo bien no hay fallo', () => {
    expect(falloRetiro(v, 'VE', 100, 3_000)).toBeNull();
  });
  it('señala la casilla que falta', () => {
    expect(falloRetiro({ ...v, banco: '' }, 'VE', 100, 3_000)).toBe('banco');
    expect(falloRetiro({ ...v, cedula: 'x' }, 'VE', 100, 3_000)).toBe('cedula');
    expect(falloRetiro({ ...v, telefono: '0212' }, 'VE', 100, 3_000)).toBe('telefono');
    expect(falloRetiro({ ...v, monto: '0.5' }, 'VE', 100, 3_000)).toBe('monto');
    expect(falloRetiro({ ...v, monto: '31' }, 'VE', 100, 3_000)).toBe('monto');
  });
  it('lee el monto con coma o punto, en centavos enteros', () => {
    expect(centavosDe('30,50')).toBe(3_050);
    expect(centavosDe('30.5')).toBe(3_050);
    expect(centavosDe('abc')).toBeNull();
  });
});

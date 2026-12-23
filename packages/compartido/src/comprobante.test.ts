import { expect, it } from 'vitest';
import { avisoLectura, extraerComprobante, montoDeRecarga } from './comprobante';
it('conserva ceros iniciales, banco de origen y centavos', () => {
  expect(
    extraerComprobante(
      'Referencia: 00012345\nBanco origen: Mercantil\nBanco destino: Banesco\nMonto: Bs. 4.703,85',
    ),
  ).toEqual({ referencia: '00012345', banco: '0105', centavos: 470385, moneda: 'VES' });
});
it('lee confirmación, dos líneas y formato internacional', () => {
  expect(
    extraerComprobante('Confirmation number\nAB-012345\nAmount USD 1,234.56\nSending bank: 0102'),
  ).toEqual({ referencia: 'AB-012345', banco: '0102', centavos: 123456, moneda: 'USD' });
});
it('omite teléfonos, cédulas, cuentas, destino, códigos incompletos y montos ambiguos', () => {
  expect(
    extraerComprobante(
      'Teléfono: 04140000000\nBanco receptor: 0102\nMonto Bs 1.200\nReferencia: 12\nCédula 123456',
    ),
  ).toEqual({});
  expect(
    extraerComprobante('Ref: 123456\nRef: 012345\nMonto: Bs 123,45\nMonto: Bs 673,00'),
  ).toEqual({});
});
it('no confunde dólares y bolívares, ni redondea una conversión que no cuadra', () => {
  const d = extraerComprobante('Número de operación: 00001111\nMonto Bs 4.703,85');
  expect(d.referencia).toBe('00001111');
  expect(montoDeRecarga(d, 'VES', 940.7704)).toBe('5.00');
  expect(montoDeRecarga(d, 'USD', 940.7704)).toBe('');
  expect(montoDeRecarga({ ...d, centavos: 470386 }, 'VES', 940.7704)).toBe('');
});

it('advierte diferencias de moneda o monto y ofrece ingreso manual', () => {
  const d = extraerComprobante('Monto: USD 5.00');
  expect(avisoLectura(d, false, 'VES', 500)).toContain('no coincide');
  expect(avisoLectura(d, true, 'USD', 400)).toContain('differs');
  expect(avisoLectura({}, false, 'USD')).toContain('a mano');
  expect(extraerComprobante('Banco origen: 0105\nBanco origen: 0102').banco).toBeUndefined();
});

import { readFileSync } from 'node:fs';
import { it, expect } from 'vitest';
const inicio = readFileSync(new URL('../Inicio.tsx', import.meta.url), 'utf8');
const dinero = readFileSync(new URL('../Billetera.tsx', import.meta.url), 'utf8');
const pago = readFileSync(new URL('../grandes/RecargaPagoMovil.tsx', import.meta.url), 'utf8');
const retiro = readFileSync(
  new URL('../retiroPagoMovil/RetiroPagoMovil.tsx', import.meta.url),
  'utf8',
);
it('todos los accesos a recarga seleccionan viajes', () => {
  expect(inicio.match(/alRecargar=\{verSaldoViajes\}/g)?.length).toBe(3);
  expect(inicio.includes("case 'recargar':\n        return verSaldoViajes()")).toBe(true);
});
it('ganancias y retiros son verdes y los negativos no', () => {
  expect(dinero.includes("negativo ? C.secundario : '#087442'")).toBe(true);
  expect(retiro.includes('texto={t.retirar} exito')).toBe(true);
});
it('ofrece compra y alternativa sin pago móvil', () => {
  expect(inicio.includes('testID="comprar-saldo"')).toBe(true);
  expect(pago.includes('recarga-pm-reintentar')).toBe(true);
  expect(pago.includes('en persona')).toBe(true);
});
it('viajes queda fuera de Estados Unidos y la recarga refleja el saldo del servidor', () => {
  expect(inicio.includes("prepago.pais !== 'US'")).toBe(true);
  expect(inicio.includes('alActualizar={cargarPrepago}')).toBe(true);
});

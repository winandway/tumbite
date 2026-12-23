import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const inicio = readFileSync(new URL('../Inicio.tsx', import.meta.url), 'utf8');
const billetera = readFileSync(new URL('../Billetera.tsx', import.meta.url), 'utf8');
describe('Billetera según la zona del conductor', () => {
  it('abre los bolsillos sin un segundo selector de informes', () => {
    expect(inicio.includes('<CabeceraBilletera')).toBe(true);
    expect(inicio.includes('activa={pestanaGan}')).toBe(false);
  });
  it('abre el alta bancaria de Stripe directamente', () => {
    expect(inicio.includes('/panel/earnings?banco=1')).toBe(true);
  });
  it('no permite retirar un dólar por Stripe cuando el servidor exige diez', () => {
    expect(billetera.includes('datos.saldo >= 100 ?')).toBe(false);
  });
});

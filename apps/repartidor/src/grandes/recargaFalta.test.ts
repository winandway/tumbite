import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { avisoDelMonto, faltaDelMonto } from './recargaFalta';

/** C-RECARGA-MONTO-CLARO (30 dic 2026): quien ya pagó sabe qué le falta para enviar su recarga. */
describe('C-RECARGA-MONTO-CLARO', () => {
  it('distingue el monto sin escribir, el bajo y el que parece en bolívares', () => {
    expect(faltaDelMonto('', 0, 200, 10_000)).toBe('vacio');
    expect(faltaDelMonto('  ', 0, 200, 10_000)).toBe('vacio');
    expect(faltaDelMonto('1', 100, 200, 10_000)).toBe('bajo');
    expect(faltaDelMonto('1995,10', 199_510, 200, 10_000)).toBe('alto');
    expect(faltaDelMonto('2', 200, 200, 10_000)).toBeNull();
    expect(faltaDelMonto('100', 10_000, 200, 10_000)).toBeNull();
  });

  it('el aviso dice qué hacer, no solo los límites', () => {
    expect(avisoDelMonto('vacio', '$2,00', '$100,00', false)).toMatch(/^Falta el monto\. Escribe/);
    expect(avisoDelMonto('alto', '$2,00', '$100,00', false)).toContain('no en bolívares');
    expect(avisoDelMonto('vacio', '$2.00', '$100.00', true)).toMatch(/^The amount is missing/);
  });

  it('la captura queda lista antes de leerla: la lectura no traba el envío', () => {
    const pantalla = readFileSync(join(__dirname, 'RecargaPagoMovil.tsx'), 'utf8');
    const lista = pantalla.indexOf('setCaptura(s.captura)');
    expect(lista).toBeGreaterThan(0);
    expect(lista).toBeLessThan(pantalla.indexOf('await leer(blob)'));
    expect(pantalla).toContain('recarga-pm-monto-abajo');
  });
});

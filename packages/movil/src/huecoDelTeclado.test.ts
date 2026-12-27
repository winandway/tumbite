import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BARRA_DE_ABAJO, huecoDelTeclado } from './huecoDelTeclado';

/**
 * C-DIRECCION-SOBRE-EL-TECLADO (27 dic 2026), todos los países, Android. Visto en el emulador (360 × 640): de cinco
 * direcciones se veían dos, y al arrastrar con el teclado abierto la lista no se movía.
 */
describe('C-DIRECCION-SOBRE-EL-TECLADO: se puede deslizar hasta la última dirección sugerida', () => {
  it('con el teclado abierto deja libre todo lo que tapa', () => {
    expect(huecoDelTeclado({ sistema: 'android', altoTeclado: 299.5, sugerencias: 5 })).toBe(
      300 + BARRA_DE_ABAJO,
    );
  });
  it('sin teclado, sin sugerencias o en iPhone no agrega ningún hueco', () => {
    expect(huecoDelTeclado({ sistema: 'android', altoTeclado: 0, sugerencias: 5 })).toBe(0);
    expect(huecoDelTeclado({ sistema: 'android', altoTeclado: 300, sugerencias: 0 })).toBe(0);
    expect(huecoDelTeclado({ sistema: 'ios', altoTeclado: 300, sugerencias: 5 })).toBe(0);
  });
  it('la pieza única de direcciones lo pone justo debajo de la lista', () => {
    const s = readFileSync(join(import.meta.dirname, 'CampoDireccion.tsx'), 'utf8');
    const lista = s.indexOf('`sugerencia-direccion-${i}`');
    const hueco = s.indexOf('testID="hueco-del-teclado"');
    expect(lista).toBeGreaterThan(0);
    expect(hueco).toBeGreaterThan(lista);
    expect(hueco).toBeLessThan(s.indexOf('{s.sinServicio ?'));
    expect(s).toContain("Keyboard.addListener('keyboardDidShow'");
    expect(s).toContain("Keyboard.addListener('keyboardDidHide'");
  });
});

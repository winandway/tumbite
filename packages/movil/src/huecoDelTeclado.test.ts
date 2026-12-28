import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BARRA_DE_ABAJO, huecoDelTeclado, seguirTeclado } from './huecoDelTeclado';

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
  it('al cerrar el teclado el hueco se quita, y al salir de la pantalla deja de escuchar', () => {
    let alto = -1;
    let abrir: (n: number) => void = () => {};
    let cerrar = () => {};
    let quitados = 0;
    const remove = () => void quitados++;
    const teclado = {
      alAbrir: (f: (n: number) => void) => ((abrir = f), { remove }),
      alCerrar: (f: () => void) => ((cerrar = f), { remove }),
    };
    const hueco = () => huecoDelTeclado({ sistema: 'android', altoTeclado: alto, sugerencias: 5 });
    const parar = seguirTeclado('android', teclado, (n) => (alto = n));
    abrir(300);
    expect(hueco()).toBeGreaterThanOrEqual(300);
    cerrar();
    expect(hueco()).toBe(0);
    parar?.();
    expect(quitados).toBe(2);
    expect(seguirTeclado('ios', teclado, () => {})).toBeUndefined();
  });
  it('la pieza única lo pone al final: después de la lista y de «Fijar en el mapa»', () => {
    const s = readFileSync(join(import.meta.dirname, 'CampoDireccion.tsx'), 'utf8');
    const hueco = s.indexOf('testID="hueco-del-teclado"');
    expect(hueco).toBeGreaterThan(s.indexOf('`sugerencia-direccion-${i}`'));
    expect(hueco).toBeGreaterThan(s.indexOf("'fijar-en-mapa'"));
    expect(s.indexOf("'fijar-en-mapa'")).toBeGreaterThan(0);
  });
  it('en Paradas el botón de quitar se queda junto a la casilla, no al fondo de la lista', () => {
    const s = readFileSync(
      join(import.meta.dirname, '../../../apps/cliente/src/viajes/Paradas.tsx'),
      'utf8',
    );
    const fila = s.slice(s.indexOf('paradas.map((p, i) =>'), s.indexOf('<CampoDireccion'));
    expect(fila).toContain("alignItems: 'flex-start'");
  });
});

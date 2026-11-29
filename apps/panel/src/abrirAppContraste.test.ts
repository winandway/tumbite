import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-ENLACES-ABREN-APP · contraste (29 nov 2026): el botón «Abrir» de la franja «Abrir en la app» en
 * la web del celular era blanco sobre #F20D20 (4,0:1) y la revisión de accesibilidad del recorrido lo
 * frenaba. Comprobado en ROJO con #F20D20: la prueba pide 4,5:1 (AA, letra normal).
 */
const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [
    number,
    number,
    number,
  ];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contraste = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
};

describe('C-ENLACES-ABREN-APP · el botón «Abrir» pasa el contraste AA', () => {
  it('fondo y letra del botón con 4,5:1 o más', () => {
    const js = readFileSync(join(__dirname, '..', 'public', 'abrir-app.js'), 'utf8');
    const estilo = js.slice(js.indexOf('abrir.style.cssText'), js.indexOf('cerrar.onclick'));
    const fondo = /background:(#[0-9A-Fa-f]{6})/.exec(estilo)?.[1];
    const letra = /[^-]color:(#[0-9A-Fa-f]{6})/.exec(estilo)?.[1];
    expect(fondo && letra).toBeTruthy();
    expect(contraste(fondo!, letra!)).toBeGreaterThanOrEqual(4.5);
  });
});

import { describe, expect, it } from 'vitest';
// @ts-expect-error: guion de compilación en JavaScript, sin tipos.
import { lineasEnEspanol } from '../../scripts/espanolEnIngles.mjs';

/**
 * C-INGLES-NOMBRES-PROPIOS (9 dic 2026) — todos los países. Un nombre propio con artículos en
 * mayúscula («Las Mercedes (La Victoria)», zona de Maracay) no es español en una página en inglés;
 * antes dejaba la web sin compilar. Una frase en español de verdad sigue cayendo.
 */
describe('C-INGLES-NOMBRES-PROPIOS · el candado del inglés deja pasar los nombres propios', () => {
  it('una zona con artículos en mayúscula no cuenta como español', () => {
    expect(lineasEnEspanol('<li>Las Mercedes (La Victoria)</li>')).toEqual([]);
    expect(lineasEnEspanol('<td>Centro · from Las Mercedes (La Victoria)</td>')).toEqual([]);
    expect(lineasEnEspanol('<p>Rides in Los Teques and El Vigía</p>')).toEqual([]);
  });

  it('una frase en español de verdad sigue cayendo', () => {
    expect(lineasEnEspanol('<p>Pide la comida de tu restaurante favorito</p>')).toHaveLength(1);
    expect(lineasEnEspanol('<p>Recibe el pedido en la puerta</p>')).toHaveLength(1);
    expect(lineasEnEspanol('<p>Para pedir, toca con un dedo</p>')).toHaveLength(1);
  });
});

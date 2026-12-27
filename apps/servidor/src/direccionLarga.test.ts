import { describe, expect, it } from 'vitest';
import { textoParaBuscar } from './direccionLarga';

describe('C-DIRECCION-LARGA · qué se busca de una dirección larga', () => {
  it('una dirección con muchas referencias se busca por su calle y su ciudad', () => {
    // La que se midió en producción el 27 dic: con las referencias, cero sugerencias.
    expect(
      textoParaBuscar(
        'Avenida Bolívar, El Vigía, Mérida, frente a la plaza Bolívar, al lado de la farmacia, portón negro de dos hojas, casa de rejas blancas, tocar el timbre, Venezuela',
      ),
    ).toBe('Avenida Bolívar, El Vigía, Mérida');
  });

  it('las referencias que van antes de la ciudad se saltan, también en inglés', () => {
    expect(
      textoParaBuscar(
        '45175 Ten Mile Road, across from the big public library, next to the blue water tower, Novi, MI 48375, leave it with the front desk',
      ),
    ).toBe('45175 Ten Mile Road, Novi, MI 48375');
  });

  it('una dirección corta no se toca, aunque lleve referencias', () => {
    const corta = 'Calle 5, frente a la plaza, El Vigía';
    expect(textoParaBuscar(corta)).toBe(corta);
  });

  it('una calle que se llama parecido a una referencia se queda', () => {
    const larga = `Nearwood Drive 12, Novi, MI, ${'behind the school, '.repeat(6)}`;
    expect(larga.length).toBeGreaterThan(120);
    expect(textoParaBuscar(larga)).toBe('Nearwood Drive 12, Novi, MI');
  });

  it('un lugar que empieza la dirección se queda aunque suene a referencia', () => {
    const larga = `Casa de la Cultura, El Vigía, ${'casa de rejas blancas, '.repeat(6)}`;
    expect(textoParaBuscar(larga)).toBe('Casa de la Cultura, El Vigía');
  });

  it('sin comas, o con puras referencias, se busca el comienzo y nunca queda vacío', () => {
    expect(textoParaBuscar('Chacao '.repeat(30)).length).toBeLessThanOrEqual(120);
    expect(textoParaBuscar('frente a la plaza, '.repeat(10))).toMatch(/^frente a la plaza/);
  });
});

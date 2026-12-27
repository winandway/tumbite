import { describe, expect, it } from 'vitest';
import { conSusReferencias, textoParaBuscar } from './direccionLarga';

const REFERENCIAS =
  'frente a la plaza Bolívar, al lado de la farmacia, portón negro de dos hojas, casa de rejas blancas, tocar el timbre';

describe('C-DIRECCION-LARGA · qué se busca de una dirección larga', () => {
  it.each([
    // La que se midió en producción el 27 dic: con las referencias, cero sugerencias; sin ellas, una.
    ['Avenida Bolívar, El Vigía, Mérida', 'Venezuela'],
    ['Urbanización Los Samanes, Calle 4, Casa 12, Sector La Blanca, El Vigía', 'Mérida'],
    ['Carrera 7 # 12-30, Apto 501, Torre 2, Chicó', 'Bogotá'],
    // «Diagonal» es una calle en Colombia, y «Portón de…» puede ser un conjunto.
    ['Conjunto Los Pinos, Diagonal 45 # 16-20', 'Bogotá'],
    ['Torre 3, Portón de Baruta', 'Caracas'],
    // Lugares cuyo nombre lleva una de esas palabras (pedido de Gerencia, 27 dic).
    ['Calle 3, Plaza Bolívar', 'El Vigía'],
    ['Calle 8, Sector Frente Norte', 'Maracay'],
    ['Local 2, Frente Norte', 'Maracay'],
    ['Villa 9, Casa de Campo', 'La Romana'],
  ])('«%s … %s» queda entera, sin sus referencias', (comienzo, final) => {
    expect(textoParaBuscar(`${comienzo}, ${REFERENCIAS}, ${final}`)).toBe(`${comienzo}, ${final}`);
  });

  it('en inglés se quitan las referencias y quedan el estado y el código postal', () => {
    expect(
      textoParaBuscar(
        'Apt 4B, 45175 Ring Road, across from the big public library, next to the blue water tower, Novi, MI 48375, leave it with the front desk',
      ),
    ).toBe('Apt 4B, 45175 Ring Road, Novi, MI 48375');
    expect(
      textoParaBuscar(
        'Unit 4, Nearwood Drive, Ring Road, behind the elementary school, near the old fire station, ring the bell twice please, Novi, MI',
      ),
    ).toBe('Unit 4, Nearwood Drive, Ring Road, Novi, MI');
  });

  it('si aún no cabe, se quita del medio: quedan la calle y la ciudad', () => {
    const r = textoParaBuscar(
      `Calle 4, ${'Urbanización Los Samanes del Norte, '.repeat(5)}El Vigía, Mérida`,
    );
    expect(r.length).toBeLessThanOrEqual(120);
    expect(r).toMatch(/^Calle 4, /);
    expect(r).toMatch(/El Vigía, Mérida$/);
  });

  it('si la ciudad va antes del país, tampoco se pierde', () => {
    const calle = 'Avenida Intercomunal Don Pepe Rojas con calle Los Próceres';
    const r = textoParaBuscar(
      `${calle}, Urbanización Los Samanes del Norte, Conjunto Residencial, El Vigía, Mérida, Venezuela`,
    );
    expect(r).toBe(`${calle}, El Vigía, Mérida, Venezuela`);
  });

  it('las referencias vuelven a la dirección elegida, para el conductor', () => {
    expect(
      conSusReferencias(
        'Avenida Bolívar, El Vigía, Mérida, Venezuela',
        `Avenida Bolívar, El Vigía, ${REFERENCIAS}, Venezuela`,
      ),
    ).toBe(`Avenida Bolívar, El Vigía, Mérida, Venezuela, ${REFERENCIAS}`);
    expect(conSusReferencias('Chacao, Caracas', 'Chacao')).toBe('Chacao, Caracas');
    // Nunca pasa de lo que el servidor acepta, y ninguna referencia queda cortada.
    const r = conSusReferencias('Calle 5, El Vigía', `Calle 5, ${`${REFERENCIAS}, `.repeat(3)}`);
    expect(r.length).toBeLessThanOrEqual(200);
    expect(`${REFERENCIAS}, ${REFERENCIAS}`).toContain(r.split(', ').at(-1));
  });

  it('una dirección corta no se toca, aunque lleve referencias', () => {
    const corta = 'Calle 5, frente a la plaza, El Vigía';
    expect(textoParaBuscar(corta)).toBe(corta);
  });

  it('un lugar que empieza la dirección se queda aunque suene a referencia', () => {
    expect(textoParaBuscar(`Casa de la Cultura, El Vigía, ${REFERENCIAS}`)).toBe(
      'Casa de la Cultura, El Vigía',
    );
  });

  it('sin comas, o con puras referencias, se busca el comienzo y nunca queda vacío', () => {
    expect(textoParaBuscar('Chacao '.repeat(30)).length).toBeLessThanOrEqual(120);
    expect(textoParaBuscar('frente a la plaza, '.repeat(10))).toMatch(/^frente a la plaza/);
  });
});

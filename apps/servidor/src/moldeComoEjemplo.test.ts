import { describe, expect, it } from 'vitest';
import { cuerpoIa, formaDeEjemplo } from './verificacionIa';

/**
 * C-MOLDE-COMO-EJEMPLO (14 dic 2026, carta fácil) — todos los países. Desde el cambio de proveedor
 * (10 dic), los moldes escritos al estilo del proveedor anterior (`type: 'OBJECT'`, `'ARRAY'`…) se le
 * mandaban tal cual al modelo. Visto en local con una carta real: el modelo COPIA el molde y después
 * agrega los productos, la respuesta deja de ser JSON y la lectura sale vacía («No encontramos
 * productos»). Le pasaba a la foto de la carta, a la lista de precios de las tiendas y a la foto de un
 * producto. Ahora esos moldes viajan como un ejemplo simple de la respuesta.
 */
const MOLDE_VIEJO = {
  type: 'OBJECT',
  properties: {
    productos: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          nombre: { type: 'STRING' },
          precio: { type: 'NUMBER', nullable: true },
          disponible: { type: 'BOOLEAN' },
        },
        required: ['nombre'],
      },
    },
  },
  required: ['productos'],
};

describe('C-MOLDE-COMO-EJEMPLO: el modelo recibe un ejemplo, no un molde que copiar', () => {
  it('el molde del estilo anterior se vuelve un ejemplo de la respuesta', () => {
    expect(formaDeEjemplo(MOLDE_VIEJO)).toEqual({
      productos: [{ nombre: '', precio: null, disponible: false }],
    });
  });

  it('la consulta no lleva palabras de molde que el modelo pueda copiar', () => {
    const c = cuerpoIa({ sistema: 's', texto: 't', imagenes: [], json: MOLDE_VIEJO });
    const sistema = String(c.messages[0]?.content);
    expect(sistema).not.toContain('"OBJECT"');
    expect(sistema).not.toContain('"properties"');
    expect(sistema).toContain('{"productos":[{"nombre":"","precio":null,"disponible":false}]}');
  });

  it('los moldes de la verificación de conductores (estilo JSON Schema) quedan como estaban', () => {
    const esquema = { type: 'object', properties: { legible: { type: 'boolean' } } };
    expect(formaDeEjemplo(esquema)).toBe(esquema);
  });
});

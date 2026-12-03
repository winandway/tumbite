import { describe, expect, it } from 'vitest';
import { carritoAlCargar } from './carritoGuardado';

/**
 * C-TOQUE-ESTABLE (3 dic 2026, recogerCompleto en la nube; todos los países). La tienda se ve
 * mientras la sesión guardada se confirma. Si la persona agregaba un plato en ese instante, al
 * confirmarse la sesión el carrito se reemplazaba por el guardado (vacío): el plato desaparecía y
 * «Ver carrito» se borraba bajo el dedo. Lo agregado en ese momento es suyo y se queda.
 */
type L = { platoId: string; cantidad: number; clave?: string };
const vacio = { restauranteId: null as string | null, lineas: [] as L[] };
const conPizza: typeof vacio = { restauranteId: 'r1', lineas: [{ platoId: 'pizza', cantidad: 1 }] };

describe('carrito al leer el guardado de la cuenta', () => {
  it('lo agregado mientras se confirmaba la sesión se queda (no lo pisa el guardado vacío)', () => {
    expect(carritoAlCargar(undefined, conPizza, null, vacio)).toBe(conPizza);
  });

  it('lo agregado sin cuenta pasa a la cuenta al entrar', () => {
    expect(carritoAlCargar(null, conPizza, null, vacio)).toBe(conPizza);
  });

  it('sin nada agregado, queda el carrito guardado de la cuenta', () => {
    const guardado = { restauranteId: 'r9', lineas: [{ platoId: 'x', cantidad: 1 }] };
    expect(carritoAlCargar(undefined, vacio, guardado, vacio)).toBe(guardado);
  });

  it('al pasar de una cuenta a otra, el carrito de la otra no se cuela', () => {
    const guardado = { restauranteId: 'r9', lineas: [{ platoId: 'x', cantidad: 1 }] };
    expect(carritoAlCargar('tumbite.carrito.otra', conPizza, guardado, vacio)).toBe(guardado);
    expect(carritoAlCargar('tumbite.carrito.otra', conPizza, null, vacio)).toBe(vacio);
  });

  it('mismo restaurante: lo guardado y lo recién agregado se juntan, sin perder nada', () => {
    const guardado = {
      restauranteId: 'r1',
      lineas: [
        { platoId: 'pizza', cantidad: 2 },
        { platoId: 'soda', cantidad: 1 },
      ],
    };
    expect(carritoAlCargar(undefined, conPizza, guardado, vacio).lineas).toEqual([
      { platoId: 'pizza', cantidad: 3 },
      { platoId: 'soda', cantidad: 1 },
    ]);
  });

  it('otro restaurante: gana lo recién agregado (un carrito es de un solo restaurante)', () => {
    const guardado = { restauranteId: 'r9', lineas: [{ platoId: 'x', cantidad: 1 }] };
    expect(carritoAlCargar(undefined, conPizza, guardado, vacio)).toBe(conPizza);
  });
});

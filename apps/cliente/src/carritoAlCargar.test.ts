import { describe, expect, it } from 'vitest';
import { carritoAlCargar } from './carritoGuardado';

/**
 * C-TOQUE-ESTABLE (3 dic 2026, recogerCompleto en la nube; todos los países). La tienda se ve
 * mientras la sesión guardada se confirma. Si la persona agregaba un plato en ese instante, al
 * confirmarse la sesión el carrito se reemplazaba por el guardado (vacío): el plato desaparecía y
 * «Ver carrito» se borraba bajo el dedo. Lo agregado en ese momento es suyo y se queda.
 */
const vacio = { restauranteId: null as string | null, lineas: [] as { id: string }[] };
const conPizza = { restauranteId: 'r1', lineas: [{ id: 'pizza' }] };

describe('carrito al leer el guardado de la cuenta', () => {
  it('lo agregado mientras se confirmaba la sesión se queda (no lo pisa el guardado vacío)', () => {
    expect(carritoAlCargar(undefined, conPizza, null, vacio)).toBe(conPizza);
  });

  it('lo agregado sin cuenta pasa a la cuenta al entrar', () => {
    expect(carritoAlCargar(null, conPizza, null, vacio)).toBe(conPizza);
  });

  it('sin nada agregado, queda el carrito guardado de la cuenta', () => {
    const guardado = { restauranteId: 'r9', lineas: [{ id: 'x' }] };
    expect(carritoAlCargar(undefined, vacio, guardado, vacio)).toBe(guardado);
  });

  it('al pasar de una cuenta a otra, el carrito de la otra no se cuela', () => {
    const guardado = { restauranteId: 'r9', lineas: [{ id: 'x' }] };
    expect(carritoAlCargar('tumbite.carrito.otra', conPizza, guardado, vacio)).toBe(guardado);
    expect(carritoAlCargar('tumbite.carrito.otra', conPizza, null, vacio)).toBe(vacio);
  });
});

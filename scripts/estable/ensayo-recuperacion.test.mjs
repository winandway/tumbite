import { describe, expect, it } from 'vitest';
import { diferencias } from './ensayo-recuperacion.mjs';

// C-ENSAYO-RECUPERACION: la conciliación del ensayo ve cualquier número que no volvió igual.
describe('C-ENSAYO-RECUPERACION · conciliación antes y después', () => {
  const antes = {
    filas: { libro: 4, viajes: 2 },
    dinero: { 'c1|prepago|USD': [1500, 2] },
    viajes: { completado: 2 },
    pedidos: {},
  };

  it('todo igual: sin diferencias', () => {
    expect(diferencias(antes, structuredClone(antes))).toEqual([]);
  });

  it('ve el dinero que no volvió, la tabla con menos filas y el viaje perdido', () => {
    const despues = structuredClone(antes);
    despues.dinero['c1|prepago|USD'] = [1000, 1];
    despues.filas.viajes = 1;
    delete despues.viajes.completado;
    const d = diferencias(antes, despues);
    expect(d).toHaveLength(3);
    expect(d.join('\n')).toContain('c1|prepago|USD');
  });

  it('ve también lo que aparece de más después de restaurar', () => {
    const despues = structuredClone(antes);
    despues.pedidos.entregado = 1;
    expect(diferencias(antes, despues)).toHaveLength(1);
  });
});

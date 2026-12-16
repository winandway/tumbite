import { describe, expect, it } from 'vitest';
import { TABLAS_RELLENO, diferencias, sqlRelleno } from './ensayo-recuperacion.mjs';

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

// C-COPIA-A-SU-HORA: el relleno para medir con volumen es siempre inventado y solo en sus tablas.
describe('C-COPIA-A-SU-HORA · relleno inventado del ensayo', () => {
  it('las tablas de relleno suman el total y llevan nombres sin dígitos', () => {
    expect(TABLAS_RELLENO.reduce((s, [, p]) => s + p, 0)).toBeCloseTo(1);
    for (const [t] of TABLAS_RELLENO) expect(t).toMatch(/^zz_relleno_[a-z]+$/);
  });

  it('el SQL crea, vacía y llena solo su tabla, con texto al azar', () => {
    const q = sqlRelleno('zz_relleno_uno', 1234.7);
    expect(q).toContain('CREATE TABLE IF NOT EXISTS "zz_relleno_uno"');
    expect(q).toContain('WHERE i < 1234)');
    expect(q).toContain('randomblob');
    expect(() => sqlRelleno('usuarios', 10)).toThrow();
  });
});

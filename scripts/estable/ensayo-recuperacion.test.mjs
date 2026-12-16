import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import {
  TABLAS_EN_VIVO,
  TABLAS_RELLENO,
  contarFilas,
  diferencias,
  sqlRelleno,
} from './ensayo-recuperacion.mjs';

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

// C-VUELTA-POR-PARTES: los avisos de Stripe que llegan en vivo durante el ensayo no son un fallo de la
// vuelta; que falten filas, sí.
describe('C-VUELTA-POR-PARTES · tráfico en vivo durante el ensayo', () => {
  const antes = { filas: { avisos_stripe: 54, libro: 4 }, dinero: {}, viajes: {}, pedidos: {} };

  it('más avisos de Stripe después no cuentan como diferencia', () => {
    const despues = structuredClone(antes);
    despues.filas.avisos_stripe = 62;
    expect(diferencias(antes, despues, { enVivo: TABLAS_EN_VIVO })).toEqual([]);
  });

  it('menos avisos de Stripe después sí es una diferencia, y otras tablas no tienen excepción', () => {
    const despues = structuredClone(antes);
    despues.filas.avisos_stripe = 50;
    despues.filas.libro = 5;
    expect(diferencias(antes, despues, { enVivo: TABLAS_EN_VIVO })).toHaveLength(2);
  });
});

// C-COPIA-A-SU-HORA (16 dic 2026): la copia escribe en `config` su propio turno y su avance
// (`respaldo_copia`), y la vuelta su marca (`respaldo_vuelta`). Nacen o cambian DURANTE el ensayo:
// en una base nueva, «antes» no los tiene y «después» sí. No son datos que la vuelta deba devolver.
describe('C-COPIA-A-SU-HORA · la huella no cuenta las filas que la copia escribe de sí misma', () => {
  const base = () => {
    const db = new DatabaseSync(':memory:');
    db.exec('CREATE TABLE config (clave TEXT PRIMARY KEY, valor TEXT)');
    db.exec('CREATE TABLE usuarios (id INTEGER PRIMARY KEY)');
    db.exec("INSERT INTO config VALUES ('tasa', '1'), ('comision', '15')");
    db.exec('INSERT INTO usuarios VALUES (1), (2), (3)');
    return db;
  };
  const contar = (db, tabla) => db.prepare(contarFilas(tabla)).get();

  it('el turno de la copia y la marca de la vuelta no cambian la cuenta de config', () => {
    const db = base();
    expect(contar(db, 'config')).toEqual({ t: 'config', n: 2 });
    db.exec(`INSERT INTO config VALUES ('respaldo_copia', '{}'), ('respaldo_vuelta', '{}')`);
    expect(contar(db, 'config')).toEqual({ t: 'config', n: 2 });
    // Cualquier otra fila de config sí cuenta: una perdida o una de más es una diferencia.
    db.exec("INSERT INTO config VALUES ('otra', 'x')");
    expect(contar(db, 'config').n).toBe(3);
  });

  it('las demás tablas se cuentan enteras', () => {
    expect(contar(base(), 'usuarios')).toEqual({ t: 'usuarios', n: 3 });
  });
});

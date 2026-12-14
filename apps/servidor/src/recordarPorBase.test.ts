import { describe, expect, it } from 'vitest';
import { RECORDAR_MS, olvidarPorBase, recordarPorBase } from './recordarPorBase';

/**
 * C-RECORDAR-POR-BASE (14 dic 2026, orden de Gerencia): lo que se leía en cada carga de pantalla y es
 * igual para todos un rato se recuerda como mucho 60 s por base; un error no se recuerda.
 */
const base = () => ({}) as unknown as D1Database;

describe('C-RECORDAR-POR-BASE', () => {
  it('lee una vez por minuto y por clave; pasado el minuto vuelve a leer', async () => {
    const db = base();
    let lecturas = 0;
    const leer = async () => ++lecturas;
    const t0 = 1_000_000;
    for (let i = 0; i < 4; i++)
      expect(await recordarPorBase(db, 'a', leer, t0 + i * 10_000)).toBe(1);
    expect(await recordarPorBase(db, 'b', leer, t0)).toBe(2);
    expect(await recordarPorBase(db, 'a', leer, t0 + RECORDAR_MS + 1)).toBe(3);
    // Nunca más de un minuto, aunque se pida más.
    expect(await recordarPorBase(db, 'c', leer, t0, 10 * RECORDAR_MS)).toBe(4);
    expect(await recordarPorBase(db, 'c', leer, t0 + RECORDAR_MS + 1)).toBe(5);
    // Otra base no comparte lo recordado; olvidar lo borra.
    expect(await recordarPorBase(base(), 'a', leer, t0)).toBe(6);
    olvidarPorBase(db);
    expect(await recordarPorBase(db, 'a', leer, t0)).toBe(7);
  });

  it('un error no se recuerda', async () => {
    const db = base();
    let vez = 0;
    const leer = async () => {
      vez++;
      if (vez === 1) throw new Error('base caída');
      return 'ok';
    };
    await expect(recordarPorBase(db, 'x', leer, 0)).rejects.toThrow('base caída');
    expect(await recordarPorBase(db, 'x', leer, 1)).toBe('ok');
    expect(vez).toBe(2);
  });
});

import { expect, it } from 'vitest';
import type { Env } from './env';
import { cuentasMedidor, vueltaMedidor } from './medidorBases';
import { mundo } from './pruebas/ayuda';

/**
 * C-MEDIDOR-SOLO-EN-LA-CENTRAL (25 dic 2026) — Venezuela. El reloj corre en cada base. El medidor mide
 * TODAS las bases en cada vuelta: desde un estado habría vuelto a medir las veintiséis y a guardar su
 * propia historia, veintiséis veces el trabajo y veintiséis avisos. Mide solo la vuelta de la central.
 */
it('la vuelta del reloj de un estado no mide ni escribe nada', async () => {
  const central = mundo().DB;
  const estado = mundo().DB;
  const env = { DB: estado, DB_CENTRAL: central } as unknown as Env;
  expect(await vueltaMedidor(env, estado)).toEqual({ bases: 0, escrituras: 0, estado: 'igual' });
  expect(await cuentasMedidor(env, estado)).toEqual({ bases: 0, contadas: 0, escrituras: 0 });
  for (const db of [central, estado])
    expect(await db.prepare('SELECT count(*) AS n FROM medidor_bases').first<number>('n')).toBe(0);
  // Desde la central sigue midiendo.
  const enCentral = { DB: central, DB_CENTRAL: central } as unknown as Env;
  expect((await vueltaMedidor(enCentral, central)).bases).toBeGreaterThan(0);
});

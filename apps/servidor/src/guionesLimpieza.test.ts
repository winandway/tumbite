import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

/**
 * C-GUIONES-LIMPIEZA-DICE (26 dic 2026) — todos los países. Una limpieza final fallida quedaba como un
 * texto más dentro de un resultado con «ok: true» y el paso salía en verde: el guion del regalo la
 * tenía rota en cada corrida (quería borrar el libro, que es inmutable) y nadie lo vio.
 */
const carpeta = fileURLToPath(new URL('../../../scripts/staging', import.meta.url).href);
const guiones = readdirSync(carpeta)
  .filter((f) => f.startsWith('probar-') && f.endsWith('.mjs'))
  .map((f) => ({ f, t: readFileSync(`${carpeta}/${f}`, 'utf8') }));

const { cerrarAlFinal } = (await import(`${carpeta}/cerrarColgados.mjs`)) as {
  cerrarAlFinal: (cerrar: () => Promise<void>, avisar?: (t: string) => void) => Promise<void>;
};

describe('C-GUIONES-LIMPIEZA-DICE', () => {
  const salidaAntes = process.exitCode;
  afterEach(() => {
    process.exitCode = salidaAntes;
  });

  it('un viaje que no se pudo cerrar al final pone el guion en rojo y dice por qué', async () => {
    const avisos: string[] = [];
    process.exitCode = undefined;
    await cerrarAlFinal(
      () => Promise.reject(new Error('viaje v1 en «en_curso»: /terminar → 409')),
      (t) => avisos.push(t),
    );
    const salida = process.exitCode;
    process.exitCode = salidaAntes;
    expect(avisos).toEqual([
      'LA LIMPIEZA DE VIAJES FALLÓ: viaje v1 en «en_curso»: /terminar → 409',
    ]);
    expect(salida).toBe(1);
  });

  it('si cierra bien, no cambia la salida del guion', async () => {
    process.exitCode = undefined;
    await cerrarAlFinal(() => Promise.resolve());
    const salida = process.exitCode;
    process.exitCode = salidaAntes;
    expect(salida).toBeUndefined();
  });

  it('la limpieza fallida nunca se anota entre los casos buenos', () => {
    expect(guiones.length).toBeGreaterThanOrEqual(12);
    for (const { f, t } of guiones) expect(t, f).not.toMatch(/: '(LA LIMPIEZA FALLÓ|NO SE PU)/);
  });

  it('quien avisa de una limpieza fallida sale en rojo y no dice «ok: true»', () => {
    const avisan = guiones.filter(({ t }) => t.includes('LA LIMPIEZA FALLÓ'));
    expect(avisan.length).toBeGreaterThanOrEqual(9);
    for (const { f, t } of avisan) {
      expect(t, f).toContain('process.exitCode = 1');
      expect(t, f).not.toMatch(/\{ ok: true,/);
    }
  });

  it('ningún guion intenta borrar el libro: es inmutable', () => {
    for (const { f, t } of guiones) expect(t, f).not.toMatch(/DELETE FROM libro\b/);
  });
});

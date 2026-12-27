import { fileURLToPath } from 'node:url';
import { afterEach, expect, it, vi } from 'vitest';
import { mundo } from './pruebas/ayuda';

/**
 * C-GUIONES-LIMPIEZA-DICE (27 dic 2026) — todos los países. Corre el guion del regalo de verdad contra
 * el servidor de las pruebas. Su limpieza fallaba siempre y salía en verde: la vista previa 52032135068
 * la enseñó en rojo apenas el guion dejó de callarla.
 */
const salidaAntes = process.exitCode;
afterEach(() => {
  process.exitCode = salidaAntes;
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it('el guion del regalo termina y limpia todo lo suyo', async () => {
  const SEC = `reloj-${crypto.randomUUID()}`;
  const SITIO = 'https://staging.tumbite.com';
  const m = mundo({ RELOJ_SECRETO: SEC }, { host: 'staging.tumbite.com' });
  await m.llamar('GET', '/datos/salud');
  const afuera = globalThis.fetch;
  vi.stubGlobal('fetch', (url: string | URL | Request, init?: RequestInit) =>
    String(url).startsWith(SITIO)
      ? Promise.resolve(m.crudo(String(url).slice(SITIO.length), init ?? {}))
      : afuera(url, init),
  );
  vi.stubEnv('URL_PRUEBAS', SITIO);
  vi.stubEnv('RELOJ_SECRETO', SEC);
  const errores: string[] = [];
  const dicho: string[] = [];
  vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => {
    errores.push(a.map(String).join(' '));
  });
  vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => {
    dicho.push(a.map(String).join(' '));
  });
  process.exitCode = undefined;
  await import(
    fileURLToPath(
      new URL('../../../scripts/staging/probar-regalo-viaje-real.mjs', import.meta.url).href,
    )
  );
  const salida = process.exitCode;
  process.exitCode = salidaAntes;
  expect(errores.filter((e) => /limpi/i.test(e))).toEqual([]);
  expect(salida).toBeUndefined();
  expect(dicho.join('\n')).toContain('la limpieza no dejó nada temporal');
}, 90_000);

import { afterEach, expect, it, vi } from 'vitest';
import { CODIGO_BASE_OCUPADA, crearApi } from './api';

/**
 * C-EMERGENCIA-LLAMA-PRIMERO (27 dic 2026) — todos los países. Con la base ocupada el teléfono hace una
 * pausa antes de volver a LEER (C-ESCUDO-BASE). El aviso de una emergencia nunca espera esa pausa: sale en
 * el mismo instante.
 */
afterEach(() => vi.useRealTimers());

it('con la base ocupada, el aviso de emergencia sale en el mismo instante', async () => {
  vi.useFakeTimers();
  const rutas: string[] = [];
  const api = crearApi({
    base: 'https://prueba.invalid',
    token: () => 'llave',
    fetch: ((url: string) => {
      rutas.push(new URL(url).pathname);
      return Promise.resolve(
        new Response(JSON.stringify({ codigo: CODIGO_BASE_OCUPADA, error: 'ocupada' }), {
          status: 503,
          headers: { 'retry-after': '8' },
        }),
      );
    }) as unknown as typeof fetch,
  });
  // La lectura choca con la base ocupada: desde aquí el teléfono está en pausa.
  const lectura = api.pedir('GET', '/datos/algo').catch(() => undefined);
  await vi.advanceTimersByTimeAsync(100);
  expect(rutas).toEqual(['/datos/algo']);

  void api.pedir('POST', '/datos/repartidor/emergencia', {}).catch(() => undefined);
  // Sin avanzar el reloj: ya salió.
  expect(rutas).toEqual(['/datos/algo', '/datos/repartidor/emergencia']);
  // Y una lectura sí espera: la pausa seguía puesta.
  const otra = api.pedir('GET', '/datos/otra').catch(() => undefined);
  await vi.advanceTimersByTimeAsync(0);
  expect(rutas).not.toContain('/datos/otra');
  await vi.advanceTimersByTimeAsync(120_000);
  await Promise.all([lectura, otra]);
});

import { afterEach, describe, expect, it, vi } from 'vitest';
// El servidor entero primero: sus rutas se importan entre sí.
import '../../pruebas/ayuda';
import type { Env } from '../../env';
import { MOTORES_ESCUCHA, transcribir } from './transcriptor';

/**
 * C-CAMILA-ESCUCHA (27 dic 2026) — todos los países. La llamada de verdad al motor de escucha, sin motor de
 * mentira: solo se simula la red, con la regla de Cloudflare, que en `redirect` acepta `follow` y `manual` y
 * con `error` lanza antes de salir. Node acepta los tres, y por eso las demás pruebas no lo veían.
 */
const MOTOR = MOTORES_ESCUCHA['voz-del-texto'];
const env = { DEEPSEEK_API_KEY: 'llave-de-ejemplo' } as unknown as Env;
const PEDIDO = {
  bytes: new Uint8Array([79, 103, 103, 83]),
  formato: 'ogg-opus',
  idioma: 'es',
} as const;

function redDeCloudflare(respuesta: () => Response) {
  const pedidos: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal('fetch', async (a: string | URL, init: RequestInit = {}) => {
    if (init.redirect && init.redirect !== 'follow' && init.redirect !== 'manual')
      throw new TypeError('Invalid redirect value, must be one of "follow" or "manual"');
    pedidos.push({ url: String(a), init });
    return respuesta();
  });
  return pedidos;
}
afterEach(() => vi.unstubAllGlobals());

describe('C-CAMILA-ESCUCHA: la llamada al motor sale en Cloudflare', () => {
  it('el audio sale con su llave y vuelve el texto', async () => {
    const pedidos = redDeCloudflare(() => Response.json({ text: 'Hola Camila.' }));
    expect(await transcribir(env, MOTOR, PEDIDO)).toMatchObject({ texto: 'Hola Camila.' });
    expect(pedidos.map((p) => p.url)).toEqual([MOTOR.url]);
    expect((pedidos[0]!.init.body as FormData).get('file')).toBeInstanceOf(Blob);
  });

  it('un salto a otro sitio no se sigue y cuenta como fallo: la llave no sale del proveedor', async () => {
    const pedidos = redDeCloudflare(
      () => new Response(null, { status: 302, headers: { location: 'https://otro.example/' } }),
    );
    await expect(transcribir(env, MOTOR, PEDIDO)).rejects.toThrow('respondió 302');
    expect(pedidos).toHaveLength(1);
    // `follow` lo seguiría la red por dentro, sin que esta prueba lo viera: se exige `manual`.
    expect(pedidos[0]!.init.redirect).toBe('manual');
  });
});

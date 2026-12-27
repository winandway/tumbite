import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
// El servidor entero primero: whatsappFalta y sus rutas se importan entre sí.
import './pruebas/ayuda';
import type { Env } from './env';
import { bajarMediaConMotivo, bajarMediaWhatsapp } from './whatsappMedia';

/**
 * C-DESCARGA-SIN-REDIRECCION (27 dic 2026) — todos los países. El motor de Cloudflare solo acepta `follow` y
 * `manual` en `redirect`; con `error` lanza antes de salir a la red. Node lo acepta, así que las pruebas
 * pasaban y en producción no abría ninguna foto. Aquí la red se comporta como allá.
 */
const env = { META_WHATSAPP_TOKEN: 'token-de-ejemplo' } as unknown as Env;
const FOTO = new Uint8Array([255, 216, 255, 1]);

function redDeCloudflare(archivo: () => Response) {
  const pedidos: string[] = [];
  vi.stubGlobal('fetch', async (a: string | URL, o: RequestInit = {}) => {
    if (o.redirect && o.redirect !== 'follow' && o.redirect !== 'manual')
      throw new TypeError('Invalid redirect value, must be one of "follow" or "manual"');
    const u = String(a);
    pedidos.push(u);
    return u.includes('lookaside')
      ? archivo()
      : Response.json({ url: 'https://lookaside.fbsbx.com/foto', mime_type: 'image/jpeg' });
  });
  return pedidos;
}
afterEach(() => vi.unstubAllGlobals());

describe('C-DESCARGA-SIN-REDIRECCION', () => {
  it('la foto se baja en el motor de Cloudflare, por los dos caminos', async () => {
    redDeCloudflare(() => new Response(FOTO));
    for (const uso of ['soporte', 'verificacion'] as const)
      expect(await bajarMediaWhatsapp(env, '1234567890123456', uso)).toEqual({
        bytes: FOTO,
        mime: 'image/jpeg',
      });
    expect(await bajarMediaConMotivo(env, '1234567890123456')).toEqual({
      ok: true,
      bytes: FOTO,
      mime: 'image/jpeg',
    });
  });

  it('un salto a otro sitio no se sigue: el token no sale de Meta', async () => {
    const pedidos = redDeCloudflare(
      () => new Response(null, { status: 302, headers: { location: 'https://otro.example/' } }),
    );
    expect(await bajarMediaWhatsapp(env, '1234567890123456', 'soporte')).toBeNull();
    expect(await bajarMediaConMotivo(env, '1234567890123456')).toEqual({
      ok: false,
      motivo: 'no_disponible',
    });
    expect(pedidos.some((u) => u.includes('otro.example'))).toBe(false);
  });

  it('nadie en el servidor pide `redirect: error`', () => {
    // Módulo congelado: lo cambia la sesión que lleva las notas de voz.
    const EXENTOS = ['camila/percepcion/transcriptor.ts'];
    const raiz = join(process.cwd(), 'apps/servidor/src');
    const malos = (readdirSync(raiz, { recursive: true }) as string[]).filter(
      (f) =>
        f.endsWith('.ts') &&
        !f.endsWith('.test.ts') &&
        !EXENTOS.includes(f) &&
        /redirect:\s*['"]error['"]/.test(readFileSync(join(raiz, f), 'utf8')),
    );
    expect(malos).toEqual([]);
  });
});

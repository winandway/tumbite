import { describe, expect, it } from 'vitest';
import { origenDeDivision } from '@tumbite/compartido';
import { mundo } from '../pruebas/ayuda';

/**
 * C-DOMINIO-DIVISIONES (22 dic 2026, Richard por Gerencia): el panel de empresas es software aparte
 * en flex.divoox.com y habla con la API de divoox.com. El servidor abre su API con la sesión SOLO a ese
 * origen, y solo cuando su variable FLEX_SITIO_URL está puesta. Nunca a un sitio ajeno.
 */
const FLEX = 'https://flex.divoox.com';

async function previa(m: ReturnType<typeof mundo>, origen: string) {
  return m.llamar('OPTIONS', '/datos/v1/flex/sitio', undefined, undefined, {
    origin: origen,
    'access-control-request-method': 'POST',
    'access-control-request-headers': 'content-type,idempotency-key,x-idioma',
  });
}

describe('C-DOMINIO-DIVISIONES: la API se abre solo al sitio aparte del panel de empresas', () => {
  it('el origen sale solo de un subdominio conocido, con https', () => {
    expect(origenDeDivision('https://flex.divoox.com')).toBe(FLEX);
    expect(origenDeDivision('https://flex.divoox.com/panel/business')).toBe(FLEX);
    expect(origenDeDivision('http://flex.divoox.com')).toBeNull();
    expect(origenDeDivision('https://flex.divoox.com.ajeno.com')).toBeNull();
    expect(origenDeDivision('https://ajeno.com')).toBeNull();
    expect(origenDeDivision('')).toBeNull();
    expect(origenDeDivision(undefined)).toBeNull();
  });

  it('con la variable puesta, flex.divoox.com entra con su sesión y sus cabeceras', async () => {
    const m = mundo({ FLEX_SITIO_URL: FLEX });
    const r = await previa(m, FLEX);
    expect(r.res.headers.get('access-control-allow-origin')).toBe(FLEX);
    expect(r.res.headers.get('access-control-allow-credentials')).toBe('true');
    const permitidas = (r.res.headers.get('access-control-allow-headers') ?? '').toLowerCase();
    for (const c of ['content-type', 'idempotency-key', 'x-idioma', 'cf-turnstile-response'])
      expect(permitidas).toContain(c);
  });

  it('sin la variable, o desde otro sitio, la puerta sigue cerrada', async () => {
    const sin = await previa(mundo(), FLEX);
    expect(sin.res.headers.get('access-control-allow-origin')).toBeNull();
    const ajeno = await previa(mundo({ FLEX_SITIO_URL: FLEX }), 'https://ajeno.com');
    expect(ajeno.res.headers.get('access-control-allow-origin')).toBeNull();
    // Una variable mal puesta (otro dominio) nunca abre la puerta a ese dominio.
    const mal = await previa(mundo({ FLEX_SITIO_URL: 'https://ajeno.com' }), 'https://ajeno.com');
    expect(mal.res.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('el panel de divoox.com sabe adónde mudarse cuando el sitio aparte está encendido', async () => {
    const encendido = await mundo({ FLEX_SITIO_URL: FLEX }).llamar('GET', '/datos/v1/flex/sitio');
    expect(encendido.estado).toBe(200);
    expect(encendido.datos).toEqual({ sitio: FLEX });
    const apagado = await mundo().llamar('GET', '/datos/v1/flex/sitio');
    expect(apagado.datos).toEqual({ sitio: null });
  });
});

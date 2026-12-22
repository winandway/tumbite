import { describe, expect, it } from 'vitest';
// @ts-expect-error: pieza en JavaScript del sitio aparte (sin tipos)
import sitio, { esPagina } from './_worker.js';

/** C-DOMINIO-DIVISIONES: el sitio aparte del panel de empresas devuelve su página y se protege. */
const ASSETS = {
  fetch: async (r: Request) =>
    new URL(r.url).pathname === '/'
      ? new Response('<html>panel</html>', { headers: { 'content-type': 'text/html' } })
      : new Response('no', { status: 404 }),
};
const pedir = (ruta: string, metodo = 'GET') =>
  sitio.fetch(new Request(`https://flex.divoox.com${ruta}`, { method: metodo }), { ASSETS });

describe('C-DOMINIO-DIVISIONES: el sitio aparte del panel de empresas', () => {
  it('una dirección del panel recibe la página, con sus cabeceras de seguridad', async () => {
    const r = await pedir('/panel/business/owner/abc123');
    expect(r.status).toBe(200);
    expect(await r.text()).toContain('panel');
    expect(r.headers.get('x-frame-options')).toBe('DENY');
    expect(r.headers.get('x-robots-tag')).toContain('noindex');
  });

  it('un archivo que no existe, la API o un envío no reciben la página', async () => {
    expect((await pedir('/assets/no-existe.js')).status).toBe(404);
    expect((await pedir('/marca/x.svg')).status).toBe(404);
    expect((await pedir('/datos/v1/flex/sitio')).status).toBe(404);
    expect((await pedir('/panel/business', 'POST')).status).toBe(404);
    expect(esPagina(new URL('https://flex.divoox.com/panel/business'), 'HEAD')).toBe(true);
  });
});

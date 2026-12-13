import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { app } from './app';

// C-ENLACES-ABREN-APP: iPhone y Android leen estos dos archivos para abrir la app con los enlaces.
describe('archivos de asociación de las apps', () => {
  it('apple-app-site-association: JSON sin redirección, con las tres apps', async () => {
    for (const ruta of ['/.well-known/apple-app-site-association', '/apple-app-site-association']) {
      const res = await app.request(ruta, {}, {});
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('application/json');
      const d = (await res.json()) as {
        applinks: { details: { appIDs: string[]; components: { '/': string }[] }[] };
      };
      expect(d.applinks.details.map((x) => x.appIDs[0])).toEqual([
        '7KM9P6R682.com.windoce.tumbite',
        '7KM9P6R682.com.windoce.tumbite.driver',
        '7KM9P6R682.com.windoce.tumbite.restaurants',
      ]);
      // C-IPHONE-SOLO-VIAJES: el cliente de iPhone lleva solo viajes; lo demás lo abre la web.
      expect(d.applinks.details[0]!.components).toContainEqual({ '/': '/app/ride' });
      expect(d.applinks.details[0]!.components).toContainEqual({ '/': '/ride/*' });
      expect(d.applinks.details[0]!.components).not.toContainEqual({ '/': '/app/*' });
      expect(d.applinks.details[0]!.components).not.toContainEqual({ '/': '/order-status/*' });
      expect(d.applinks.details[1]!.components).toContainEqual({ '/': '/join/*' });
    }
  });

  it('assetlinks.json: las tres apps con sus huellas', async () => {
    const res = await app.request('/.well-known/assetlinks.json', {}, {});
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/json');
    const d = (await res.json()) as {
      target: { package_name: string; sha256_cert_fingerprints: string[] };
    }[];
    expect(d.map((x) => x.target.package_name)).toEqual([
      'com.windoce.tumbite',
      'com.windoce.tumbite.driver',
      'com.windoce.tumbite.restaurants',
    ]);
    for (const x of d) expect(x.target.sha256_cert_fingerprints.length).toBeGreaterThan(0);
  });

  it('el aviso de Safari solo se pone donde la app de iPhone abre la ruta (C-IPHONE-SOLO-VIAJES)', () => {
    const codigo = readFileSync(join(__dirname, 'abrirEnApp.ts'), 'utf8').replace(/\s+/g, ' ');
    expect(codigo).toContain('(datos.enIphone ? `<meta name="apple-itunes-app"');
  });
});

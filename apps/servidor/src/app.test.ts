import { describe, expect, it } from 'vitest';
import { app, raizDeApp } from './app';

describe('servidor', () => {
  it('la salud responde 200 y marca como pendiente lo que aún no está conectado', async () => {
    const res = await app.request('/datos/salud', {}, {});
    expect(res.status).toBe(200);
    const cuerpo = (await res.json()) as { ok: boolean; piezas: Record<string, string> };
    expect(cuerpo.ok).toBe(true);
    expect(cuerpo.piezas.base).toBe('pendiente');
    expect(cuerpo.piezas.stripe).toBe('pendiente');
  });

  it('la salud se pone en rojo si la base falla', async () => {
    const DB = {
      prepare: () => ({
        first: () => Promise.reject(new Error('caída')),
      }),
    };
    const res = await app.request('/datos/salud', {}, { DB });
    expect(res.status).toBe(503);
    const cuerpo = (await res.json()) as { piezas: Record<string, string> };
    expect(cuerpo.piezas.base).toBe('error');
    expect(cuerpo.piezas.tarifasEspeciales).toBe('error');
  });

  it('la salud se pone en rojo si una variable está mal puesta', async () => {
    const res = await app.request('/datos/salud', {}, { STRIPE_SECRET_KEY: 'mal' });
    expect(res.status).toBe(503);
  });

  // C-DRIVER-POCOS-MEGAS: una página de verdad (los datos llevan una política corta).
  const PAGINA = {
    fetch: async () =>
      new Response('<html>tumbite</html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      }),
  };

  it('pone las cabeceras de seguridad', async () => {
    const res = await app.request('/datos/salud', {}, {});
    expect(res.headers.get('X-Frame-Options')).toBe('DENY');
    expect(res.headers.get('Strict-Transport-Security')).toContain('max-age');
    expect(res.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'none'");
  });

  // C-CSP-ESTADISTICAS (30 oct 2026, hallado con REA): el borde inyecta el script de estadísticas de
  // Cloudflare y la política lo bloqueaba (error en consola en /restaurants y /business).
  it('la política deja cargar las estadísticas de Cloudflare y nada más de afuera en scripts', async () => {
    const csp =
      (await app.request('/terms', {}, { ASSETS: PAGINA })).headers.get(
        'Content-Security-Policy',
      ) ?? '';
    const scripts = /script-src ([^;]+)/.exec(csp)?.[1]?.split(' ') ?? [];
    expect(scripts).toEqual([
      "'self'",
      'https://js.stripe.com',
      'https://connect-js.stripe.com',
      'https://challenges.cloudflare.com',
      'https://static.cloudflareinsights.com',
      // C-CSP-VISTA-PREVIA: el mapa web de Google (C-MAPA-GOOGLE-WEB), y nada más.
      'https://maps.googleapis.com',
      'https://maps.gstatic.com',
      // C-META-MEDICION (30 nov 2026): el píxel de Meta.
      'https://connect.facebook.net',
      // C-MAPA-GOOGLE-WEB (14 nov 2026): el mapa vectorial compila WebAssembly. Solo eso: `eval` no.
      "'wasm-unsafe-eval'",
    ]);
  });

  it('las páginas de la app web caen en index.html y las públicas llevan caché de borde', async () => {
    const ASSETS = {
      fetch: async (req: Request) => {
        const ruta = new URL(req.url).pathname;
        return ruta === '/'
          ? new Response('<html>tumbite</html>', { status: 200 })
          : new Response('no', { status: 404 });
      },
    };
    const terminos = await app.request('/terms', {}, { ASSETS });
    expect(terminos.status).toBe(200);
    expect(await terminos.text()).toContain('tumbite');
    expect(terminos.headers.get('Cache-Control')).toContain('s-maxage');
    const panel = await app.request('/panel/orders', {}, { ASSETS });
    expect(panel.status).toBe(200);
    expect(panel.headers.get('Cache-Control')).toBeNull();
    const cabeza = await app.request('/privacy', { method: 'HEAD' }, { ASSETS });
    expect(cabeza.status).toBe(200);
    const archivo = await app.request('/no-existe.png', {}, { ASSETS });
    expect(archivo.status).toBe(404);
  });

  // C-ESTADO-HTML-FRESCO: tampoco se conserva una plantilla sin medición.
  it.each(['/status', '/es/status'])(
    '%s no revalida el archivo estático ni permite guardarlo',
    async (ruta) => {
      const ASSETS = {
        fetch: async (req: Request) => {
          if (req.headers.has('if-none-match') || req.headers.has('if-modified-since'))
            return new Response(null, { status: 304 });
          return new Response('<html><body>Estado</body></html>', {
            headers: {
              'content-type': 'text/html',
              etag: '"plantilla"',
              'last-modified': 'Thu, 24 Dec 2026 12:00:00 GMT',
              'cache-control': 'public, max-age=14400',
            },
          });
        },
      };
      const headers = {
        'if-none-match': '"plantilla"',
        'if-modified-since': 'Thu, 24 Dec 2026 12:00:00 GMT',
      };
      for (const method of ['GET', 'HEAD']) {
        const r = await app.request(ruta, { headers, method }, { ASSETS });
        expect(r.status).toBe(200);
        expect(r.headers.get('cache-control')).toBe('no-store');
        expect(r.headers.has('etag')).toBe(false);
        expect(r.headers.has('last-modified')).toBe(false);
      }
      expect((await app.request('/terms', { headers }, { ASSETS })).status).toBe(304);
    },
  );

  // C-DOCS-404 (12 dic 2026): /es/docs/zzzz-no-existe respondía 200 con la portada genérica.
  it('una dirección de Docs que no existe responde 404 con la página amable, sin indexar', async () => {
    const paginas: Record<string, string> = {
      '/': '<html>portada</html>',
      '/_paginas/docs/ordering/ride-moto': '<html>guia moto</html>',
      // El paquete real trae la portada del sitio: la dirección de Docs que no existe no cae en ella.
      '/_paginas/': '<html>portada del sitio</html>',
      '/_paginas/docs': '<html>docs en ingles</html>',
      '/_paginas/es/docs': '<html>docs en espanol</html>',
    };
    const ASSETS = {
      fetch: async (req: Request) => {
        const cuerpo = paginas[new URL(req.url).pathname];
        return cuerpo ? new Response(cuerpo, { status: 200 }) : new Response('no', { status: 404 });
      },
    };
    const es = await app.request('/es/docs/zzzz-no-existe', {}, { ASSETS });
    expect(es.status).toBe(404);
    expect(await es.text()).toContain('docs en espanol');
    expect(es.headers.get('X-Robots-Tag')).toContain('noindex');
    expect(es.headers.get('Cache-Control')).not.toContain('s-maxage');
    const en = await app.request('/docs/nope/nothing-here', {}, { ASSETS });
    expect(en.status).toBe(404);
    expect(await en.text()).toContain('docs en ingles');
    // Una guía que existe sigue saliendo con 200, y la portada de Docs también cae donde siempre.
    const guia = await app.request('/docs/ordering/ride-moto', {}, { ASSETS });
    expect(guia.status).toBe(200);
    expect(await guia.text()).toContain('guia moto');
    expect((await app.request('/docs', {}, { ASSETS })).status).toBe(200);
    // Un paquete sin la portada de Docs: 404 igual, con la app web para que lo diga al cargar.
    const sinAviso = {
      fetch: async (req: Request) =>
        new URL(req.url).pathname === '/'
          ? new Response('<html>portada</html>', { status: 200 })
          : new Response('no', { status: 404 }),
    };
    const viejo = await app.request('/es/docs/zzzz', {}, { ASSETS: sinAviso });
    expect(viejo.status).toBe(404);
    expect(await viejo.text()).toContain('portada');
  });

  it('una ruta de datos que no existe da 404 claro', async () => {
    const res = await app.request('/datos/no-existe', {}, {});
    expect(res.status).toBe(404);
  });

  it('frena las ráfagas con 429', async () => {
    let ultimo = 200;
    for (let i = 0; i < 125; i++) {
      const r = await app.request(
        '/datos/salud',
        { headers: { 'cf-connecting-ip': '203.0.113.9' } },
        {},
      );
      ultimo = r.status;
    }
    expect(ultimo).toBe(429);
  });
});

describe('una sola dirección oficial', () => {
  it('www manda a la dirección sin www, conservando la ruta', async () => {
    const res = await app.request('https://www.tumbite.com/sitemap.xml', {}, {});
    expect(res.status).toBe(301);
    expect(res.headers.get('location')).toBe('https://divoox.com/sitemap.xml');
  });
});

describe('C-PRUEBAS-SIN-INDEXAR', () => {
  it('el sitio de pruebas responde con X-Robots-Tag noindex', async () => {
    const res = await app.request('https://staging.tumbite.com/datos/salud', {}, {});
    expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow');
  });
  it('producción NO lleva noindex', async () => {
    const res = await app.request('https://divoox.com/datos/salud', {}, {});
    expect(res.headers.get('x-robots-tag')).toBeNull();
  });
});

describe('datos públicos', () => {
  it('el WhatsApp de soporte sale solo cuando la variable existe', async () => {
    const sin = await app.request('/datos/publico', {}, {});
    expect(((await sin.json()) as { whatsapp: string }).whatsapp).toBe('');
    const con = await app.request('/datos/publico', {}, { WHATSAPP_SOPORTE: '13055550100' });
    expect(((await con.json()) as { whatsapp: string }).whatsapp).toBe('13055550100');
  });
});

describe('app del cliente en versión web (/app)', () => {
  it('sus rutas internas caen en /app/ y no en la portada', async () => {
    const pedidas: string[] = [];
    const ASSETS = {
      fetch: async (req: Request) => {
        const p = new URL(req.url).pathname;
        pedidas.push(p);
        if (p === '/app/')
          return new Response('<html>app</html>', { headers: { 'content-type': 'text/html' } });
        if (p === '/')
          return new Response('<html>portada</html>', { headers: { 'content-type': 'text/html' } });
        return new Response('no', { status: 404 });
      },
    };
    const res = await app.request('/app/restaurant/abc', {}, { ASSETS });
    expect(await res.text()).toContain('app');
    expect(pedidas).toContain('/app/');
    // La dirección vieja en español lleva a la nueva (C-INGLES-PRINCIPAL).
    const vieja = await app.request('/app/pedido/abc?x=1', { redirect: 'manual' }, { ASSETS });
    expect(vieja.status).toBe(301);
    expect(vieja.headers.get('location')).toBe('/app/order/abc?x=1');
  });
});

describe('app del repartidor en versión web (/driver)', () => {
  it('sus rutas internas caen en su propia raíz, no en la portada ni en la del cliente', () => {
    expect(raizDeApp('/driver')).toBe('/driver/');
    expect(raizDeApp('/restaurant/pedido')).toBe('/restaurant/');
    // Las páginas legales con nombre parecido siguen siendo de la portada.
    expect(raizDeApp('/restaurant-terms')).toBe('/');
    // C-ENLACE-INVITACION: los enlaces de invitación son páginas del sitio, no de la app Driver.
    expect(raizDeApp('/driver/join/abc')).toBe('/');
    expect(raizDeApp('/driver/lead/abc')).toBe('/');
    expect(raizDeApp('/driver/fleet/abc')).toBe('/');
    expect(raizDeApp('/driver/billetera')).toBe('/driver/');
    expect(raizDeApp('/app/pedido/1')).toBe('/app/');
    expect(raizDeApp('/repartidores')).toBe('/');
    expect(raizDeApp('/privacy')).toBe('/');
  });
});

describe('inglés como idioma principal: las direcciones viejas no se rompen (C-INGLES-PRINCIPAL)', () => {
  const pedir = (ruta: string, metodo = 'GET') =>
    app.request(
      ruta,
      { method: metodo, redirect: 'manual' },
      { ASSETS: { fetch: async () => new Response('ok') } },
    );
  it('cada dirección vieja lleva con 301 a la nueva en inglés, con sus parámetros', async () => {
    const casos: [string, string][] = [
      ['/privacidad', '/es/privacy'],
      ['/terminos-restaurantes', '/es/restaurant-terms'],
      ['/borrar-cuenta', '/es/delete-account'],
      ['/confirmar?token=abc', '/es/confirm-email?token=abc'],
      ['/pais/brasil', '/es/country/brazil'],
      ['/docs/comensales/cancelar', '/es/docs/ordering/cancel-order'],
      ['/en/terminos', '/terms'],
      ['/en/privacy', '/privacy'],
      ['/en', '/'],
      ['/es/terminos', '/es/terms'],
      ['/panel/pedidos', '/panel/orders'],
      ['/panel/control-ab12/kyc', '/panel/control-ab12/verifications'],
      ['/repartidor/', '/driver/'],
      // C-ENLACE-MI-EQUIPO: el enlace en español a «Mi equipo» del Gerente va a Driver.
      ['/es/driver/equipo', '/driver/equipo'],
      ['/es/driver/team?x=1', '/driver/team?x=1'],
    ];
    for (const [vieja, nueva] of casos) {
      const r = await pedir(vieja);
      expect(r.status, vieja).toBe(301);
      expect(
        new URL(r.headers.get('location') ?? '', 'https://tumbite.com').pathname +
          new URL(r.headers.get('location') ?? '', 'https://tumbite.com').search,
        vieja,
      ).toBe(nueva);
    }
  });
  it('lo que ya está en inglés, el español bajo /es y los envíos no se redirigen', async () => {
    for (const ruta of [
      '/privacy',
      '/es/privacy',
      '/docs/trust/traffic-light',
      '/panel/orders',
      '/driver/',
    ])
      expect((await pedir(ruta)).status, ruta).toBe(200);
    expect((await pedir('/privacidad', 'POST')).status).not.toBe(301);
  });
});

describe('Stripe simulado solo en localhost', () => {
  it('una dirección que no es localhost se ignora y se habla con Stripe de verdad', async () => {
    const { direccionStripe, usarStripeLocal } = await import('./stripe');
    usarStripeLocal('https://stripe-falso.ejemplo.com');
    expect(direccionStripe()).toBe('https://api.stripe.com');
    usarStripeLocal('http://localhost:12111');
    expect(direccionStripe()).toBe('http://localhost:12111');
    usarStripeLocal(undefined);
    expect(direccionStripe()).toBe('https://api.stripe.com');
  });
});

/**
 * C-SIN-FRANQUICIAS (30 nov 2026, Richard: «Eso lo eliminamos… nos puede perjudicar»): Divoox no vende
 * franquicias. Las direcciones públicas viejas van con 301 a Gerente de Zona en su mismo idioma, y
 * ninguna página pública de franquicias vuelve (ni ruta en la web, ni página pregenerada, ni guía).
 */
describe('C-DESCARGAS-TRES-FORMAS · las direcciones cortas de descargas', () => {
  it('/descargar y /descargas van a /es/download; /apps, a /download en su idioma', async () => {
    const casos: [string, string][] = [
      ['/descargar', '/es/download'],
      ['/descargas', '/es/download'],
      ['/es/descargar', '/es/download'],
      ['/apps', '/download'],
      ['/apps/', '/download'],
      ['/es/apps', '/es/download'],
      ['/en/apps', '/download'],
      ['/apps?utm_source=qr', '/download?utm_source=qr'],
    ];
    for (const [vieja, nueva] of casos) {
      const r = await app.request(
        vieja,
        { method: 'GET', redirect: 'manual' },
        { ASSETS: { fetch: async () => new Response('ok') } },
      );
      expect(r.status, vieja).toBe(301);
      const u = new URL(r.headers.get('location') ?? '', 'https://divoox.com');
      expect(u.pathname + u.search, vieja).toBe(nueva);
    }
  });
  it('la app web del iPhone (/app y /driver) no se redirige', async () => {
    for (const ruta of ['/app/', '/driver/']) {
      const r = await app.request(
        ruta,
        { method: 'GET', redirect: 'manual' },
        { ASSETS: { fetch: async () => new Response('ok') } },
      );
      expect(r.status, ruta).not.toBe(301);
    }
  });
});

describe('C-SIN-FRANQUICIAS · lo público de franquicias se retiró', () => {
  const pedir = (ruta: string) =>
    app.request(
      ruta,
      { method: 'GET', redirect: 'manual' },
      { ASSETS: { fetch: async () => new Response('ok') } },
    );
  it('cada dirección vieja da 301 a Gerente de Zona en su idioma', async () => {
    const casos: [string, string][] = [
      ['/franchise', '/zone-managers'],
      ['/es/franchise', '/es/zone-managers'],
      ['/en/franchise', '/zone-managers'],
      ['/franchise/', '/zone-managers'],
      ['/franquicias', '/zone-managers'],
      ['/es/franquicias', '/es/zone-managers'],
      ['/docs/business/franchises', '/zone-managers'],
      ['/es/docs/business/franchises', '/es/zone-managers'],
      ['/franchise?utm_source=fb', '/zone-managers?utm_source=fb'],
    ];
    for (const [vieja, nueva] of casos) {
      const r = await pedir(vieja);
      expect(r.status, vieja).toBe(301);
      const u = new URL(r.headers.get('location') ?? '', 'https://divoox.com');
      expect(u.pathname + u.search, vieja).toBe(nueva);
    }
  });
  it('ninguna página pública de franquicias vuelve: ni ruta, ni página pregenerada, ni guía', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const raiz = join(import.meta.dirname, '..', '..', '..');
    const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');
    expect(leer('apps/panel/src/App.tsx')).not.toMatch(/['"]\/franchise['"]|<Inversionistas/);
    expect(leer('apps/panel/scripts/prerender.mjs')).not.toMatch(/['"]\/franchise['"]/);
    expect(leer('apps/panel/src/sitio/Pie.tsx')).not.toMatch(/franchise|franquicia/i);
    expect(leer('apps/panel/src/sitio/docs/guias.ts')).not.toMatch(
      /id: 'franchises'|franquiciad|franchisee/,
    );
    expect(leer('apps/servidor/src/camila/docsPublicos.ts')).not.toMatch(
      /business\/franchises|franquicia|franchise/i,
    );
  });
});

/**
 * C-GUIA-GERENTE (6 dic 2026): el enlace corto del manual del Gerente de Zona, para mandarlo por
 * WhatsApp, lleva a la portada en español (también con barra al final, mayúsculas o parámetros).
 */
describe('C-GUIA-GERENTE · enlace corto del manual del Gerente de Zona', () => {
  const pedir = (ruta: string) =>
    app.request(
      ruta,
      { method: 'GET', redirect: 'manual' },
      { ASSETS: { fetch: async () => new Response('ok') } },
    );
  it('divoox.com/docs/gerente-de-zona lleva a la portada del manual en español', async () => {
    const casos: [string, string][] = [
      ['/docs/gerente-de-zona', '/es/docs/business/zone-manager-handbook'],
      ['/docs/gerente-de-zona/', '/es/docs/business/zone-manager-handbook'],
      ['/docs/Gerente-de-Zona', '/es/docs/business/zone-manager-handbook'],
      ['/es/docs/gerente-de-zona', '/es/docs/business/zone-manager-handbook'],
      [
        '/docs/gerente-de-zona?utm_source=wa',
        '/es/docs/business/zone-manager-handbook?utm_source=wa',
      ],
    ];
    for (const [corto, destino] of casos) {
      const r = await pedir(corto);
      expect(r.status, corto).toBe(302);
      const u = new URL(r.headers.get('location') ?? '', 'https://divoox.com');
      expect(u.pathname + u.search, corto).toBe(destino);
    }
  });
});

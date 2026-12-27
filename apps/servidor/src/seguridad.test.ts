import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import {
  CSP_DE_DATOS,
  GUIONES_DE_MEDICION,
  PAGINAS_CON_CODIGO_EN_LA_CONSULTA,
  RUTAS_CON_ENLACE_SECRETO,
  cabecerasSeguridad,
  esRespuestaDeDatos,
} from './seguridad';

describe('cabeceras de seguridad', () => {
  it('no revientan con respuestas de cabeceras de solo lectura (como las de los estáticos)', async () => {
    const mini = new Hono();
    mini.use('*', cabecerasSeguridad);
    mini.get('/x', () => Response.redirect('https://tumbite.com/', 302));
    const res = await mini.request('/x');
    expect(res.status).toBe(302);
    expect(res.headers.get('X-Frame-Options')).toBe('DENY');
  });

  it('C-CSP-VISTA-PREVIA y C-MAPA-GOOGLE-WEB: blob solo donde hace falta y Google Maps permitido', async () => {
    const mini = new Hono();
    mini.use('*', cabecerasSeguridad);
    mini.get('/x', (c) => c.text('ok'));
    const csp = (await mini.request('/x')).headers.get('Content-Security-Policy') ?? '';
    const parte = (n: string) => csp.split(';').find((x) => x.trim().startsWith(n)) ?? '';
    expect(parte('img-src')).toContain('blob:');
    // El mapa vectorial de Google dibuja con WebGL en trabajadores creados desde blob: (documentación
    // oficial de CSP de Maps JavaScript API, 14 nov 2026) y pide teselas a sus dominios.
    expect(parte('worker-src')).toContain('blob:');
    expect(parte('connect-src')).toContain('blob:');
    for (const n of ['script-src', 'default-src', 'frame-src'])
      expect(parte(n)).not.toContain('blob:');
    for (const n of ['script-src', 'connect-src']) {
      expect(parte(n)).toContain('https://maps.googleapis.com');
      expect(parte(n)).toContain('https://maps.gstatic.com');
    }
    for (const d of ['https://*.googleapis.com', 'https://*.gstatic.com', 'https://*.google.com'])
      expect(parte('connect-src')).toContain(d);
    // Comprobado en vivo en el sitio de pruebas (14 nov 2026): el mapa vectorial compila un módulo
    // WebAssembly y la consola lo mostraba bloqueado. Se permite SOLO WebAssembly; `eval` sigue cerrado.
    const fuentes = parte('script-src').trim().split(/\s+/);
    expect(fuentes).toContain("'wasm-unsafe-eval'");
    expect(fuentes).not.toContain("'unsafe-eval'");
  });

  // C-LLAMADA-WEB (27 dic 2026): el botón «Llamar» de la web de las apps fallaba siempre.
  it('C-LLAMADA-WEB: la web del cliente y la de Driver dejan llamar; ninguna otra página abre el micrófono', async () => {
    const mini = new Hono();
    mini.use('*', cabecerasSeguridad);
    mini.get('*', (c) => c.html('<p>hola</p>'));
    const de = async (ruta: string) => {
      const h = (await mini.request(ruta)).headers;
      const csp = h.get('Content-Security-Policy') ?? '';
      return {
        permisos: h.get('Permissions-Policy') ?? '',
        conexion: csp.split(';').find((x) => x.trim().startsWith('connect-src')) ?? '',
        resto: csp.split(';').filter((x) => !x.trim().startsWith('connect-src')),
      };
    };
    const portada = await de('/');
    for (const ruta of [
      '/app',
      '/app/',
      '/app/haul/x',
      '/driver',
      '/driver/cargas',
      '/cargas',
      '/carga/abc',
    ]) {
      const p = await de(ruta);
      expect(p.permisos, ruta).toContain('microphone=(self)');
      expect(p.permisos, ruta).toContain('camera=()');
      expect(p.conexion, ruta).toContain(' https://*.livekit.cloud wss://*.livekit.cloud');
      expect(p.resto, ruta).toEqual(portada.resto);
    }
    for (const ruta of [
      '/',
      '/es/',
      '/docs',
      '/panel',
      '/restaurant/',
      '/apps',
      '/driver-app',
      '/cargasx',
      '/driver/join/ABC',
      '/driver/lead/x',
    ]) {
      const p = await de(ruta);
      expect(p.permisos, ruta).toContain('microphone=()');
      expect(p.conexion, ruta).not.toContain('livekit');
    }
  });

  // C-DRIVER-POCOS-MEGAS (17 dic 2026): los datos viajan con cabeceras cortas; las páginas, completas.
  // C-ENLACE-SECRETO-NO-SALE (25 dic 2026): desde una página con código secreto no viaja referente.
  describe('C-ENLACE-SECRETO-NO-SALE · el código secreto no viaja como referente', () => {
    const mini = new Hono();
    mini.use('*', cabecerasSeguridad);
    mini.get('*', (c) => c.html('<p>hola</p>'));
    const codigo = 'a'.repeat(43);

    it.each([
      ...RUTAS_CON_ENLACE_SECRETO.flatMap((p) => [`${p}${codigo}`, `/es${p}${codigo}`]),
      // El código después del «?»: cambiar la clave, confirmar el correo, equipo interno, Gerente.
      ...PAGINAS_CON_CODIGO_EN_LA_CONSULTA.flatMap((p) => [
        `${p}?token=${codigo}`,
        `/es${p}?code=${codigo}`,
      ]),
    ])('%s solo deja viajar el origen, nunca su dirección', async (ruta) => {
      const r = await mini.request(ruta);
      expect(r.headers.get('Referrer-Policy')).toBe('strict-origin');
    });

    it('la invitación personal que llega en la consulta de una página pública tampoco deja su dirección', async () => {
      const politica = async (ruta: string) =>
        (await mini.request(ruta)).headers.get('Referrer-Policy');
      expect(await politica(`/driver/?invitacion=${codigo}`)).toBe('strict-origin');
      expect(await politica(`/es/driver/?invitacion=${codigo}`)).toBe('strict-origin');
      // El código público de un equipo no es secreto.
      expect(await politica('/driver/?equipo=EQUIPOYBH')).toBe('strict-origin-when-cross-origin');
      expect(await politica('/driver/')).toBe('strict-origin-when-cross-origin');
    });

    it('en una página con código no se deja cargar ningún guion de medición de terceros', async () => {
      const guiones = async (ruta: string) =>
        /script-src ([^;]+)/
          .exec((await mini.request(ruta)).headers.get('Content-Security-Policy') ?? '')?.[1]
          ?.split(' ') ?? [];
      for (const ruta of [
        `/order-status/${codigo}`,
        `/es/driver-trip/${codigo}`,
        `/reset-password?token=${codigo}`,
        `/driver/?invitacion=${codigo}`,
      ]) {
        const g = await guiones(ruta);
        for (const origen of GUIONES_DE_MEDICION) expect(g).not.toContain(origen);
        // Lo que la página necesita para funcionar se queda.
        expect(g).toContain("'self'");
        expect(g).toContain('https://challenges.cloudflare.com');
        expect(g).toContain('https://maps.googleapis.com');
      }
      // Las páginas públicas conservan su medición.
      for (const ruta of ['/', '/terms', '/driver/', '/join/EQUIPOYBH'])
        for (const origen of GUIONES_DE_MEDICION) expect(await guiones(ruta)).toContain(origen);
    });

    it('C-DATOS-FUERA-DE-LA-CONSULTA: con la ubicación o la dirección de la persona en la consulta solo viaja el origen', async () => {
      const politica = async (ruta: string) =>
        (await mini.request(ruta)).headers.get('Referrer-Policy');
      expect(await politica('/app/?lat=8.62&lng=-71.65')).toBe('strict-origin');
      expect(await politica('/app/?direccion=Av.%2015')).toBe('strict-origin');
      expect(await politica('/app/')).toBe('strict-origin-when-cross-origin');
      expect(await politica('/app/?servicio=moto')).toBe('strict-origin-when-cross-origin');
    });

    it('el recibo de viaje está en la lista y las demás páginas conservan su política', async () => {
      for (const p of ['/receipt/', '/order-status/', '/driver-trip/', '/driver/join/'])
        expect(RUTAS_CON_ENLACE_SECRETO).toContain(p);
      for (const p of ['/reset-password', '/confirm-email', '/team-invite', '/gerente/password'])
        expect(PAGINAS_CON_CODIGO_EN_LA_CONSULTA).toContain(p);
      // «/join/<código>» es el código público de un equipo: conserva su política y su medición.
      for (const ruta of [
        '/',
        '/es',
        '/terms',
        '/es/docs/ordering',
        '/receipts',
        '/riders',
        '/join/EQUIPOYBH',
        '/es/join/EQUIPOYBH',
        '/driver',
        '/manager',
        '/es/gerente',
        '/reset-password-ayuda',
      ])
        expect((await mini.request(ruta)).headers.get('Referrer-Policy')).toBe(
          'strict-origin-when-cross-origin',
        );
    });
  });

  describe('C-DRIVER-POCOS-MEGAS · cabeceras cortas en los datos', () => {
    const mini = new Hono();
    mini.use('*', cabecerasSeguridad);
    mini.get('/datos/x', (c) => c.json({ ok: true }));
    mini.get('/datos/pagina', (c) => c.html('<p>hola</p>'));
    mini.get('/terms', (c) => c.html('<p>hola</p>'));
    mini.get('/otra/x', (c) => c.json({ ok: true }));

    it('un JSON de /datos lleva la política corta y no lleva permisos ni referente', async () => {
      const r = await mini.request('/datos/x');
      expect(r.headers.get('Content-Security-Policy')).toBe(CSP_DE_DATOS);
      expect(r.headers.get('Permissions-Policy')).toBeNull();
      expect(r.headers.get('Referrer-Policy')).toBeNull();
      // Lo que protege de verdad se queda.
      expect(r.headers.get('Strict-Transport-Security')).toContain('max-age');
      expect(r.headers.get('X-Content-Type-Options')).toBe('nosniff');
      expect(r.headers.get('X-Frame-Options')).toBe('DENY');
      expect(CSP_DE_DATOS).toContain("frame-ancestors 'none'");
    });

    it('las cabeceras de un dato pesan menos de la cuarta parte que las de una página', async () => {
      const peso = (r: Response) =>
        [...r.headers].reduce((n, [k, v]) => n + k.length + v.length, 0);
      const datos = peso(await mini.request('/datos/x'));
      const pagina = peso(await mini.request('/terms'));
      expect(datos).toBeLessThan(pagina / 4);
      expect(datos).toBeLessThan(300);
    });

    it('una página, aunque esté bajo /datos, y un JSON fuera de /datos conservan la política completa', async () => {
      for (const ruta of ['/datos/pagina', '/terms', '/otra/x']) {
        const csp = (await mini.request(ruta)).headers.get('Content-Security-Policy') ?? '';
        expect(csp, ruta).toContain('script-src');
        expect(csp, ruta).toContain("frame-ancestors 'none'");
      }
    });

    it('C-MAPA-EN-MARCO: solo el marco del mapa se deja enmarcar, y solo por nuestro sitio', async () => {
      const marco = await mini.request('/map-frame');
      expect(marco.headers.get('X-Frame-Options')).toBe('SAMEORIGIN');
      const csp = marco.headers.get('Content-Security-Policy') ?? '';
      expect(csp).toContain("frame-ancestors 'self'");
      expect(csp).not.toContain("frame-ancestors 'none'");
      // El marco carga el mapa de Google y nada de medición.
      expect(csp).toContain('https://maps.googleapis.com');
      const guiones = csp.split(';').find((d) => d.trim().startsWith('script-src')) ?? '';
      for (const origen of GUIONES_DE_MEDICION) expect(guiones).not.toContain(origen);
      // Cualquier otra página, también una que se le parezca, sigue sin poder enmarcarse.
      for (const ruta of ['/terms', '/map-frame/x', '/otra/map-frame']) {
        const r = await mini.request(ruta);
        expect(r.headers.get('X-Frame-Options'), ruta).toBe('DENY');
        expect(r.headers.get('Content-Security-Policy') ?? '', ruta).toContain(
          "frame-ancestors 'none'",
        );
        // Y las páginas pueden poner el marco propio (mismo sitio), nada ajeno nuevo.
        expect(r.headers.get('Content-Security-Policy') ?? '', ruta).toContain("frame-src 'self' ");
      }
    });

    it('esRespuestaDeDatos mira la ruta y el tipo', () => {
      expect(esRespuestaDeDatos('/datos/salud', 'application/json')).toBe(true);
      expect(esRespuestaDeDatos('/datos/salud', 'application/json; charset=UTF-8')).toBe(true);
      expect(esRespuestaDeDatos('/datos/x', 'text/html')).toBe(false);
      expect(esRespuestaDeDatos('/panel', 'application/json')).toBe(false);
      expect(esRespuestaDeDatos('/datos/x', null)).toBe(false);
    });
  });
});

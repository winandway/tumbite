import { afterEach, describe, expect, it, vi } from 'vitest';
import { app } from './app';
import { reiniciarEsquema } from './esquema';
import { RUTAS_PRIVADAS } from './app';
import { PAGINAS_CON_CODIGO_EN_LA_CONSULTA, RUTAS_CON_ENLACE_SECRETO } from './seguridad';
import { conMedicion, cuerpoCapi, fbcDe, origenDeCadena, seMide } from './medicionMeta';
import { mundo } from './pruebas/ayuda';

/**
 * Candado C-META-MEDICION (30 nov 2026, campaña de Meta del 12 dic en Ciudad Guayana). El píxel en
 * cada página pública (nunca en el panel), la copia de servidor con el mismo event_id, el origen de
 * la cuenta guardado al registrarse y las columnas de origen en una base vieja.
 */
afterEach(() => vi.unstubAllGlobals());

const PIXEL = '4631060977137296';
const html = () =>
  new Response('<html><head><title>x</title></head><body></body></html>', {
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });

class RewriterFalso {
  private agregado = '';
  on(sel: string, h: { element?: (e: any) => void }) {
    // Solo el <head> recibe lo agregado; los demás reescritores (canónica…) no hacen nada aquí.
    if (sel === 'head')
      h.element?.(
        new Proxy(
          {},
          {
            get: (_o, k) => (k === 'append' ? (s: string) => (this.agregado += s) : () => null),
          },
        ),
      );
    return this;
  }
  transform(r: Response) {
    const agregado = this.agregado;
    const cuerpo = new ReadableStream({
      async start(c) {
        c.enqueue(
          new TextEncoder().encode((await r.text()).replace('</head>', `${agregado}</head>`)),
        );
        c.close();
      },
    });
    return new Response(cuerpo, { status: r.status, headers: r.headers });
  }
}

describe('C-META-MEDICION: el guion en las páginas', () => {
  it('las públicas sí, el panel y lo privado no', () => {
    for (const r of ['/', '/join/EQUIPOYBH', '/es/join/EQUIPOYBH', '/download', '/driver/', '/es'])
      expect(seMide(r)).toBe(true);
    for (const r of [
      '/panel',
      '/panel/x',
      '/t/abc',
      '/ride/abc',
      '/es/ride/abc',
      '/deliver/x',
      '/agent',
    ])
      expect(seMide(r)).toBe(false);
  });

  // C-RECIBO-VIAJE (25 dic 2026): el enlace secreto del recibo nunca llega a Meta, y ninguna página
  // privada del servidor (RUTAS_PRIVADAS) se mide, en español ni en inglés.
  it('el recibo de un viaje no se mide: su enlace secreto no sale de Divoox', () => {
    const codigo = 'a'.repeat(43);
    expect(seMide(`/receipt/${codigo}`)).toBe(false);
    expect(seMide(`/es/receipt/${codigo}`)).toBe(false);
  });
  it('ninguna página que se abre con un enlace secreto se mide', () => {
    for (const p of [
      '/receipt/',
      '/order-status/',
      '/driver-trip/',
      '/driver/join/',
      '/precios/encuesta/',
    ])
      expect(RUTAS_CON_ENLACE_SECRETO).toContain(p);
    for (const p of RUTAS_CON_ENLACE_SECRETO) expect(RUTAS_PRIVADAS).toContain(p);
    const medidas = RUTAS_CON_ENLACE_SECRETO.flatMap((p) =>
      [`${p}abc`, `/es${p}abc`].filter((r) => seMide(r)),
    );
    expect(medidas).toEqual([]);
  });

  it('tampoco se miden las páginas con el código después del «?» (cambiar la clave, confirmar el correo…)', () => {
    for (const p of ['/reset-password', '/confirm-email', '/team-invite', '/manager/password'])
      expect(PAGINAS_CON_CODIGO_EN_LA_CONSULTA).toContain(p);
    for (const p of PAGINAS_CON_CODIGO_EN_LA_CONSULTA) {
      expect(RUTAS_PRIVADAS).toContain(p);
      expect(seMide(p)).toBe(false);
      expect(seMide(`/es${p}`)).toBe(false);
    }
    // Las páginas públicas del Gerente sí se miden: solo su página de crear la clave queda fuera.
    expect(seMide('/manager')).toBe(true);
    expect(seMide('/es/gerente')).toBe(true);
  });

  it('con ID pone la etiqueta del píxel y el guion; sin ID, solo el guion', async () => {
    vi.stubGlobal('HTMLRewriter', RewriterFalso);
    const con = await conMedicion(html(), '/', { META_PIXEL_ID: PIXEL }).text();
    expect(con).toContain(`<meta name="divoox-meta-pixel" content="${PIXEL}">`);
    expect(con).toContain('<script src="/medicion.js" defer></script>');
    const sin = await conMedicion(html(), '/', {}).text();
    expect(sin).not.toContain('divoox-meta-pixel');
    expect(sin).toContain('/medicion.js');
    const panel = await conMedicion(html(), '/panel', { META_PIXEL_ID: PIXEL }).text();
    expect(panel).not.toContain('medicion.js');
  });

  it('una página que se mide deja de medirse cuando llega con el código de una invitación personal', async () => {
    vi.stubGlobal('HTMLRewriter', RewriterFalso);
    const env = { META_PIXEL_ID: PIXEL };
    const pagina = (url: string) => conMedicion(html(), '/driver/', env, url).text();
    const conCodigo = await pagina('https://divoox.com/driver/?invitacion=abcDEF123456789012345');
    expect(conCodigo).not.toContain('medicion.js');
    expect(conCodigo).not.toContain('divoox-meta-pixel');
    // El código público de un equipo y la página sin consulta se siguen midiendo.
    expect(await pagina('https://divoox.com/driver/?equipo=EQUIPOYBH')).toContain('medicion.js');
    expect(await pagina('https://divoox.com/driver/')).toContain('medicion.js');
    expect(await pagina('https://divoox.com/driver/?invitacion=')).toContain('medicion.js');
  });

  it('C-DATOS-FUERA-DE-LA-CONSULTA: la carga que llega con la ubicación o la dirección de la persona no se mide', async () => {
    vi.stubGlobal('HTMLRewriter', RewriterFalso);
    const env = { META_PIXEL_ID: PIXEL };
    const pagina = (url: string) => conMedicion(html(), '/app/', env, url).text();
    for (const consulta of [
      '?lat=8.62&lng=-71.65',
      '?direccion=Av.%2015%2C%20El%20Vig%C3%ADa',
      '?lat=8.62&lng=-71.65&direccion=Av.%2015',
    ]) {
      const cuerpo = await pagina(`https://divoox.com/app/${consulta}`);
      expect(cuerpo).not.toContain('medicion.js');
      expect(cuerpo).not.toContain('divoox-meta-pixel');
    }
    // La app sin esos datos (como llega ahora desde la portada) se sigue midiendo.
    expect(await pagina('https://divoox.com/app/')).toContain('medicion.js');
    expect(await pagina('https://divoox.com/app/?servicio=moto')).toContain('medicion.js');
  });

  it('C-META-SOLO-PRODUCCION: con código de prueba marca la página como de pruebas', async () => {
    vi.stubGlobal('HTMLRewriter', RewriterFalso);
    const pruebas = await conMedicion(html(), '/', {
      META_PIXEL_ID: PIXEL,
      META_TEST_EVENT_CODE: 'TEST12345',
    }).text();
    expect(pruebas).toContain('<meta name="divoox-meta-prueba" content="1">');
    const produccion = await conMedicion(html(), '/', { META_PIXEL_ID: PIXEL }).text();
    expect(produccion).not.toContain('divoox-meta-prueba');
  });
  it('C-META-FUERA-DE-LA-APP: las páginas que abren las apps van sin píxel (compilaciones viejas)', async () => {
    vi.stubGlobal('HTMLRewriter', RewriterFalso);
    for (const r of [
      '/privacy',
      '/es/privacy',
      '/terms',
      '/driver-terms',
      '/es/driver-terms',
      '/docs',
      '/es/docs/drivers',
      '/docs/customers/how-to-order',
      '/forgot-password',
      '/delete-account',
      '/sms-consent',
      '/support',
    ]) {
      const t = await conMedicion(html(), r, { META_PIXEL_ID: PIXEL }).text();
      expect(t, r).not.toContain('divoox-meta-pixel');
    }
    for (const r of ['/', '/es', '/driver', '/join/EQUIPO', '/download', '/docsx']) {
      const t = await conMedicion(html(), r, { META_PIXEL_ID: PIXEL }).text();
      expect(t, r).toContain('divoox-meta-pixel');
    }
  });
});

describe('C-META-MEDICION: el servidor lo pone al servir la página', () => {
  it('la portada y /join llevan el píxel; el panel no', async () => {
    vi.stubGlobal('HTMLRewriter', RewriterFalso);
    const ASSETS = {
      fetch: async () =>
        new Response('<html><head></head><body>divoox</body></html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        }),
    };
    for (const ruta of ['/', '/join/EQUIPOYBH']) {
      const r = await app.request(ruta, {}, { ASSETS, META_PIXEL_ID: PIXEL });
      expect(await r.text()).toContain(`content="${PIXEL}"`);
    }
    const panel = await app.request('/panel/orders', {}, { ASSETS, META_PIXEL_ID: PIXEL });
    expect(await panel.text()).not.toContain('medicion.js');
  });
});

describe('C-META-MEDICION: origen y API de Conversiones', () => {
  it('lee el Play Install Referrer con utm y código de equipo', () => {
    const o = origenDeCadena(
      'utm_source=meta&utm_medium=paid_social&utm_campaign=guayana_dic&utm_content=video1&team=equipoybh',
      true,
    );
    expect(o).toMatchObject({
      utm_source: 'meta',
      utm_campaign: 'guayana_dic',
      utm_content: 'video1',
      team_code: 'EQUIPOYBH',
    });
    expect(o.install_referrer).toContain('utm_source=meta');
    // Lo raro se ignora (nunca se guarda código o HTML).
    expect(origenDeCadena('utm_source=<script>').utm_source).toBeNull();
  });

  it('C-META-ORIGEN-PLAY: el referrer de un anuncio de Meta (con su JSON cifrado) se guarda entero y su fuente se lee', () => {
    // Así llega de Google Play una instalación desde un anuncio de Meta (utm_content es el JSON
    // cifrado de Meta). Antes, una llave o una comilla sin codificar hacían perder el referrer entero.
    const crudo =
      'utm_source=apps.facebook.com&utm_campaign=fb4a&utm_content={"app":4777570312472846,"t":1764600000,"source":{"data":"abc","nonce":"def"}}';
    const o = origenDeCadena(crudo, true);
    expect(o.utm_source).toBe('apps.facebook.com');
    expect(o.install_referrer).toContain('utm_source=apps.facebook.com');
    expect(o.install_referrer).toContain('nonce');
    expect(o.install_referrer).not.toMatch(/[<>"{}]/);
    expect(origenDeCadena('utm_source=x&a=<script>', true).install_referrer).not.toContain('<');
  });

  it('C-META-ORIGEN-PLAY: el fbclid guardado en la cookie de origen sirve de _fbc en la API de Conversiones', () => {
    const cookie = `divoox_origen=${encodeURIComponent('utm_source=meta&fbclid=GuardadoXYZ')}`;
    expect(fbcDe(null, 'https://divoox.com/download', 1700000000000, cookie)).toBe(
      'fb.1.1700000000000.GuardadoXYZ',
    );
  });

  it('arma _fbc desde fbclid si no hay cookie', () => {
    expect(fbcDe(null, 'https://divoox.com/?fbclid=AbC123', 1700000000000)).toBe(
      'fb.1.1700000000000.AbC123',
    );
    expect(fbcDe('fb.1.1.xyz', 'https://divoox.com/?fbclid=AbC', 1)).toBe('fb.1.1.xyz');
    expect(fbcDe(null, 'https://divoox.com/', 1)).toBeNull();
  });

  it('el cuerpo lleva el event_id, los datos con hash y el código de prueba', async () => {
    const cab: Record<string, string> = {
      'cf-connecting-ip': '1.2.3.4',
      'user-agent': 'Mozilla/5.0',
      cookie: '_fbp=fb.1.1700000000000.123456; otra=1',
    };
    const cuerpo = (await cuerpoCapi(
      {
        nombre: 'CompleteRegistration',
        eventId: 'abc12345',
        url: 'https://divoox.com/driver/?fbclid=ZZ',
        params: { content_name: 'driver' },
        persona: { correo: ' Ana@Ejemplo.com ', telefono: '+58 424 123 4567', nombre: 'Ana Pérez' },
      },
      { header: (n) => cab[n] },
      'TEST123',
      1700000000000,
    )) as { data: Record<string, any>[]; test_event_code: string };
    const d = cuerpo.data[0]!;
    expect(cuerpo.test_event_code).toBe('TEST123');
    expect(d.event_id).toBe('abc12345');
    expect(d.action_source).toBe('website');
    expect(d.event_source_url).toBe('https://divoox.com/driver/?fbclid=ZZ');
    expect(d.user_data.client_ip_address).toBe('1.2.3.4');
    expect(d.user_data.fbp).toBe('fb.1.1700000000000.123456');
    expect(d.user_data.fbc).toBe('fb.1.1700000000000.ZZ');
    // sha256('ana@ejemplo.com') y sha256('584241234567'): en minúsculas, sin espacios, con el 58.
    expect(d.user_data.em[0]).toMatch(/^[0-9a-f]{64}$/);
    const { createHash } = await import('node:crypto');
    expect(d.user_data.em[0]).toBe(createHash('sha256').update('ana@ejemplo.com').digest('hex'));
    expect(d.user_data.ph[0]).toBe(createHash('sha256').update('584241234567').digest('hex'));
  });

  it('la ruta pública manda la copia a Meta con el mismo id, solo con token', async () => {
    const enviados: { url: string; cuerpo: any }[] = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      enviados.push({ url, cuerpo: JSON.parse(String(init.body)) });
      return new Response('{"events_received":1}', { status: 200 });
    });
    const m = mundo(
      { META_PIXEL_ID: PIXEL, META_CAPI_TOKEN: 'x'.repeat(60) },
      { host: 'divoox.com' },
    );
    const r = await m.llamar('POST', '/datos/publico/meta-evento', {
      evento: 'Lead',
      eventId: 'id-de-prueba-1',
      url: 'https://divoox.com/join/EQUIPOYBH',
      params: { content_name: 'play_driver', content_category: 'EQUIPOYBH' },
    });
    expect(r.estado).toBe(200);
    expect(enviados).toHaveLength(1);
    expect(enviados[0]!.url).toContain(`/v21.0/${PIXEL}/events`);
    expect(enviados[0]!.cuerpo.data[0]).toMatchObject({
      event_name: 'Lead',
      event_id: 'id-de-prueba-1',
      custom_data: { content_name: 'play_driver' },
    });
    // Un evento que no es de la lista, no.
    const malo = await m.llamar('POST', '/datos/publico/meta-evento', {
      evento: 'Purchase',
      eventId: 'id-de-prueba-2',
    });
    expect(malo.estado).toBe(400);
    // Sin token no sale nada (y responde igual).
    const sinToken = mundo({ META_PIXEL_ID: PIXEL });
    await sinToken.llamar('POST', '/datos/publico/meta-evento', {
      evento: 'ViewContent',
      eventId: 'id-de-prueba-3',
    });
    expect(enviados).toHaveLength(1);
    // Con la señal GPC del navegador, tampoco.
    await m.llamar(
      'POST',
      '/datos/publico/meta-evento',
      { evento: 'Lead', eventId: 'id-de-prueba-4' },
      undefined,
      { 'sec-gpc': '1' },
    );
    expect(enviados).toHaveLength(1);
  });
});

describe('C-META-MEDICION: el origen de la cuenta', () => {
  it('el registro guarda el origen de la cookie de la web y avisa a Meta con el mismo id', async () => {
    const enviados: any[] = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      if (String(url).includes('graph.facebook.com')) enviados.push(JSON.parse(String(init.body)));
      return new Response('{}', { status: 200 });
    });
    const m = mundo({ META_PIXEL_ID: PIXEL, META_CAPI_TOKEN: 'x'.repeat(60) });
    const r = await m.llamar(
      'POST',
      '/datos/cuentas/registro',
      {
        nombre: 'Ana Pérez',
        correo: 'ana-origen@ejemplo.com',
        clave: 'clave-segura-1',
        rol: 'repartidor',
      },
      undefined,
      {
        'user-agent': 'Mozilla/5.0 (Linux; Android 14) Chrome/130',
        cookie: `divoox_origen=${encodeURIComponent('utm_source=meta&utm_campaign=guayana_dic&fbclid=XYZ&team=EQUIPOYBH')}`,
      },
    );
    expect(r.estado).toBe(201);
    const fila = await m.DB.prepare(
      'SELECT utm_source, utm_campaign, fbclid, team_code FROM usuarios WHERE id = ?',
    )
      .bind(r.datos.usuario.id)
      .first();
    expect(fila).toEqual({
      utm_source: 'meta',
      utm_campaign: 'guayana_dic',
      fbclid: 'XYZ',
      team_code: 'EQUIPOYBH',
    });
    expect(r.datos.metaEventId).toMatch(/^[\w-]{8,64}$/);
    expect(enviados).toHaveLength(1);
    expect(enviados[0].data[0]).toMatchObject({
      event_name: 'CompleteRegistration',
      event_id: r.datos.metaEventId,
      custom_data: { content_name: 'driver', content_category: 'EQUIPOYBH' },
    });
  });

  it('la app manda su Play Install Referrer y no se avisa desde el servidor (lo hace el SDK)', async () => {
    const enviados: unknown[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      if (String(url).includes('graph.facebook.com')) enviados.push(url);
      return new Response('{}', { status: 200 });
    });
    const m = mundo({ META_PIXEL_ID: PIXEL, META_CAPI_TOKEN: 'x'.repeat(60) });
    const r = await m.llamar(
      'POST',
      '/datos/cuentas/registro',
      {
        nombre: 'Luis Gómez',
        correo: 'luis-origen@ejemplo.com',
        clave: 'clave-segura-1',
        rol: 'cliente',
        origen: { installReferrer: 'utm_source=meta&utm_campaign=guayana_dic&utm_content=moto' },
      },
      undefined,
      { 'x-tumbite-app': 'cliente 0.1.90 android', 'user-agent': 'okhttp/4.12' },
    );
    expect(r.estado).toBe(201);
    const fila = await m.DB.prepare(
      'SELECT utm_source, utm_content, install_referrer FROM usuarios WHERE id = ?',
    )
      .bind(r.datos.usuario.id)
      .first<Record<string, string>>();
    expect(fila?.utm_source).toBe('meta');
    expect(fila?.utm_content).toBe('moto');
    expect(fila?.install_referrer).toContain('utm_campaign=guayana_dic');
    expect(r.datos.metaEventId).toBeUndefined();
    expect(enviados).toHaveLength(0);
  });

  it('una base vieja sin las columnas de origen las recibe sola (esquema: ok)', async () => {
    const m = mundo();
    await m.llamar('GET', '/datos/salud');
    for (const c of [
      'utm_source',
      'utm_campaign',
      'utm_content',
      'fbclid',
      'team_code',
      'install_referrer',
    ])
      await m.DB.prepare(`ALTER TABLE usuarios DROP COLUMN ${c}`).run();
    // Como una base de producción de antes de este cambio: su huella es la del esquema viejo.
    await m.DB.prepare("DELETE FROM config WHERE clave = 'esquema_huella'").run();
    reiniciarEsquema();
    const salud = await m.llamar('GET', '/datos/salud');
    expect(salud.datos.piezas.esquema).toBe('ok');
    const cols = await m.DB.prepare("SELECT name FROM pragma_table_info('usuarios')").all<{
      name: string;
    }>();
    expect(cols.results.map((c) => c.name)).toEqual(
      expect.arrayContaining(['utm_source', 'team_code', 'install_referrer']),
    );
  });
});

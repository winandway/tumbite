import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CABECERA_PAIS_SIMULADO,
  CODIGO_REGION_NO_DISPONIBLE,
  jurisdiccionBloqueada,
  paisDeDireccionBloqueado,
  puntoEnCuba,
} from '@tumbite/compartido';
import { RESTAURANTE_BASE, mundo } from './pruebas/ayuda';

/**
 * C-GEOBLOQUEO-SANCIONES (16 dic 2026, Stripe): desde Cuba, Irán, Corea del Norte, Siria, Crimea,
 * Donetsk y Luhansk Divoox no se usa ni se paga. Todos los países.
 */
const PRODUCCION = 'divoox.com';
const PRUEBAS = 'staging.tumbite.com';
const SECRETO = 'whsec_geobloqueo';

async function firmar(cuerpo: string) {
  const t = Math.floor(Date.now() / 1000);
  const llave = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(SECRETO),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const firma = await crypto.subtle.sign('HMAC', llave, new TextEncoder().encode(`${t}.${cuerpo}`));
  const hex = [...new Uint8Array(firma)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `t=${t},v1=${hex}`;
}

const REGISTRO = () => ({
  nombre: 'Persona Prueba',
  correo: `geo-${Math.random().toString(36).slice(2)}@ejemplo.com`,
  clave: 'clave-segura-1',
  rol: 'cliente',
});

describe('C-GEOBLOQUEO-SANCIONES · la conexión', () => {
  it('desde Cuba, registrarse, entrar y pedir responden 451 con la marca para las apps', async () => {
    const m = mundo({}, { host: PRODUCCION });
    const cuba = { 'cf-ipcountry': 'CU' };
    for (const [metodo, ruta, cuerpo] of [
      ['POST', '/datos/cuentas/registro', REGISTRO()],
      ['POST', '/datos/cuentas/entrar', { correo: 'a@ejemplo.com', clave: 'x' }],
      ['POST', '/datos/pedidos', {}],
      ['POST', '/datos/viajes/cotizar', {}],
      ['POST', '/datos/restaurante/saldo/recargas', {}],
      ['GET', '/datos/publico', undefined],
    ] as const) {
      const r = await m.llamar(metodo, ruta, cuerpo, undefined, cuba);
      expect(r.estado, ruta).toBe(451);
      expect(r.datos.codigo, ruta).toBe(CODIGO_REGION_NO_DISPONIBLE);
      expect(r.res.headers.get('cache-control'), ruta).toContain('no-store');
    }
    const en = await m.llamar('POST', '/datos/cuentas/registro', REGISTRO(), undefined, cuba);
    expect(en.datos.error).toBe('Divoox is not available in your region.');
    const es = await m.llamar('POST', '/datos/cuentas/registro', REGISTRO(), undefined, {
      ...cuba,
      'x-idioma': 'es',
    });
    expect(es.datos.error).toBe('Divoox no está disponible en tu región.');
    // Nada se escribió: ninguna cuenta nueva.
    const n = await m.DB.prepare('SELECT COUNT(*) AS n FROM usuarios').first<{ n: number }>();
    expect(n?.n).toBe(0);
  });

  it('Irán, Corea del Norte y Siria también; EE. UU. y Venezuela no', async () => {
    const m = mundo({}, { host: PRODUCCION });
    for (const pais of ['IR', 'KP', 'SY']) {
      const r = await m.llamar('POST', '/datos/cuentas/registro', REGISTRO(), undefined, {
        'cf-ipcountry': pais,
      });
      expect(r.estado, pais).toBe(451);
    }
    for (const pais of ['US', 'VE', 'CO']) {
      const r = await m.llamar('POST', '/datos/cuentas/registro', REGISTRO(), undefined, {
        'cf-ipcountry': pais,
      });
      expect(r.estado, pais).not.toBe(451);
    }
  });

  it('Crimea, Sevastopol, Donetsk y Luhansk por región; el resto de Ucrania no', async () => {
    const m = mundo({}, { host: PRODUCCION });
    for (const region of ['43', '40', '14', '09']) {
      const r = await m.llamar('POST', '/datos/cuentas/registro', REGISTRO(), undefined, {
        'cf-ipcountry': 'UA',
        'cf-region-code': region,
      });
      expect(r.estado, region).toBe(451);
    }
    const kiev = await m.llamar('POST', '/datos/cuentas/registro', REGISTRO(), undefined, {
      'cf-ipcountry': 'UA',
      'cf-region-code': '30',
    });
    expect(kiev.estado).not.toBe(451);
    expect(jurisdiccionBloqueada({ pais: 'RU', region: 'Republic of Crimea' })).toBe('UA-43');
    expect(jurisdiccionBloqueada({ pais: 'UA', region: 'Luhansk Oblast' })).toBe('UA-09');
  });

  it('la web desde Cuba es la página «no disponible en tu región» (451), en inglés y en español', async () => {
    const m = mundo({}, { host: PRODUCCION });
    for (const ruta of ['/', '/app', '/app/cart', '/driver', '/panel']) {
      const r = await m.crudo(ruta, { headers: { 'cf-ipcountry': 'CU' } });
      expect(r.status, ruta).toBe(451);
      expect(r.headers.get('content-type'), ruta).toContain('text/html');
      expect(await r.text(), ruta).toContain('Divoox is not available in your region');
    }
    const es = await m.crudo('/es', { headers: { 'cf-ipcountry': 'CU' } });
    expect(await es.text()).toContain('Divoox no está disponible en tu región');
  });

  it('los avisos firmados de Stripe y la salud siguen abiertos (no son personas)', async () => {
    const m = mundo({}, { host: PRODUCCION });
    const aviso = await m.llamar('POST', '/datos/stripe/aviso', {}, undefined, {
      'cf-ipcountry': 'CU',
    });
    expect(aviso.estado).not.toBe(451);
    const version = await m.llamar('GET', '/datos/version', undefined, undefined, {
      'cf-ipcountry': 'CU',
    });
    expect(version.estado).toBe(200);
  });
});

describe('C-GEOBLOQUEO-SANCIONES · el simulador solo existe en pruebas', () => {
  it('en el sitio de pruebas la cabecera simula Cuba; en producción se ignora', async () => {
    const pruebas = mundo({}, { host: PRUEBAS });
    const sim = { [CABECERA_PAIS_SIMULADO]: 'CU', 'cf-ipcountry': 'US' };
    const r = await pruebas.llamar('POST', '/datos/cuentas/registro', REGISTRO(), undefined, sim);
    expect(r.estado).toBe(451);
    const prod = mundo({}, { host: PRODUCCION });
    const p = await prod.llamar('POST', '/datos/cuentas/registro', REGISTRO(), undefined, sim);
    expect(p.estado).not.toBe(451);
  });

  it('la cookie del simulador: se pone en pruebas, bloquea, se quita; en producción no existe', async () => {
    const pruebas = mundo({}, { host: PRUEBAS });
    const puesta = await pruebas.llamar('GET', '/datos/geobloqueo/simular?pais=CU');
    expect(puesta.estado).toBe(200);
    const cookie = puesta.res.headers.get('set-cookie') ?? '';
    expect(cookie).toContain('divoox_pais_simulado=CU');
    const conCookie = { cookie: 'divoox_pais_simulado=CU', 'cf-ipcountry': 'US' };
    const bloqueada = await pruebas.llamar(
      'GET',
      '/datos/publico',
      undefined,
      undefined,
      conCookie,
    );
    expect(bloqueada.estado).toBe(451);
    const estado = await pruebas.llamar(
      'GET',
      '/datos/geobloqueo/estado',
      undefined,
      undefined,
      conCookie,
    );
    expect(estado.datos).toMatchObject({ pais: 'CU', bloqueado: true, simulado: true });
    const quitada = await pruebas.llamar(
      'GET',
      '/datos/geobloqueo/simular?pais=',
      undefined,
      undefined,
      conCookie,
    );
    expect(quitada.res.headers.get('set-cookie')).toContain('Max-Age=0');

    const prod = mundo({}, { host: PRODUCCION });
    const noExiste = await prod.llamar('GET', '/datos/geobloqueo/simular?pais=CU');
    expect(noExiste.estado).toBe(404);
    const ignorada = await prod.llamar('GET', '/datos/publico', undefined, undefined, conCookie);
    expect(ignorada.estado).not.toBe(451);
    const real = await prod.llamar(
      'GET',
      '/datos/geobloqueo/estado',
      undefined,
      undefined,
      conCookie,
    );
    expect(real.datos).toMatchObject({
      pais: 'US',
      bloqueado: false,
      simulado: false,
      simuladorDisponible: false,
    });
  });
});

describe('C-GEOBLOQUEO-SANCIONES · la dirección', () => {
  it('reconoce Cuba por el texto y por el punto, sin tocar a los vecinos', () => {
    expect(paisDeDireccionBloqueado('Calle 23 y L, Vedado, La Habana, Cuba')).toBe('CU');
    expect(paisDeDireccionBloqueado('CU')).toBe('CU');
    expect(paisDeDireccionBloqueado('Tehran, Iran')).toBe('IR');
    expect(paisDeDireccionBloqueado('Simferopol, Crimea')).toBe('UA-43');
    expect(paisDeDireccionBloqueado('Little Havana, Miami, FL, USA')).toBeNull();
    expect(paisDeDireccionBloqueado('Calle Cuba, Caracas, Venezuela')).toBeNull();
    for (const [lat, lng] of [
      [23.1136, -82.3666], // La Habana
      [20.0247, -75.8219], // Santiago de Cuba
      [22.1498, -80.4473], // Cienfuegos
      [21.88, -82.8], // Isla de la Juventud
    ])
      expect(puntoEnCuba(lat, lng), `${lat},${lng}`).toBe(true);
    for (const [lat, lng] of [
      [25.7617, -80.1918], // Miami
      [24.5551, -81.78], // Key West
      [25.0443, -77.3504], // Nassau
      [22.18, -75.73], // Ragged Island (Bahamas)
      [17.9712, -76.7936], // Kingston
      [18.5944, -72.3074], // Puerto Príncipe
      [19.3133, -81.2546], // Islas Caimán
      [42.4806, -83.4755], // Novi, Míchigan
    ])
      expect(puntoEnCuba(lat, lng), `${lat},${lng}`).toBe(false);
  });

  afterEach(() => vi.unstubAllGlobals());

  async function pedidoListo(llamadas: string[] = [], pm = 'pm_us') {
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      llamadas.push(`${init?.method ?? 'GET'} ${url}`);
      if (/\/payment_methods\/pm_cu/.test(url))
        return new Response(JSON.stringify({ id: 'pm_cu', card: { country: 'CU' } }), {
          status: 200,
        });
      if (/\/payment_methods\/pm_fact_cu/.test(url))
        return new Response(
          JSON.stringify({
            id: 'pm_fact_cu',
            card: { country: 'US' },
            billing_details: { address: { country: 'CU' } },
          }),
          { status: 200 },
        );
      if (/\/payment_methods\//.test(url))
        return new Response(JSON.stringify({ id: pm, card: { country: 'US' } }), { status: 200 });
      return /\/(payment_intents|customers|customer_sessions)/.test(url)
        ? new Response(JSON.stringify({ id: 'pi_geo', client_secret: 'pi_geo_secret_x' }), {
            status: 200,
          })
        : new Response('{}', { status: 404 });
    });
    const m = mundo(
      { STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: SECRETO },
      { host: PRODUCCION },
    );
    const dueno = await m.cuenta('restaurante');
    const admin = await m.cuenta('admin');
    const cliente = await m.cuenta('cliente');
    const r = await m.llamar('PUT', '/datos/mi-restaurante', RESTAURANTE_BASE, dueno.token);
    const rid = r.datos.restaurante.id as string;
    await m.llamar(
      'PATCH',
      `/datos/admin/restaurantes/${rid}`,
      { estado: 'aprobado' },
      admin.token,
    );
    const plato = await m.llamar(
      'POST',
      '/datos/mi-restaurante/platos',
      { nombreEs: 'Pizza', precioCentavos: 1500 },
      dueno.token,
    );
    await m.abrir(dueno.token);
    const pedir = (extra: Record<string, unknown>) =>
      m.llamar(
        'POST',
        '/datos/pedidos',
        {
          restauranteId: rid,
          lineas: [{ platoId: plato.datos.plato.id, cantidad: 1 }],
          propinaCentavos: 200,
          direccion: '200 Calle Prueba, Miami',
          ...extra,
        },
        cliente.token,
        { 'cf-ipcountry': 'US' },
      );
    return { m, pedir };
  }

  it('desde EE. UU., una entrega en Cuba no se acepta (451); en Miami sí', async () => {
    const { pedir } = await pedidoListo();
    const habana = await pedir({ direccion: 'Calle 23, Vedado, La Habana, Cuba' });
    expect(habana.estado).toBe(451);
    expect(habana.datos.codigo).toBe('direccion_no_permitida');
    const punto = await pedir({ direccion: 'Calle 23 y L', lat: 23.1136, lng: -82.3666 });
    expect(punto.estado).toBe(451);
    const miami = await pedir({});
    expect(miami.estado).toBe(201);
  });

  it('una tarjeta o una facturación de Cuba: la autorización se anula y el pedido no se paga', async () => {
    for (const pm of ['pm_cu', 'pm_fact_cu']) {
      const llamadas: string[] = [];
      const { m, pedir } = await pedidoListo(llamadas);
      const p = await pedir({});
      expect(p.estado).toBe(201);
      const id = p.datos.pedidoId as string;
      const evento = JSON.stringify({
        id: `evt_geo_${pm}`,
        type: 'payment_intent.amount_capturable_updated',
        data: {
          object: {
            id: 'pi_geo',
            status: 'requires_capture',
            amount_capturable: p.datos.autorizado,
            payment_method: pm,
            metadata: { pedido_id: id },
          },
        },
      });
      const r = await m.llamar('POST', '/datos/stripe/aviso', JSON.parse(evento), undefined, {
        'stripe-signature': await firmar(evento),
      });
      expect(r.estado, pm).toBe(200);
      expect(r.datos.bloqueado, pm).toBe('CU');
      expect(
        llamadas.some((l) => /POST .*\/payment_intents\/pi_geo\/cancel/.test(l)),
        pm,
      ).toBe(true);
      const fila = await m.DB.prepare('SELECT estado FROM pedidos WHERE id = ?')
        .bind(id)
        .first<{ estado: string }>();
      expect(fila?.estado, pm).toBe('pago_pendiente');
    }
  });

  it('con una tarjeta de EE. UU. el mismo aviso deja el pedido pagado', async () => {
    const llamadas: string[] = [];
    const { m, pedir } = await pedidoListo(llamadas);
    const p = await pedir({});
    const id = p.datos.pedidoId as string;
    const evento = JSON.stringify({
      id: 'evt_geo_us',
      type: 'payment_intent.amount_capturable_updated',
      data: {
        object: {
          id: 'pi_geo',
          status: 'requires_capture',
          amount_capturable: p.datos.autorizado,
          payment_method: 'pm_us',
          metadata: { pedido_id: id },
        },
      },
    });
    const r = await m.llamar('POST', '/datos/stripe/aviso', JSON.parse(evento), undefined, {
      'stripe-signature': await firmar(evento),
    });
    expect(r.estado).toBe(200);
    expect(llamadas.some((l) => /\/cancel/.test(l))).toBe(false);
    const fila = await m.DB.prepare('SELECT estado FROM pedidos WHERE id = ?')
      .bind(id)
      .first<{ estado: string }>();
    expect(fila?.estado).toBe('pagado');
  });
});

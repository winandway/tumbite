import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env';
import { mundo } from './pruebas/ayuda';
import { pasaLaMadrugada } from './pruebas/madrugada';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { conductoresConAppVieja } from './appVieja';
import { usarTransporteAvisos } from './notificaciones';
import { avisarVersionNueva } from './rutas/versionesApp';
import { minimoParaPlataforma, minimosDe } from './versionApp';
import { app } from './app';

/**
 * C-VERSION-MINIMA-POR-PLATAFORMA (17 dic 2026, emergencia de Gerencia). Se exigió Driver 0.1.115 pensando
 * en Google Play y la compuerta cortó también a los iPhone (TestFlight manda «0.1.0»; no hay nada más
 * nuevo que instalar ahí y el mensaje decía «Google Play»). Ahora el mínimo va por plataforma: el de
 * Android no corta al iPhone, y un Android viejo sigue cortado.
 */
afterEach(() => vi.unstubAllGlobals());

const ORIGEN = { lat: 25.7617, lng: -80.1918 };
const IPHONE = 'repartidor/0.1.0 ios';
const ANDROID_VIEJO = 'repartidor/0.1.103 android';
const ANDROID_AL_DIA = 'repartidor/0.1.116 android';
const SIN_PLATAFORMA = 'repartidor/0.1.103';

async function escenario(extra: Record<string, unknown> = {}, critica = false) {
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('exp.host')) {
      const n = (JSON.parse(String(init?.body)) as unknown[]).length;
      return Response.json({ data: Array.from({ length: n }, () => ({ status: 'ok', id: 't' })) });
    }
    return new Response('{}', { status: 200 });
  });
  const m = mundo(extra, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  // La mínima de Configuración (la de producción del 17 dic): Google Play, 0.1.115.
  await m.llamar(
    'PUT',
    '/datos/admin/versiones-app',
    { app: 'repartidor', ultima: '0.1.116', minima: '0.1.115', critica, confirmar: true },
    admin.token,
  );
  await pasaLaMadrugada(m.DB);
  const telefono = (id: string, version: string, plataforma: string) =>
    m.DB.prepare(
      "INSERT INTO dispositivos (token, usuario_id, plataforma, activo, app, version) VALUES (?, ?, ?, 1, 'repartidor', ?)",
    )
      .bind(`ExponentPushToken[${id}-${plataforma}]`, id, plataforma, version)
      .run();
  const conectar = (token: string, cabecera: string, idioma = 'es') =>
    m.llamar(
      'POST',
      '/datos/repartidor/conectar',
      { conectado: true, lat: ORIGEN.lat, lng: ORIGEN.lng },
      token,
      { 'x-tumbite-app': cabecera, 'x-idioma': idioma },
    );
  const env = { DB: m.DB, ...m.extra } as unknown as Env;
  return { m, admin, telefono, conectar, env };
}

describe('C-VERSION-MINIMA-POR-PLATAFORMA · el mínimo de Android no corta al iPhone', () => {
  it('el mínimo que rige para cada plataforma', () => {
    const a = minimosDe('repartidor=0.1.115');
    expect(minimoParaPlataforma(a, 'repartidor', 'android')).toEqual([0, 1, 115]);
    // Una cabecera vieja que no dice plataforma se trata como hasta hoy.
    expect(minimoParaPlataforma(a, 'repartidor', null)).toEqual([0, 1, 115]);
    expect(minimoParaPlataforma(a, 'repartidor', 'ios')).toBeNull();
    expect(minimoParaPlataforma(a, 'repartidor', 'web')).toBeNull();
    // «0.2.0» para todas las apps tampoco corta al iPhone.
    expect(minimoParaPlataforma(minimosDe('0.2.0'), 'repartidor', 'ios')).toBeNull();
    const b = minimosDe('repartidor=0.1.115,repartidor@ios=0.1.70,repartidor@android=0.1.120');
    expect(minimoParaPlataforma(b, 'repartidor', 'ios')).toEqual([0, 1, 70]);
    expect(minimoParaPlataforma(b, 'repartidor', 'android')).toEqual([0, 1, 120]);
    expect(minimoParaPlataforma(b, 'repartidor', null)).toEqual([0, 1, 115]);
    expect(minimoParaPlataforma(b, 'cliente', 'ios')).toBeNull();
  });

  it('la compuerta de la variable: iPhone 0.1.0 pasa, Android viejo y cabecera sin plataforma siguen en 426', async () => {
    const env = { APP_VERSION_MINIMA: 'repartidor=0.1.115' };
    const pedir = async (c: string) =>
      (await app.request('/datos/cuentas/yo', { headers: { 'x-tumbite-app': c } }, env)).status;
    expect(await pedir(IPHONE)).not.toBe(426);
    expect(await pedir(ANDROID_VIEJO)).toBe(426);
    expect(await pedir(SIN_PLATAFORMA)).toBe(426);
    expect(await pedir(ANDROID_AL_DIA)).not.toBe(426);
    // El iPhone con su propio mínimo sí se corta (opcional).
    const conIos = { APP_VERSION_MINIMA: 'repartidor=0.1.115,repartidor@ios=0.1.70' };
    const r = await app.request(
      '/datos/cuentas/yo',
      { headers: { 'x-tumbite-app': IPHONE, 'x-idioma': 'es' } },
      conIos,
    );
    expect(r.status).toBe(426);
    const dicho = ((await r.json()) as { error: string }).error;
    expect(dicho).toContain('App Store o TestFlight');
    expect(dicho).not.toContain('Google Play');
  });

  it('conectarse: el iPhone pasa con la mínima de Configuración; el Android viejo sigue cortado', async () => {
    const { m, conectar } = await escenario();
    const c = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'carro');
    expect((await conectar(c.token, IPHONE)).estado).toBe(200);
    await m.llamar('POST', '/datos/repartidor/conectar', { conectado: false }, c.token);
    await m.DB.prepare("UPDATE historial_conexion SET en = datetime('now', '-1 day')").run();
    const viejo = await conectar(c.token, ANDROID_VIEJO);
    expect(viejo.estado).toBe(426);
    expect(JSON.stringify(viejo.datos)).toContain('Google Play');
    expect((await conectar(c.token, SIN_PLATAFORMA)).estado).toBe(426);
    expect((await conectar(c.token, ANDROID_AL_DIA)).estado).toBe(200);
  });

  it('un iPhone con su propio mínimo se corta, y el mensaje dice App Store o TestFlight, nunca Google Play', async () => {
    const { m, conectar } = await escenario({ APP_VERSION_MINIMA: 'repartidor@ios=0.1.70' });
    const c = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'carro');
    // C-ACTUALIZAR-COMO-LOS-GRANDES: se exige en la puerta, a quien viene desconectado.
    await m.llamar('POST', '/datos/repartidor/conectar', { conectado: false }, c.token);
    await m.DB.prepare("UPDATE historial_conexion SET en = datetime('now', '-1 day')").run();
    const es = await conectar(c.token, IPHONE);
    expect(es.estado).toBe(426);
    expect(JSON.stringify(es.datos)).toContain('App Store o TestFlight');
    expect(JSON.stringify(es.datos)).not.toContain('Google Play');
    const en = await conectar(c.token, IPHONE, 'en');
    expect(JSON.stringify(en.datos)).toContain('App Store or TestFlight');
    expect(JSON.stringify(en.datos)).not.toContain('Google Play');
    // Y el Android con ese ajuste solo de iPhone: la mínima de Configuración lo sigue cortando.
    await m.llamar('POST', '/datos/repartidor/conectar', { conectado: false }, c.token);
    await m.DB.prepare("UPDATE historial_conexion SET en = datetime('now', '-1 day')").run();
    expect((await conectar(c.token, ANDROID_VIEJO)).estado).toBe(426);
  });

  it('la ruta de versiones dice a cada plataforma lo que le toca', async () => {
    const { m } = await escenario();
    const leer = async (cab: Record<string, string>, q = '') =>
      (await m.llamar('GET', `/datos/version-app/repartidor${q}`, undefined, undefined, cab))
        .datos as { ultima: string | null; minima: string | null };
    // Sin plataforma (las apps de hoy) y Android: como siempre.
    expect((await leer({})).minima).toBe('0.1.115');
    expect((await leer({ 'x-tumbite-app': ANDROID_VIEJO })).minima).toBe('0.1.115');
    // El iPhone no tiene mínimo de Google Play, ni por cabecera ni por «?plataforma=».
    expect((await leer({ 'x-tumbite-app': IPHONE })).minima).toBeNull();
    expect((await leer({}, '?plataforma=ios')).minima).toBeNull();
    expect((await leer({}, '?plataforma=ios')).ultima).toBeNull();
    expect((await leer({}, '?plataforma=web')).minima).toBeNull();
  });

  it('el despacho: el teléfono iPhone no cuenta como viejo; el Android viejo sí; con uno al día no se frena', async () => {
    const { m, telefono, env } = await escenario({}, true); // crítica
    const iphone = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'carro');
    const viejo = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'carro');
    const mixto = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'carro');
    await telefono(iphone.id, '0.1.0', 'ios');
    await telefono(viejo.id, '0.1.103', 'android');
    await telefono(mixto.id, '0.1.103', 'android');
    await telefono(mixto.id, '0.1.0', 'ios');
    expect([...(await conductoresConAppVieja(m.DB, env))]).toEqual([viejo.id]);
  });

  it('el aviso «hay versión nueva» no manda a un iPhone a Google Play', async () => {
    const { m, telefono, env } = await escenario();
    const mandados: { to: string }[] = [];
    usarTransporteAvisos(async (_url, init) => {
      const lote = JSON.parse(String(init.body)) as { to: string }[];
      mandados.push(...lote);
      return new Response(JSON.stringify({ data: lote.map(() => ({ status: 'ok' })) }), {
        status: 200,
      });
    });
    const a = await conductorDeMoto(m, ORIGEN, 'US-FL-MIAMI', 'carro');
    await telefono(a.id, '0.1.0', 'ios');
    await telefono(a.id, '0.1.100', 'android');
    await avisarVersionNueva(env, m.DB);
    expect(mandados.map((x) => x.to)).toEqual([`ExponentPushToken[${a.id}-android]`]);
  });
});

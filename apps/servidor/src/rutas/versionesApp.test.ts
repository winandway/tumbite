import { afterEach, describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { usarTransporteAvisos } from '../notificaciones';
import { aprenderVersionTienda, avisarVersionNueva, versionDeLaFicha } from './versionesApp';

/**
 * C-AVISO-ACTUALIZAR (6 dic 2026): la última versión de cada app en la tienda y la mínima que sirve,
 * y el aviso al celular de cada versión nueva: una vez, solo a quien va atrás, en su idioma.
 */
type Mensaje = { to: string; title: string; body: string; data: Record<string, string> };

function expoFalso() {
  const mandados: Mensaje[] = [];
  usarTransporteAvisos(async (_url, init) => {
    const lote = JSON.parse(String(init.body)) as Mensaje[];
    mandados.push(...lote);
    return new Response(JSON.stringify({ data: lote.map(() => ({ status: 'ok' })) }), {
      status: 200,
    });
  });
  return mandados;
}

async function telefono(
  m: ReturnType<typeof mundo>,
  token: string,
  sesion: string,
  app: string,
  idioma: 'es' | 'en' = 'es',
) {
  const r = await m.llamar(
    'POST',
    '/datos/cuentas/dispositivo',
    { token, plataforma: 'android', idioma },
    sesion,
    { 'x-tumbite-app': `${app} android` },
  );
  expect(r.estado).toBe(200);
}

describe('C-AVISO-ACTUALIZAR · versiones de las apps', () => {
  afterEach(() => usarTransporteAvisos(null));

  it('sin versión puesta no hay aviso; el equipo la pone y las apps la leen sin cuenta', async () => {
    const m = mundo();
    const vacia = await m.llamar('GET', '/datos/version-app/repartidor');
    expect(vacia.estado).toBe(200);
    expect(vacia.datos).toMatchObject({ ultima: null, minima: null });
    expect(vacia.datos.tienda.android).toContain('com.windoce.tumbite.driver');

    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const cliente = await m.cuenta('cliente', 'Ana García');
    const cambio = { app: 'repartidor', ultima: '0.1.60', minima: '0.1.50' };
    expect(
      (await m.llamar('PUT', '/datos/admin/versiones-app', cambio, cliente.token)).estado,
    ).toBe(403);
    expect((await m.llamar('PUT', '/datos/admin/versiones-app', cambio, admin.token)).estado).toBe(
      200,
    );
    expect((await m.llamar('GET', '/datos/version-app/repartidor')).datos).toMatchObject({
      ultima: '0.1.60',
      minima: '0.1.50',
    });
    expect((await m.llamar('GET', '/datos/version-app/otra')).estado).toBe(404);
  });

  it('la mínima nunca pasa a la última, y la variable de siempre también cuenta', async () => {
    const m = mundo({ APP_VERSION_MINIMA: 'repartidor=0.1.55' });
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const mal = await m.llamar(
      'PUT',
      '/datos/admin/versiones-app',
      { app: 'repartidor', ultima: '0.1.50', minima: '0.1.60' },
      admin.token,
    );
    expect(mal.estado).toBe(400);
    expect(mal.datos.campo).toBe('minima');
    await m.llamar(
      'PUT',
      '/datos/admin/versiones-app',
      { app: 'repartidor', ultima: '0.1.60', minima: '0.1.50' },
      admin.token,
    );
    expect((await m.llamar('GET', '/datos/version-app/repartidor')).datos.minima).toBe('0.1.55');
  });

  it('el aviso de la versión nueva sale una vez, solo a los teléfonos de esa app que van atrás', async () => {
    const mandados = expoFalso();
    const m = mundo();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const viejo = await m.cuenta('repartidor', 'Carlos Rivera');
    const alDia = await m.cuenta('repartidor', 'Alex Turner');
    const pasajero = await m.cuenta('cliente', 'Ana García');
    await telefono(m, 'ExponentPushToken[viejo]', viejo.token, 'repartidor/0.1.47');
    await telefono(m, 'ExponentPushToken[aldia]', alDia.token, 'repartidor/0.1.60', 'en');
    await telefono(m, 'ExponentPushToken[cliente]', pasajero.token, 'cliente/0.1.10');
    await m.llamar(
      'PUT',
      '/datos/admin/versiones-app',
      { app: 'repartidor', ultima: '0.1.60', minima: null },
      admin.token,
    );

    expect(await avisarVersionNueva({} as never, m.DB)).toBe(1);
    expect(mandados).toHaveLength(1);
    expect(mandados[0]).toMatchObject({
      to: 'ExponentPushToken[viejo]',
      title: 'Hay una versión nueva de Divoox Driver',
      body: 'Hay una versión nueva de Divoox Driver. Actualiza para recibir lo último.',
      data: { tipo: 'actualizar' },
    });
    // Una sola vez por versión.
    mandados.length = 0;
    expect(await avisarVersionNueva({} as never, m.DB)).toBe(0);
    expect(mandados).toHaveLength(0);
    // La versión siguiente vuelve a avisar, en el idioma de cada teléfono.
    await m.llamar(
      'PUT',
      '/datos/admin/versiones-app',
      { app: 'repartidor', ultima: '0.1.61', minima: null },
      admin.token,
    );
    await avisarVersionNueva({} as never, m.DB);
    expect(mandados.map((x) => x.to).sort()).toEqual([
      'ExponentPushToken[aldia]',
      'ExponentPushToken[viejo]',
    ]);
    expect(mandados.find((x) => x.to === 'ExponentPushToken[aldia]')?.body).toBe(
      'There’s a new version of Divoox Driver. Update to get the latest.',
    );
  });

  it('si Expo no contesta, no se marca y la vuelta siguiente lo intenta otra vez', async () => {
    usarTransporteAvisos(async () => new Response('caído', { status: 503 }));
    const m = mundo();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const viejo = await m.cuenta('repartidor', 'Carlos Rivera');
    await telefono(m, 'ExponentPushToken[viejo]', viejo.token, 'repartidor/0.1.47');
    await m.llamar(
      'PUT',
      '/datos/admin/versiones-app',
      { app: 'repartidor', ultima: '0.1.60', minima: null },
      admin.token,
    );
    await avisarVersionNueva({} as never, m.DB);
    const mandados = expoFalso();
    expect(await avisarVersionNueva({} as never, m.DB)).toBe(1);
    expect(mandados).toHaveLength(1);
  });

  it('C-AVISO-ACTUALIZAR (14 dic): el reloj aprende de la ficha de Play la versión aprobada; solo sube', async () => {
    expect(versionDeLaFicha('x[[["0.1.102"]],y')).toBe('0.1.102');
    expect(versionDeLaFicha('<html>sin versión</html>')).toBeNull();
    const m = mundo();
    const fichas = new Map([
      ['com.windoce.tumbite.driver', 'a[[["0.1.102"]]b'],
      ['com.windoce.tumbite', 'a[[["0.1.93"]]b'],
      // Merchant: su ficha decía 0.1.0 hasta la 0.1.35 (C-VERSION-VISIBLE-EN-LA-SUBIDA).
      ['com.windoce.tumbite.restaurants', 'a[[["0.1.35"]]b'],
    ]);
    const leer = async (url: string) =>
      fichas.get(new URL(url).searchParams.get('id') ?? '') ?? null;
    expect(await aprenderVersionTienda(m.DB, leer)).toBe(3);
    expect((await m.llamar('GET', '/datos/version-app/restaurante')).datos).toMatchObject({
      ultima: '0.1.35',
    });
    expect((await m.llamar('GET', '/datos/version-app/repartidor')).datos).toMatchObject({
      ultima: '0.1.102',
    });
    expect((await m.llamar('GET', '/datos/version-app/cliente')).datos).toMatchObject({
      ultima: '0.1.93',
    });
    // Sin cambios no escribe; una ficha vieja o rota nunca la baja.
    expect(await aprenderVersionTienda(m.DB, leer)).toBe(0);
    fichas.set('com.windoce.tumbite.driver', 'a[[["0.1.99"]]b');
    expect(await aprenderVersionTienda(m.DB, leer)).toBe(0);
    expect(await aprenderVersionTienda(m.DB, async () => null)).toBe(0);
    expect((await m.llamar('GET', '/datos/version-app/repartidor')).datos).toMatchObject({
      ultima: '0.1.102',
    });
  });

  it('C-AVISO-ACTUALIZAR (14 dic): el teléfono dice su versión de verdad; «0.1.0» no recibe aviso', async () => {
    const mandados = expoFalso();
    const m = mundo();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const viejo = await m.cuenta('repartidor', 'Carlos Rivera');
    const alDia = await m.cuenta('repartidor', 'Alex Turner');
    const sinSaber = await m.cuenta('repartidor', 'Luis Pérez');
    // La cabecera dice 0.1.0 (app.json); el cuerpo, la versión de la compilación.
    for (const [token, sesion, version] of [
      ['ExponentPushToken[viejo]', viejo.token, '0.1.101'],
      ['ExponentPushToken[aldia]', alDia.token, '0.1.103'],
    ] as const)
      expect(
        (
          await m.llamar(
            'POST',
            '/datos/cuentas/dispositivo',
            { token, plataforma: 'android', idioma: 'es', version },
            sesion,
            { 'x-tumbite-app': 'repartidor/0.1.0 android' },
          )
        ).estado,
      ).toBe(200);
    await telefono(m, 'ExponentPushToken[sinsaber]', sinSaber.token, 'repartidor/0.1.0');
    await m.llamar(
      'PUT',
      '/datos/admin/versiones-app',
      { app: 'repartidor', ultima: '0.1.103', minima: null },
      admin.token,
    );
    expect(await avisarVersionNueva({} as never, m.DB)).toBe(1);
    expect(mandados.map((x) => x.to)).toEqual(['ExponentPushToken[viejo]']);
  });
});

import { afterEach, describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { usarTransporteAvisos } from '../notificaciones';
import { avisarVersionNueva } from './versionesApp';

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
});

it('un fallo parcial no marca como notificado al teléfono rechazado', async () => {
  const m = mundo();
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  for (const id of ['uno', 'dos', 'tres']) {
    const cuenta = await m.cuenta('repartidor');
    await telefono(m, 'ExponentPushToken[' + id + ']', cuenta.token, 'repartidor/0.1.47');
  }
  await m.llamar(
    'PUT',
    '/datos/admin/versiones-app',
    { app: 'repartidor', ultima: '0.1.60', minima: null },
    admin.token,
  );
  usarTransporteAvisos(async (_, init) =>
    Response.json({
      data: (JSON.parse(String(init.body)) as Mensaje[]).map((x) =>
        x.to.includes('uno')
          ? { status: 'ok', id: 'a' }
          : {
              status: 'error',
              details: {
                error: x.to.includes('dos') ? 'MessageRateExceeded' : 'DeviceNotRegistered',
              },
            },
      ),
    }),
  );
  try {
    expect(await avisarVersionNueva({ DB: m.DB } as never, m.DB)).toBe(1);
    expect(
      (await m.DB.prepare('SELECT activo,aviso_version FROM dispositivos ORDER BY token').all())
        .results,
    ).toEqual([
      { activo: 1, aviso_version: null },
      { activo: 0, aviso_version: null },
      { activo: 1, aviso_version: '0.1.60' },
    ]);
  } finally {
    usarTransporteAvisos(null);
  }
});

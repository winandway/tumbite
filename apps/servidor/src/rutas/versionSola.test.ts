import { describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import {
  TAREA_AVISO_VERSION,
  USUARIOS_PARA_VERSION_EN_TIENDA,
  subirVersionPorUso,
} from './versionesApp';
import { usarTransporteAvisos } from '../notificaciones';

/**
 * C-VERSION-SOLA (21 dic 2026): Driver 0.1.155 ya estaba en Google Play y el servidor seguía
 * diciendo «última 0.1.125», así que nadie veía el aviso ni la pantalla de actualizar. El reloj
 * sube solo la última (y en Driver la mínima) cuando la versión ya la usan varias personas.
 */
async function conductores(
  m: ReturnType<typeof mundo>,
  cuantos: number,
  version: string,
  app = 'repartidor',
) {
  for (let i = 0; i < cuantos; i++) {
    const c = await m.cuenta(app === 'repartidor' ? 'repartidor' : 'cliente');
    const r = await m.llamar(
      'POST',
      '/datos/cuentas/dispositivo',
      {
        token: `ExponentPushToken[${version.replaceAll('.', 'x')}${app}${i}]`,
        plataforma: 'android',
        idioma: 'es',
      },
      c.token,
      { 'x-tumbite-app': `${app}/${version} android` },
    );
    expect(r.estado).toBe(200);
  }
}

const leer = async (m: ReturnType<typeof mundo>, app = 'repartidor') =>
  (await m.llamar('GET', `/datos/version-app/${app}?plataforma=android`)).datos as {
    ultima: string | null;
    minima: string | null;
  };

describe('C-VERSION-SOLA · la versión de la tienda se sube sola', () => {
  it('la versión que ya usan varias personas pasa a última y mínima de Driver', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    await m.llamar(
      'PUT',
      '/datos/admin/versiones-app',
      { app: 'repartidor', ultima: '0.1.125', minima: '0.1.115' },
      admin.token,
    );
    await conductores(m, 30, '0.1.128');
    await conductores(m, USUARIOS_PARA_VERSION_EN_TIENDA, '0.1.155');
    await subirVersionPorUso(m.DB);
    expect(await leer(m)).toMatchObject({ ultima: '0.1.155', minima: '0.1.155' });
  });

  it('con menos personas no cuenta (una prueba nuestra no obliga a nadie)', async () => {
    const m = mundo();
    await conductores(m, USUARIOS_PARA_VERSION_EN_TIENDA - 1, '0.1.160');
    await conductores(m, 8, '0.1.151');
    await subirVersionPorUso(m.DB);
    expect(await leer(m)).toMatchObject({ ultima: '0.1.151', minima: '0.1.151' });
  });

  it('nunca baja una versión puesta a mano', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    await m.llamar(
      'PUT',
      '/datos/admin/versiones-app',
      { app: 'repartidor', ultima: '0.1.160', minima: '0.1.150' },
      admin.token,
    );
    await conductores(m, 9, '0.1.155');
    expect(await subirVersionPorUso(m.DB)).toEqual([]);
    expect(await leer(m)).toMatchObject({ ultima: '0.1.160', minima: '0.1.150' });
  });

  // Richard (21 dic 2026): «tan pronto esté la aplicación disponible, ya la comiencen a descargar».
  it('con tres conductores ya la obliga; con dos (pueden ser nuestros celulares de prueba) no', async () => {
    expect(USUARIOS_PARA_VERSION_EN_TIENDA).toBe(3);
    const dos = mundo();
    await conductores(dos, 2, '0.1.160');
    await subirVersionPorUso(dos.DB);
    expect((await leer(dos))?.minima ?? null).not.toBe('0.1.160');
    const tres = mundo();
    await conductores(tres, 3, '0.1.160');
    await subirVersionPorUso(tres.DB);
    expect(await leer(tres)).toMatchObject({ ultima: '0.1.160', minima: '0.1.160' });
  });

  it('en Divoox sube la última pero no obliga (no sabe esperar un pedido en curso)', async () => {
    const m = mundo();
    await conductores(m, 6, '0.1.102', 'cliente');
    await subirVersionPorUso(m.DB);
    expect(await leer(m, 'cliente')).toMatchObject({ ultima: '0.1.102', minima: null });
  });

  it('la tarea del reloj la sube antes de avisar a los celulares', async () => {
    usarTransporteAvisos(async (_u, init) =>
      Response.json({
        data: (JSON.parse(String(init.body)) as unknown[]).map(() => ({ status: 'ok' })),
      }),
    );
    try {
      const m = mundo();
      await conductores(m, 6, '0.1.155');
      await conductores(m, 2, '0.1.128');
      expect(await TAREA_AVISO_VERSION.correr({} as never, m.DB)).toBe(2);
      expect(await leer(m)).toMatchObject({ ultima: '0.1.155', minima: '0.1.155' });
    } finally {
      usarTransporteAvisos(null);
    }
  });
});

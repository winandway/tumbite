import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  APPS_ENLACES,
  appDeRuta,
  asociacionAndroid,
  asociacionApple,
  configNativaEnlaces,
  filtrosAndroid,
  rutaInternaDeEnlace,
} from './enlacesApp';

// C-ENLACES-ABREN-APP: cada enlace de los mensajes abre su app, en su pantalla.
describe('enlaces que abren la app', () => {
  it('cada enlace de los mensajes es de su app', () => {
    expect(appDeRuta('/app/order/abc123')).toBe('cliente');
    expect(appDeRuta('/app')).toBe('cliente');
    expect(appDeRuta('/order-status/EJEMPLO01EJEMPLO01EJEMPLO01EJEMPLO01EJEMPLO')).toBe('cliente');
    expect(appDeRuta('/ride/EJEMPLO01')).toBe('cliente');
    expect(appDeRuta('/driver-trip/EJEMPLO01')).toBe('cliente');
    expect(appDeRuta('/track/EJEMPLO01')).toBe('cliente');
    expect(appDeRuta('/driver')).toBe('repartidor');
    expect(appDeRuta('/driver/join/EJEMPLO01')).toBe('repartidor');
    expect(appDeRuta('/driver/fleet/EJEMPLO01')).toBe('repartidor');
    expect(appDeRuta('/driver/lead/EJEMPLO01')).toBe('repartidor');
    expect(appDeRuta('/join/EJEMPLO01')).toBe('repartidor');
    expect(appDeRuta('/restaurant/')).toBe('restaurante');
  });

  it('el panel, Docs, la portada y los archivos nunca abren una app', () => {
    for (const r of [
      '/',
      '/panel',
      '/panel/orders',
      '/docs/drivers/verify',
      '/es/docs',
      '/apple-touch-icon.png',
      '/application',
      '/driverx',
      '/t/EJEMPLO01',
      '/datos/salud',
    ])
      expect(appDeRuta(r)).toBeNull();
  });

  it('ninguna ruta la reclaman dos apps', () => {
    const apple = asociacionApple().applinks.details;
    expect(apple.map((d) => d.appIDs[0])).toEqual([
      '7KM9P6R682.com.windoce.tumbite',
      '7KM9P6R682.com.windoce.tumbite.driver',
      '7KM9P6R682.com.windoce.tumbite.restaurants',
    ]);
    // «/driver*» se tragaría «/driver-trip/»: los patrones de Apple son exactos o con «/…/*».
    for (const d of apple)
      for (const c of d.components) {
        const patron = c['/'];
        const base = patron.endsWith('/*') ? patron.slice(0, -2) : patron;
        expect(base.startsWith('/') && !base.slice(1).includes('/') && !base.includes('*')).toBe(
          true,
        );
      }
  });

  it('Android: cada app con sus huellas de Google Play y filtros verificados', () => {
    const a = asociacionAndroid();
    expect(a).toHaveLength(3);
    for (const x of a) {
      expect(x.relation).toEqual(['delegate_permission/common.handle_all_urls']);
      expect(x.target.sha256_cert_fingerprints.length).toBeGreaterThan(0);
      for (const h of x.target.sha256_cert_fingerprints) {
        const partes = h.split(':');
        expect(partes).toHaveLength(32);
        for (const p of partes) expect(/^[0-9A-F]{2}$/.test(p)).toBe(true);
      }
    }
    const f = filtrosAndroid('cliente')[0]!;
    expect(f.autoVerify).toBe(true);
    expect(f.data).toContainEqual({ scheme: 'https', host: 'divoox.com', pathPrefix: '/app/' });
    expect(Object.keys(APPS_ENLACES)).toEqual(['cliente', 'repartidor', 'restaurante']);
  });

  it('la app entra a la pantalla exacta', () => {
    expect(rutaInternaDeEnlace('cliente', 'https://divoox.com/app/order/abc123')).toBe(
      '/order/abc123',
    );
    expect(rutaInternaDeEnlace('cliente', 'https://divoox.com/app/')).toBe('/');
    expect(rutaInternaDeEnlace('cliente', 'https://divoox.com/ride/EJEMPLO01?x=1')).toBe(
      '/pagina?ruta=%2Fride%2FEJEMPLO01%3Fx%3D1',
    );
    expect(rutaInternaDeEnlace('repartidor', 'https://divoox.com/driver/lead/EJEMPLO01')).toBe('/');
    expect(
      rutaInternaDeEnlace('repartidor', 'https://divoox.com/driver/?invitacion=EJEMPLO01'),
    ).toBe('/?invitacion=EJEMPLO01');
    expect(rutaInternaDeEnlace('restaurante', 'https://divoox.com/restaurant/')).toBe('/');
    // Lo que no es de esta app, o el esquema propio, sigue igual.
    expect(rutaInternaDeEnlace('cliente', 'tumbite-cliente://order/5')).toBe(
      'tumbite-cliente://order/5',
    );
    expect(rutaInternaDeEnlace('cliente', '/order/5')).toBe('/order/5');
  });

  it('el archivo que leen las apps está al día (npx tsx scripts/generar-enlaces-apps.mts)', () => {
    const archivo = JSON.parse(
      readFileSync(new URL('../enlaces-apps.json', import.meta.url), 'utf8'),
    ) as unknown;
    expect(archivo).toEqual(configNativaEnlaces());
  });
});

describe('C-ENLACE-MI-EQUIPO · el enlace directo a «Mi equipo» del Gerente', () => {
  it('divoox.com/driver/equipo (y /driver/team) abren «Mi equipo»; lo demás no', async () => {
    const { pantallaDeEnlaceDriver } = await import('./enlacesApp');
    expect(pantallaDeEnlaceDriver('https://divoox.com/driver/equipo')).toBe('miEquipo');
    expect(pantallaDeEnlaceDriver('https://divoox.com/driver/equipo/')).toBe('miEquipo');
    expect(pantallaDeEnlaceDriver('https://staging.tumbite.com/driver/team?x=1')).toBe('miEquipo');
    expect(pantallaDeEnlaceDriver('http://localhost:8081/driver/equipo')).toBe('miEquipo');
    expect(pantallaDeEnlaceDriver('https://divoox.com/driver')).toBeNull();
    expect(pantallaDeEnlaceDriver('https://divoox.com/driver/join/ABC')).toBeNull();
    expect(pantallaDeEnlaceDriver('tumbite-repartidor://')).toBeNull();
    expect(pantallaDeEnlaceDriver(null)).toBeNull();
  });
  it('el enlace es de Driver: abre la app instalada', () => {
    expect(appDeRuta('/driver/equipo')).toBe('repartidor');
  });
});

describe('C-ENLACE-MI-EQUIPO · la web y la pantalla', () => {
  const raiz = `${import.meta.dirname}/../../../apps/repartidor/src`;
  it('la web tiene su página (misma pantalla de Driver) y Inicio abre «Mi equipo» con el enlace', () => {
    for (const n of ['equipo', 'team'])
      expect(readFileSync(`${raiz}/app/${n}.tsx`, 'utf8')).toContain(
        "export { default } from './index';",
      );
    const inicio = readFileSync(`${raiz}/Inicio.tsx`, 'utf8');
    expect(inicio).toContain("pantallaDeEnlaceDriver(enlaceEntrante) === 'miEquipo'");
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { DESDE_OBLIGATORIO, esHostDeProduccion, esInstaladorViejo } from './instaladorViejo';
import { esVersionViejaDriver } from './sinConductoresCerca';

/**
 * C-INSTALADOR-VIEJO (6 dic 2026, Gerencia) — todos los países. El instalador directo de Driver del
 * 16 nov («0.1.0», sin número de tienda) casi nunca recibe avisos. Paso 1: al conectarse se le pide
 * actualizar desde Google Play y sigue trabajando. Paso 2: desde el 10 dic a las 6:00 de Venezuela,
 * en producción, no trabaja hasta actualizar. Las versiones de tienda y la web no se tocan.
 */
const VIEJO = { 'x-tumbite-app': 'repartidor/0.1.0', 'x-idioma': 'es' };
const TIENDA = { 'x-tumbite-app': 'repartidor/0.1.88', 'x-idioma': 'es' };

async function conectar(m: ReturnType<typeof mundo>, token: string, cab: Record<string, string>) {
  return m.llamar(
    'POST',
    '/datos/repartidor/conectar',
    { conectado: true, lat: 42.48, lng: -83.47 },
    token,
    cab,
  );
}

describe('C-INSTALADOR-VIEJO', () => {
  afterEach(() => vi.useRealTimers());

  // C-COMPUERTA-SOLO-ANDROID (11 dic 2026, emergencia): la web de Driver se arma con la versión de
  // app.json («0.1.0», sin número de tienda) y mandaba «repartidor/0.1.0 web». Desde el 10 dic la
  // compuerta la frenaba y nadie podía crear su cuenta de conductor desde la página (los de iPhone
  // no tienen otra vía). La compuerta es solo para el instalador Android viejo.
  it('C-COMPUERTA-SOLO-ANDROID: la web y el iPhone nunca son el instalador viejo', () => {
    expect(esInstaladorViejo('repartidor/0.1.0 web')).toBe(false);
    expect(esInstaladorViejo('repartidor/0.1.0 ios')).toBe(false);
    expect(esInstaladorViejo('repartidor/0.0.0 web')).toBe(false);
    // El instalador del 16 nov no decía plataforma; uno Android sin número sí se frena.
    expect(esInstaladorViejo('repartidor/0.1.0')).toBe(true);
    expect(esInstaladorViejo('repartidor/0.1.0 android')).toBe(true);
    // El aviso por SMS de «actualiza desde Google Play» tampoco va a quien entró por la web o iPhone.
    expect(esVersionViejaDriver('0.1.0', 'web (iphone)')).toBe(false);
    expect(esVersionViejaDriver('0.1.0', 'web')).toBe(false);
    expect(esVersionViejaDriver('0.1.0', 'ios')).toBe(false);
    expect(esVersionViejaDriver('0.1.0', 'android')).toBe(true);
    expect(esVersionViejaDriver('0.1.0', null)).toBe(true);
  });

  it('C-COMPUERTA-SOLO-ANDROID: en producción, desde la fecha, la web de Driver registra y trabaja', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(Date.parse(DESDE_OBLIGATORIO) + 60_000));
    const m = mundo({}, { host: 'divoox.com' });
    for (const app of ['repartidor/0.1.0 web', 'repartidor/0.1.0 ios']) {
      const cab = { 'x-tumbite-app': app, 'x-idioma': 'es' };
      const zonas = await m.llamar('GET', '/datos/zonas', undefined, undefined, cab);
      expect(zonas.estado).not.toBe(426);
      const rep = await m.cuenta('repartidor', `Soporte Conductor ${app.split(' ')[1]}`);
      const r = await conectar(m, rep.token, cab);
      expect(r.estado).toBe(200);
      expect(String(r.datos.avisoComida ?? '')).not.toMatch(/Google Play/);
    }
  });

  it('solo el instalador sin número de tienda es «viejo»; producción es divoox.com y tumbite.com', () => {
    expect(esInstaladorViejo('repartidor/0.1.0')).toBe(true);
    expect(esInstaladorViejo('repartidor/0.1.88')).toBe(false);
    expect(esInstaladorViejo('repartidor/0.1.1')).toBe(false);
    expect(esInstaladorViejo('cliente/0.1.0')).toBe(false);
    expect(esInstaladorViejo(undefined)).toBe(false);
    expect(esHostDeProduccion('divoox.com')).toBe(true);
    expect(esHostDeProduccion('www.divoox.com')).toBe(true);
    expect(esHostDeProduccion('tumbite.com')).toBe(true);
    expect(esHostDeProduccion('staging.tumbite.com')).toBe(false);
    expect(esHostDeProduccion('divoox-preview-x.windoce1.workers.dev')).toBe(false);
  });

  it('paso 1: al conectarse, el instalador viejo recibe el aviso de Google Play y queda conectado', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-07T12:00:00Z'));
    const m = mundo({}, { host: 'divoox.com' });
    const rep = await m.cuenta('repartidor', 'Soporte Conductor Viejo');
    const r = await conectar(m, rep.token, VIEJO);
    expect(r.estado).toBe(200);
    expect(r.datos.conectado).toBe(true);
    expect(r.datos.avisoComida).toMatch(/^Hay una versión nueva de Divoox Driver/);
    expect(r.datos.avisoComida).toMatch(/Google Play/);

    const nuevo = await m.cuenta('repartidor', 'Soporte Conductor Nuevo');
    const n = await conectar(m, nuevo.token, TIENDA);
    expect(n.estado).toBe(200);
    expect(String(n.datos.avisoComida ?? '')).not.toMatch(/Google Play/);
  });

  it('paso 2: desde el 10 dic a las 6:00 de Venezuela, en producción, el instalador viejo no trabaja', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(Date.parse(DESDE_OBLIGATORIO) + 60_000));
    const m = mundo({}, { host: 'divoox.com' });
    const rep = await m.cuenta('repartidor', 'Soporte Conductor Viejo');
    const r = await conectar(m, rep.token, VIEJO);
    expect(r.estado).toBe(426);
    expect(r.datos.actualizar).toBe(true);
    expect(r.datos.error).toMatch(/Instala la nueva desde Google Play/);
    // La versión de la tienda sigue igual.
    expect((await conectar(m, rep.token, TIENDA)).estado).toBe(200);

    // El sitio de pruebas no se toca.
    const s = mundo({}, { host: 'staging.tumbite.com' });
    const p = await s.cuenta('repartidor', 'Soporte Conductor Pruebas');
    expect((await conectar(s, p.token, VIEJO)).estado).toBe(200);
  });

  it('antes de la fecha la compuerta no frena a nadie', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(Date.parse(DESDE_OBLIGATORIO) - 60_000));
    const m = mundo({}, { host: 'divoox.com' });
    const rep = await m.cuenta('repartidor', 'Soporte Conductor Viejo');
    expect((await conectar(m, rep.token, VIEJO)).estado).toBe(200);
  });
});

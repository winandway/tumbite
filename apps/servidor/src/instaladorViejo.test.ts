import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { DESDE_OBLIGATORIO, esHostDeProduccion, esInstaladorViejo } from './instaladorViejo';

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

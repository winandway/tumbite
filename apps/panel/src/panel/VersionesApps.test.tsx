import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { VersionesApps } from './VersionesApps';
import { PermisosContexto } from './permisosPanel';

/**
 * C-ACTUALIZAR-COMO-LOS-GRANDES en el panel: antes de guardar una mínima se ve a cuántos teléfonos y a
 * cuántos conductores conectados toca, y se confirma con ese número delante.
 */
const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });
afterEach(() => vi.unstubAllGlobals());

const DRIVER = {
  app: 'repartidor',
  nombre: 'Divoox Driver',
  ultima: '0.1.197',
  minima: '0.1.150' as string | null,
  actualizado: null,
  critica: null as string | null,
  telefonos: [
    { plataforma: 'android', version: '0.1.197', cuantos: 40 },
    { plataforma: 'android', version: '0.1.188', cuantos: 60 },
    { plataforma: 'ios', version: '0.1.90', cuantos: 5 },
  ],
  conectados: [
    { version: '0.1.197', cuantos: 9 },
    { version: '0.1.188', cuantos: 13 },
  ],
};

function montar(cambios: Partial<typeof DRIVER> = {}, rechazo = false) {
  const envios: { url: string; cuerpo: Record<string, unknown> }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (init?.method && init.method !== 'GET') {
      envios.push({ url: String(url), cuerpo: JSON.parse(String(init.body)) });
      if (rechazo && !envios.at(-1)?.cuerpo.confirmar)
        return json({ error: 'Confirma', campo: 'minima', codigo: 'confirmar_minima' }, 409);
      return json({ ok: true });
    }
    return json({ apps: [{ ...DRIVER, ...cambios }] });
  });
  render(
    <PermisosContexto.Provider
      value={{ acceso: null, cargando: false, puedeVer: () => true, recargar: () => undefined }}
    >
      <VersionesApps idioma="es" />
    </PermisosContexto.Provider>,
  );
  return envios;
}
const id = (x: string) => `version-repartidor-${x}`;
const escribirMinima = async (v: string) => {
  const caja = await screen.findByTestId(id('minima'));
  await userEvent.clear(caja);
  if (v) await userEvent.type(caja, v);
};

describe('C-ACTUALIZAR-COMO-LOS-GRANDES: «Versiones de las apps»', () => {
  it('dice cuántos teléfonos hay en cada versión y cuántos conectados quedan por debajo', async () => {
    montar();
    const uso = await screen.findByTestId(id('uso'));
    expect(uso.textContent).toContain('0.1.188');
    expect(uso.textContent).toContain('60');
    expect(uso.textContent).toContain('iPhone');
    await escribirMinima('0.1.197');
    expect(screen.getByTestId(id('por-debajo')).textContent).toMatch(/13 de 22/);
    await escribirMinima('0.1.188');
    expect(screen.getByTestId(id('por-debajo')).textContent).toMatch(/0 de 22/);
  });

  it('una mínima de rutina no se guarda hasta confirmar con el número a la vista', async () => {
    const envios = montar();
    await escribirMinima('0.1.197');
    await userEvent.click(screen.getByTestId(id('guardar')));
    const caja = await screen.findByTestId(id('confirmar'));
    expect(caja.textContent).toMatch(/13 conductores conectados/);
    expect(caja.textContent).toMatch(/siguen recibiendo/);
    expect(envios).toEqual([]);
    await userEvent.click(screen.getByTestId(id('confirmar-no')));
    expect(screen.queryByTestId(id('confirmar'))).toBeNull();
    expect(envios).toEqual([]);
    await userEvent.click(screen.getByTestId(id('guardar')));
    await userEvent.click(await screen.findByTestId(id('confirmar-si')));
    expect(envios[0]?.cuerpo).toEqual({
      app: 'repartidor',
      ultima: '0.1.197',
      minima: '0.1.197',
      critica: false,
      confirmar: true,
    });
  });

  it('la crítica avisa que esos conductores dejan de recibir ofertas', async () => {
    const envios = montar();
    await escribirMinima('0.1.197');
    await userEvent.click(screen.getByTestId(id('critica')));
    await userEvent.click(screen.getByTestId(id('guardar')));
    const caja = await screen.findByTestId(id('confirmar'));
    expect(caja.textContent).toMatch(/dejan de recibir ofertas/);
    await userEvent.click(screen.getByTestId(id('confirmar-si')));
    expect(envios[0]?.cuerpo).toMatchObject({ critica: true, confirmar: true });
  });

  it('con una crítica puesta, la casilla no viene marcada: subir la mínima es rutina', async () => {
    const envios = montar({ critica: '0.1.150' }); // la crítica es la mínima vigente
    const casilla = async () => (await screen.findByTestId(id('critica'))) as HTMLInputElement;
    expect((await casilla()).checked).toBe(false);
    await escribirMinima('0.1.197');
    await userEvent.click(screen.getByTestId(id('guardar')));
    const caja = await screen.findByTestId(id('confirmar'));
    expect(caja.textContent).toMatch(/siguen recibiendo/);
    await userEvent.click(screen.getByTestId(id('confirmar-si')));
    expect(envios[0]?.cuerpo).toMatchObject({ minima: '0.1.197', critica: false });
  });

  it('después de guardar una crítica la casilla se desmarca, y marcarla otra vez vuelve a confirmar', async () => {
    const envios = montar({ critica: '0.1.150' });
    const casilla = async () => (await screen.findByTestId(id('critica'))) as HTMLInputElement;
    await userEvent.click(await casilla()); // misma mínima, marcada a propósito
    await userEvent.click(screen.getByTestId(id('guardar')));
    expect(envios).toEqual([]);
    await userEvent.click(await screen.findByTestId(id('confirmar-si')));
    expect(envios[0]?.cuerpo).toMatchObject({ critica: true, confirmar: true });
    expect((await casilla()).checked).toBe(false);
  });

  it.each([
    ['', null],
    ['0.1.120', '0.1.120'],
  ])(
    'una mínima que quita la crítica puesta (%s) pide confirmar que se quita',
    async (v, minima) => {
      const envios = montar({ critica: '0.1.150' });
      await escribirMinima(v);
      await userEvent.click(screen.getByTestId(id('guardar')));
      const caja = await screen.findByTestId(id('confirmar'));
      expect(caja.textContent).toMatch(/Se quita la crítica de la 0\.1\.150/);
      expect(envios).toEqual([]);
      await userEvent.click(screen.getByTestId(id('confirmar-si')));
      expect(envios[0]?.cuerpo).toMatchObject({ minima, critica: false, confirmar: true });
    },
  );

  it('cambiar algo con la confirmación abierta la cierra: se confirma lo que se ve', async () => {
    const envios = montar();
    await escribirMinima('0.1.197');
    await userEvent.click(screen.getByTestId(id('guardar')));
    await screen.findByTestId(id('confirmar'));
    await userEvent.click(screen.getByTestId(id('critica')));
    expect(screen.queryByTestId(id('confirmar'))).toBeNull();
    expect(envios).toEqual([]);
  });

  it('poner solo la última no pide confirmar; si el servidor lo pide, se muestra', async () => {
    const envios = montar();
    await userEvent.click(await screen.findByTestId(id('guardar')));
    expect(envios[0]?.cuerpo).toMatchObject({ minima: '0.1.150', confirmar: false });
    expect(screen.queryByTestId(id('confirmar'))).toBeNull();
  });

  it('el 409 del servidor abre la confirmación en vez de un error suelto', async () => {
    montar({}, true);
    await userEvent.click(await screen.findByTestId(id('guardar')));
    expect(await screen.findByTestId(id('confirmar'))).toBeTruthy();
  });

  it('una crítica vigente más vieja se ve y se quita sin cambiar versiones', async () => {
    const envios = montar({ critica: '0.1.120' });
    await userEvent.click(await screen.findByTestId(id('quitar-critica')));
    expect(envios[0]?.url).toContain('/datos/admin/versiones-app/quitar-critica');
    expect(envios[0]?.cuerpo).toEqual({ app: 'repartidor' });
  });
});

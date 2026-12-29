import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Agente } from './Agente';

function abrir(
  permiso: boolean,
  conSesion = true,
  operador = true,
  revocado = false,
  alcanceEquipo = 'equipo-1',
  id = 'VE-001',
  moto = 150,
) {
  const llamadas: { ruta: string; cuerpo: unknown }[] = [];
  const zona = {
    zona: { id, nombre: 'Ciudad de prueba', moneda: 'USD' },
    salida: { nombre: 'Centro' },
    sectores: [
      { lugar: 'Sector norte', moto: 150, carro: null },
      { lugar: 'Sector sur', moto, carro: 300 },
    ],
    propuestas: [],
  };
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const ruta = String(url).replace(/^https?:\/\/[^/]+/, '');
    llamadas.push({ ruta, cuerpo: init?.body ? JSON.parse(String(init.body)) : null });
    if (ruta === '/datos/agent/login/phone') return Response.json({ pidePin: false });
    if (ruta === '/datos/agent/verify') {
      conSesion = true;
      return Response.json({ ok: true });
    }
    if (ruta === '/datos/agent/me')
      return conSesion
        ? Response.json({
            agente: {
              fondo: 0,
              deuda: 0,
              pagadoHoy: 0,
              vendidoHoy: 0,
              topePago: 0,
              topeDia: 0,
              topeVenta: 0,
              ventaMinima: 0,
              topeDeuda: 0,
              nombre: 'Operaciones',
              moneda: 'USD',
              zona: zona.zona.id,
              alcanceEquipo,
              operaciones: operador
                ? { efectivoEnMano: 0, gerente: 'Zona', tuParte: { moneda: 'USD', monto: 0 } }
                : null,
              permisos: { 'tabulador.zona': permiso },
            },
          })
        : Response.json({ error: 'Entrar' }, { status: 401 });
    if (ruta === '/datos/agent/tabulador') return Response.json({ zonas: [zona] });
    if (ruta === '/datos/agent/tabulador/propuestas')
      return revocado
        ? Response.json({ error: 'Acceso revocado' }, { status: 403 })
        : Response.json({ propuesta: { estado: 'pendiente' } });
    return Response.json({ error: 'Sin datos' }, { status: 404 });
  });
  history.replaceState(
    null,
    '',
    '/es/gerente?vista=precios&zona=otra#importar=W3sibHVnYXIiOiJYIiwibW90byI6MzAwfV0=&auto=1',
  );
  render(<Agente ruta="/es/gerente" idioma="es" />);
  return llamadas;
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  history.replaceState(null, '', '/');
});
describe('Tabulador de operaciones', () => {
  it.each([
    [false, true],
    [true, false],
  ])('deniega el enlace con permiso %s y operador %s', async (permiso, op) => {
    const llamadas = abrir(permiso, true, op);
    expect(await screen.findByText(/Esta cuenta no tiene acceso a los precios/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Precios' })).toBeNull();
    expect(llamadas.some((l) => l.ruta.includes('tabulador'))).toBe(false);
  });
  it('rechaza importes inválidos y cierra el editor al perder el permiso', async () => {
    const llamadas = abrir(true, true, true, true);
    await userEvent.selectOptions(
      await screen.findByRole('combobox', { name: 'Sector' }),
      'Sector norte',
    );
    const precio = screen.getByLabelText(/Precio \(USD\)/);
    for (const valor of ['0', '1.50', '4.555', '2e2']) {
      fireEvent.change(precio, { target: { value: valor } });
      await userEvent.click(screen.getByRole('button', { name: 'Guardar precio' }));
      expect(await screen.findByText(/Escribe un precio positivo/)).toBeVisible();
    }
    expect(llamadas.some((l) => l.ruta.endsWith('/propuestas'))).toBe(false);
    fireEvent.change(precio, { target: { value: '2,60' } });
    await userEvent.click(screen.getByRole('button', { name: 'Guardar precio' }));
    expect(await screen.findByText('Acceso revocado')).toBeVisible();
    expect(screen.queryByRole('combobox', { name: 'Sector' })).toBeNull();
  });
  it('aísla el borrador por sesión, zona, sector y servicio, y lo limpia tras guardar', async () => {
    const precio = () => screen.getByLabelText(/Precio \(USD\)/);
    async function sur() {
      await userEvent.selectOptions(
        await screen.findByRole('combobox', { name: 'Sector' }),
        'Sector sur',
      );
    }
    const intentos = abrir(true);
    await sur();
    await userEvent.type(precio(), '2,75');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Servicio' }), 'carro');
    expect(precio()).toHaveValue('');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sector' }), 'Sector norte');
    expect(precio()).toHaveValue('');
    await sur();
    expect(await screen.findByDisplayValue('2,75')).toBeVisible();
    expect(intentos.some((l) => l.ruta.endsWith('/propuestas'))).toBe(false);
    for (const [sesion, zona] of [
      ['equipo-2', 'VE-001'],
      ['equipo-1', 'VE-002'],
    ] as const) {
      cleanup();
      abrir(true, true, true, false, sesion, zona);
      await sur();
      expect(precio()).toHaveValue('');
    }
    cleanup();
    abrir(true);
    await sur();
    expect(await screen.findByDisplayValue('2,75')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Guardar precio' }));
    await screen.findByTestId('tabulador-aviso');
    cleanup();
    abrir(true);
    await sur();
    expect(precio()).toHaveValue('');
  });
  it('no recupera un borrador si cambia el precio vigente', async () => {
    abrir(true);
    await userEvent.selectOptions(
      await screen.findByRole('combobox', { name: 'Sector' }),
      'Sector sur',
    );
    await userEvent.type(screen.getByLabelText(/Precio \(USD\)/), '2,75');
    cleanup();
    abrir(true, true, true, false, 'equipo-1', 'VE-001', 200);
    await userEvent.selectOptions(
      await screen.findByRole('combobox', { name: 'Sector' }),
      'Sector sur',
    );
    expect(screen.getByLabelText(/Precio \(USD\)/)).toHaveValue('');
  });
  it('vuelve a precios tras iniciar sesión y solo envía la zona del servidor', async () => {
    const llamadas = abrir(true, false);
    await userEvent.type(await screen.findByLabelText('Tu número de celular'), '00000000000');
    await userEvent.click(screen.getByRole('button', { name: 'Recibir mi código' }));
    const codigo = await screen.findByTestId('agente-codigo');
    fireEvent.change(codigo.querySelector('input')!, { target: { value: '123456' } });
    fireEvent.submit(codigo.querySelector('form')!);
    expect(await screen.findByText('Ciudad de prueba')).toBeVisible();
    expect(screen.queryByText('Tarifas especiales')).toBeNull();
    expect(screen.queryByTestId('tabulador-importar')).toBeNull();
    expect(llamadas.filter((l) => l.ruta.includes('tabulador')).map((l) => l.ruta)).toEqual([
      '/datos/agent/tabulador',
    ]);
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Sector' }), 'Sector norte');
    expect(screen.queryByRole('option', { name: 'Carro' })).toBeNull();
    await userEvent.type(screen.getByLabelText(/Precio \(USD\)/), '2,50');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar precio' }));
    expect(await screen.findByTestId('tabulador-aviso')).toBeVisible();
    expect(
      llamadas.find((l) => l.ruta === '/datos/agent/tabulador/propuestas')?.cuerpo,
    ).toMatchObject({ zona: 'VE-001', lugar: 'Sector norte', precio: 250, servicio: 'moto' });
    expect(llamadas.some((l) => l.ruta.includes('/gerente-zona/'))).toBe(false);
  });
});

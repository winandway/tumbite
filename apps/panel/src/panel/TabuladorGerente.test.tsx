import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TabuladorGerente, leerImportacion } from './TabuladorGerente';
import { TabuladorPropuestas } from './TabuladorPropuestas';
import { PermisosContexto } from './permisosPanel';

/**
 * C-TABULADOR-SERVIDOR (2 dic 2026, Richard) — todos los países. El Gerente guarda los precios de su zona
 * en Divoox (nunca solo en el celular), lo que trae de la página de referencia se manda con un toque, y
 * el superadmin aprueba, no aprueba o deshace con un toque.
 */
const ZONA = {
  zona: { id: 'VE-BOL-GUAYANA', nombre: 'Puerto Ordaz y San Félix', moneda: 'USD' },
  salida: { nombre: 'Alta Vista' },
  sectores: [{ lugar: 'Castillito', grupo: 'Zona 1', moto: 200, carro: 400, revisar: false }],
  propuestas: [
    {
      id: 'p1',
      servicio: 'moto',
      lugar: 'Castillito',
      precio: 200,
      moneda: 'USD',
      estado: 'aplicada',
      calculado: 250,
      creadaEn: '2026-12-02 10:00:00',
    },
  ],
};

function servidor(zonas: unknown[] = [ZONA], propuestas: unknown[] = []) {
  const llamadas: { url: string; metodo: string; cuerpo: unknown }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const u = String(url);
    const metodo = init?.method ?? 'GET';
    llamadas.push({ url: u, metodo, cuerpo: init?.body ? JSON.parse(String(init.body)) : null });
    if (u.includes('/datos/gerente-zona/tabulador/propuestas'))
      return new Response(JSON.stringify({ propuesta: { estado: 'aplicada' } }), { status: 201 });
    if (u.includes('/datos/gerente-zona/tabulador')) return new Response(JSON.stringify({ zonas }));
    if (u.includes('/datos/lugares/sugerencias'))
      return new Response(
        JSON.stringify({
          sugerencias: [{ id: 'lugar-1', principal: 'Castillito', texto: 'Castillito' }],
        }),
      );
    if (u.includes('/datos/lugares/punto/'))
      return new Response(
        JSON.stringify({ punto: { lat: 8.29, lng: -62.74 }, direccion: 'Castillito' }),
      );
    if (u.includes('/aprobar-todas'))
      return new Response(
        JSON.stringify({
          zona: { id: 'VE-BOL-GUAYANA', nombre: 'Puerto Ordaz y San Félix', moneda: 'USD' },
          aplicado: Boolean(JSON.parse(String(init?.body ?? '{}')).confirmar),
          aplicables: 1,
          sinPunto: 1,
          cambios: [
            {
              id: 'a',
              lugar: 'Unare',
              servicio: 'carro',
              aplicable: true,
              antes: 350,
              despues: 250,
            },
            { id: 'b', lugar: 'UD-145', servicio: 'moto', aplicable: false },
          ],
        }),
      );
    if (u.includes('/datos/admin/tabulador/propuestas/'))
      return new Response(JSON.stringify({ propuesta: {} }));
    if (u.includes('/datos/admin/tabulador')) return new Response(JSON.stringify({ propuestas }));
    return new Response(JSON.stringify({}));
  });
  return llamadas;
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  history.replaceState(null, '', '/');
});

describe('C-TABULADOR-SERVIDOR · panel', () => {
  it('el Gerente ve los precios vigentes de su zona, desde su salida', async () => {
    servidor();
    render(<TabuladorGerente idioma="es" />);
    expect(await screen.findByText(/desde Alta Vista/)).toBeTruthy();
    expect(await screen.findByText('Tarifas especiales')).toBeTruthy();
    const tabla = await screen.findByTestId('tabulador-sectores');
    expect(tabla.textContent).toContain('Castillito');
    expect(tabla.textContent).toMatch(/2[.,]00/);
  });

  it('C-PROMO-SIN-COMISION: el tabulador dice que el saldo promocional no genera comisión (es y en)', async () => {
    servidor();
    const { unmount } = render(<TabuladorGerente idioma="es" />);
    expect((await screen.findByTestId('tabulador-promo-sin-comision')).textContent).toContain(
      'El saldo promocional no genera comisión',
    );
    unmount();
    render(<TabuladorGerente idioma="en" />);
    expect((await screen.findByTestId('tabulador-promo-sin-comision')).textContent).toContain(
      'Promotional balance does not generate commission',
    );
  });

  it('guardar manda el precio al SERVIDOR en centavos, con la zona del Gerente', async () => {
    const llamadas = servidor();
    render(<TabuladorGerente idioma="es" />);
    await screen.findByTestId('tabulador-sectores');
    await userEvent.type(screen.getByRole('combobox', { name: 'Sector' }), 'Villa Asia');
    await userEvent.type(screen.getByLabelText(/Precio/), '2,50');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar precio' }));
    await waitFor(() =>
      expect(
        llamadas.find(
          (l) => l.metodo === 'POST' && l.url.includes('/datos/gerente-zona/tabulador/propuestas'),
        )?.cuerpo,
      ).toMatchObject({
        zona: 'VE-BOL-GUAYANA',
        servicio: 'moto',
        lugar: 'Villa Asia',
        precio: 250,
      }),
    );
    expect(await screen.findByTestId('tabulador-aviso')).toBeTruthy();
  });

  it('lo guardado en la página de referencia llega por el enlace y se manda con un toque, con su punto', async () => {
    const filas = [{ lugar: 'Castillito', via: 'Zona 1', moto: 2, carro: 4 }];
    const codigo = encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify(filas)))));
    expect(leerImportacion(`#importar=${codigo}`)).toEqual(filas);
    history.replaceState(null, '', `/panel/zone-prices#importar=${codigo}`);
    const llamadas = servidor();
    render(<TabuladorGerente idioma="es" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Mandarlos a Divoox' }));
    await waitFor(() =>
      expect(llamadas.filter((l) => l.metodo === 'POST').map((l) => l.cuerpo)).toEqual([
        expect.objectContaining({ servicio: 'moto', precio: 200, lugar: 'Castillito', lat: 8.29 }),
        expect.objectContaining({ servicio: 'carro', precio: 400, lugar: 'Castillito', lat: 8.29 }),
      ]),
    );
    expect(window.location.hash).toBe('');
  });

  it('C-TABULADOR-ENVIO-SOLO: con auto=1 se mandan SOLOS al entrar, y se dice que se enviaron', async () => {
    const filas = [{ lugar: 'Castillito', via: 'Zona 1', moto: 1.3, carro: 2.5 }];
    const codigo = encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify(filas)))));
    history.replaceState(null, '', `/panel/zone-prices#importar=${codigo}&auto=1&firma=abc`);
    const llamadas = servidor();
    render(<TabuladorGerente idioma="es" />);
    await waitFor(() =>
      expect(llamadas.filter((l) => l.metodo === 'POST').map((l) => l.cuerpo)).toEqual([
        expect.objectContaining({ servicio: 'moto', precio: 130, lugar: 'Castillito' }),
        expect.objectContaining({ servicio: 'carro', precio: 250, lugar: 'Castillito' }),
      ]),
    );
    expect(await screen.findByText(/Tus precios se enviaron a Divoox \(/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Mandarlos a Divoox' })).toBeNull();
  });

  it('un precio de Divoox en revisión con su punto se confirma con un toque, como precio del Gerente', async () => {
    const zona = {
      ...ZONA,
      propuestas: [
        {
          id: 'd1',
          servicio: 'carro',
          lugar: 'Villa Asia',
          grupo: 'Zona 1',
          precio: 400,
          moneda: 'USD',
          estado: 'revisar',
          calculado: 350,
          punto: { lat: 8.3, lng: -62.72 },
          creadaEn: '2026-12-02 10:00:00',
        },
      ],
    };
    const llamadas = servidor([zona]);
    render(<TabuladorGerente idioma="es" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Confirmar' }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toEqual({
        zona: 'VE-BOL-GUAYANA',
        servicio: 'carro',
        lugar: 'Villa Asia',
        grupo: 'Zona 1',
        precio: 400,
        lat: 8.3,
        lng: -62.72,
      }),
    );
  });

  it('quien no es Gerente de Zona ve el aviso, sin formulario', async () => {
    servidor([]);
    render(<TabuladorGerente idioma="es" />);
    expect(await screen.findByText(/Esta cuenta no tiene acceso al tabulador/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Guardar precio' })).toBeNull();
  });

  it('el superadmin aprueba lo pendiente y deshace lo aplicado con un toque', async () => {
    const base = {
      zona: 'VE-BOL-GUAYANA',
      servicio: 'moto',
      moneda: 'USD',
      grupo: null,
      calculado: 250,
      rango: { minimo: 125, maximo: 500 },
      precioAnterior: null,
      rutaNueva: true,
      creadaEn: '2026-12-02 10:00:00',
    };
    const llamadas = servidor(
      [],
      [
        { ...base, id: 'a', lugar: 'Unare', precio: 900, estado: 'pendiente' },
        { ...base, id: 'b', lugar: 'Castillito', precio: 200, estado: 'aplicada' },
      ],
    );
    render(<TabuladorPropuestas idioma="es" />);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Aprobar el precio de Unare' }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Deshacer el precio de Castillito' }));
    await waitFor(() =>
      expect(llamadas.filter((l) => l.metodo === 'POST').map((l) => l.url)).toEqual([
        expect.stringContaining('/datos/admin/tabulador/propuestas/a/aprobar'),
        expect.stringContaining('/datos/admin/tabulador/propuestas/b/deshacer'),
      ]),
    );
    expect(screen.getAllByText(/se aplica solo entre/).length).toBe(2);
  });

  it('C-TABULADOR-APROBAR-TODAS: muestra viejo → nuevo de cada sector y aplica solo al confirmar', async () => {
    const llamadas = servidor(
      [],
      [
        {
          id: 'a',
          zona: 'VE-BOL-GUAYANA',
          servicio: 'carro',
          moneda: 'USD',
          grupo: null,
          lugar: 'Unare',
          precio: 250,
          estado: 'revisar',
          calculado: 350,
          rango: { minimo: 175, maximo: 700 },
          punto: { lat: 8.27, lng: -62.75 },
          precioAnterior: null,
          rutaNueva: true,
          creadaEn: '2026-12-02 10:00:00',
        },
      ],
    );
    render(<TabuladorPropuestas idioma="es" />);
    await userEvent.click(await screen.findByTestId('aprobar-todas-VE-BOL-GUAYANA'));
    const cambio = await screen.findByTestId('aprobar-todas-cambio');
    expect(cambio.textContent).toMatch(/Unare.*3[.,]50.*→.*2[.,]50/);
    expect(screen.getByText(/1 sin punto en el mapa/)).toBeTruthy();
    // Mirar no aplica: la primera llamada va sin confirmar.
    const todas = () => llamadas.filter((l) => l.url.includes('/aprobar-todas'));
    expect(todas().map((l) => l.cuerpo)).toEqual([{ confirmar: false }]);
    await userEvent.click(screen.getByTestId('aprobar-todas-confirmar'));
    await waitFor(() => expect(todas().map((l) => l.cuerpo)).toContainEqual({ confirmar: true }));
    expect(await screen.findByText('Listo: 1 precio aplicado.')).toBeTruthy();
  });

  it('quien solo ve el tabulador (soporte) no tiene botones para aprobar ni deshacer', async () => {
    servidor(
      [],
      [
        {
          id: 'a',
          zona: 'VE-BOL-GUAYANA',
          servicio: 'moto',
          moneda: 'USD',
          grupo: null,
          lugar: 'Unare',
          precio: 900,
          estado: 'pendiente',
          calculado: 250,
          rango: { minimo: 125, maximo: 500 },
          precioAnterior: null,
          rutaNueva: true,
          creadaEn: '2026-12-02 10:00:00',
        },
      ],
    );
    render(
      <PermisosContexto.Provider
        value={{
          acceso: null,
          cargando: false,
          puedeVer: (p) => p !== 'viajes.aprobar_tabulador',
          recargar: () => undefined,
        }}
      >
        <TabuladorPropuestas idioma="es" />
      </PermisosContexto.Provider>,
    );
    expect(await screen.findByText('Unare')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Aprobar el precio/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Deshacer el precio/ })).toBeNull();
    expect(screen.queryByTestId('aprobar-todas-VE-BOL-GUAYANA')).toBeNull();
  });
});

it('Fleet Partner autorizado ve los recorridos sin controles de gerencia', async () => {
  servidor([{ ...ZONA, fleetPartner: true }]);
  render(<TabuladorGerente idioma="es" />);
  expect(await screen.findByText('Fleet Partner')).toBeTruthy();
  expect(screen.queryByText('Tarifas especiales')).toBeNull();
  expect(await screen.findByText('Guardar precio')).toBeTruthy();
  expect(screen.queryByTestId('tabulador-promo-sin-comision')).toBeNull();
  expect(screen.queryByText(/Todavía no eres/)).toBeNull();
});

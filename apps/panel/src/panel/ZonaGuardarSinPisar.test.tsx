import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SesionArmazon } from './armazon/Armazon';
import { AdminZonas } from './AdminZonas';

/**
 * C-ZONA-GUARDAR-SIN-PISAR (26 dic 2026) — todos los países. El formulario de Zonas manda solo lo que la
 * persona escribió: ni la moneda ni la hora de fábrica, ni un punto (0, 0) por dejarlo vacío. El estado se
 * quita desde los tres puntos de la tarjeta, con confirmación.
 */
type Llamada = { metodo: string; url: string; cuerpo?: Record<string, unknown> };
const zona = (id: string, pais: string, region: string) => ({
  id,
  nombre: `Ciudad ${id}`,
  pais,
  lat: 42.4,
  lng: -83.4,
  radioKm: 12,
  activa: true,
  restaurantes: 0,
  repartidores: 0,
  enEspera: 0,
  fotoPuertaObligatoria: false,
  idioma: 'en',
  municipio: null,
  region,
});

function pintar(listaCarga = true) {
  const llamadas: Llamada[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    const u = String(url);
    llamadas.push({
      metodo,
      url: u,
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    if (u.includes('/admin/preferencias/'))
      return new Response(JSON.stringify({ valor: {}, guardada: false }));
    // La lista que todavía no llega: quien guarda antes no debe pisar nada.
    if (!listaCarga && u.endsWith('/datos/admin/zonas') && metodo === 'GET')
      return new Promise<Response>(() => {});
    if (u.endsWith('/datos/admin/zonas') && metodo === 'GET')
      return new Response(
        JSON.stringify({ zonas: [zona('US-EJEMPLO', 'US', 'MI'), zona('VE-EJ-UNO', 'VE', 'L')] }),
      );
    return new Response(JSON.stringify({ ok: true, ciudades: [], areas: [] }));
  });
  const usuario = {
    id: 'emp-1',
    nombre: 'Soporte',
    correo: 'e@ejemplo.com',
    rol: 'admin',
  } as never;
  render(
    <SesionArmazon.Provider
      value={{ usuario, idioma: 'es', cambiar: () => {}, salir: () => {} } as never}
    >
      <AdminZonas usuario={usuario} idioma="es" />
    </SesionArmazon.Provider>,
  );
  return llamadas;
}
const formulario = () =>
  within(screen.getByRole('heading', { name: 'Nueva zona' }).closest('form') as HTMLElement);
const put = (ll: Llamada[]) => ll.find((l) => l.metodo === 'PUT')?.cuerpo;

describe('C-ZONA-GUARDAR-SIN-PISAR · Zonas', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it('al guardar una ciudad que ya existe manda solo lo escrito, y lo avisa antes', async () => {
    const llamadas = pintar();
    await screen.findByTestId('zona-idioma-US-EJEMPLO');
    const f = formulario();
    await userEvent.type(f.getByLabelText(/^Código/), 'us-ejemplo');
    expect(f.getByText(/Esta ciudad ya existe/)).toBeInTheDocument();
    await userEvent.type(f.getByLabelText('Nombre'), 'Nombre nuevo');
    await userEvent.click(f.getByRole('button', { name: 'Guardar zona' }));
    await waitFor(() => expect(put(llamadas)).toBeTruthy());
    expect(put(llamadas)).toEqual({ id: 'US-EJEMPLO', pais: 'US', nombre: 'Nombre nuevo' });
  });

  it('si se guarda antes de que cargue la lista, tampoco manda un radio que nadie escribió', async () => {
    const llamadas = pintar(false);
    const f = formulario();
    await userEvent.type(f.getByLabelText(/^Código/), 'US-EJEMPLO');
    await userEvent.type(f.getByLabelText('Nombre'), 'Nombre nuevo');
    await userEvent.click(f.getByRole('button', { name: 'Guardar zona' }));
    await waitFor(() => expect(put(llamadas)).toBeTruthy());
    expect(put(llamadas)).toEqual({ id: 'US-EJEMPLO', pais: 'US', nombre: 'Nombre nuevo' });
  });

  it('una ciudad nueva manda su punto; el radio de fábrica lo pone el servidor', async () => {
    const llamadas = pintar();
    await screen.findByTestId('zona-idioma-US-EJEMPLO');
    const f = formulario();
    await userEvent.type(f.getByLabelText(/^Código/), 'US-MI-NUEVA');
    expect(f.queryByText(/Esta ciudad ya existe/)).toBeNull();
    await userEvent.type(f.getByLabelText('Nombre'), 'Nueva');
    await userEvent.type(f.getByLabelText('Latitud del centro'), '42.5');
    await userEvent.type(f.getByLabelText('Longitud del centro'), '-83.5');
    await userEvent.click(f.getByRole('button', { name: 'Guardar zona' }));
    await waitFor(() => expect(put(llamadas)).toBeTruthy());
    expect(put(llamadas)).toEqual({
      id: 'US-MI-NUEVA',
      pais: 'US',
      nombre: 'Nueva',
      lat: 42.5,
      lng: -83.5,
    });
  });

  it('el estado se quita desde los tres puntos, con confirmación; en Venezuela no se ofrece', async () => {
    const llamadas = pintar();
    const caja = within(await screen.findByTestId('zona-region-US-EJEMPLO'));
    expect(caja.getByText(/Estado o provincia: MI/)).toBeInTheDocument();
    const quitar = async () => {
      await userEvent.click(caja.getByRole('button', { name: 'Opciones del estado' }));
      await userEvent.click(caja.getByRole('menuitem', { name: 'Quitar el estado' }));
    };
    await quitar();
    await userEvent.click(caja.getByRole('button', { name: 'Cancelar' }));
    expect(llamadas.some((l) => l.metodo === 'PATCH')).toBe(false);
    await quitar();
    await userEvent.click(caja.getByRole('button', { name: 'Sí, quitar' }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'PATCH')).toMatchObject({
        url: expect.stringMatching(/\/zonas\/US-EJEMPLO$/),
        cuerpo: { quitarRegion: true },
      }),
    );
    const ve = within(screen.getByTestId('zona-region-VE-EJ-UNO'));
    expect(ve.queryByRole('button', { name: 'Opciones del estado' })).toBeNull();
  });
});

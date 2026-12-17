import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CobroCiudad, type Cobro } from './CobroCiudad';
import { PreciosZona, type RutaPrecio } from './PreciosZona';

/**
 * C-TARIFA-MADRUGADA y C-TABULADOR-NUCLEO (17 dic 2026, orden de Richard) — Venezuela, Moto de El
 * Vigía. El panel deja encender la hoja tal cual, elegir el grupo que es la ciudad y cobrar la
 * madrugada aparte, al instante; cada ruta guarda su precio de noche y de madrugada y dice lo que
 * paga el pasajero y le queda al conductor en cada franja.
 */
const COBRO: Cobro = {
  zona: 'VE-MER-ELVIGIA',
  servicio: 'moto',
  exacto: false,
  exactoCiudad: false,
  grupoNucleo: null,
  grupos: ['Carreras cortas', 'Vía La Blanca'],
  madrugada: null,
  noche: { recargoPb: 3000, desdeH: 21, hastaH: 6 },
};

type Llamada = { url: string; metodo: string; cuerpo: unknown };
function servidor(cobro: Cobro = COBRO, rutas: RutaPrecio[] = []) {
  const llamadas: Llamada[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const u = String(url);
    const cuerpo = init?.body ? JSON.parse(String(init.body)) : null;
    llamadas.push({ url: u, metodo: init?.method ?? 'GET', cuerpo });
    if (u.includes('/cobro-ciudad') && init?.method === 'PUT')
      return new Response(
        JSON.stringify({
          cobro: {
            ...cobro,
            exacto: cuerpo.exacto,
            grupoNucleo: cuerpo.grupoNucleo,
            madrugada: cuerpo.madrugada,
          },
        }),
      );
    if (u.includes('/cobro-ciudad')) return new Response(JSON.stringify({ cobro }));
    if (u.includes('/precios-zona')) return new Response(JSON.stringify({ rutas }));
    return new Response('{}');
  });
  return llamadas;
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

async function abrir(cobro?: Cobro) {
  const llamadas = servidor(cobro);
  render(<CobroCiudad idioma="es" zonas={[{ id: 'VE-MER-ELVIGIA', nombre: 'El Vigía' }]} />);
  await userEvent.click(screen.getByTestId('selector-ciudad-ciudad'));
  await userEvent.click(await screen.findByRole('option', { name: 'El Vigía' }));
  await screen.findByTestId('cobro-ciudad-exacto');
  return llamadas;
}

const enviado = (llamadas: Llamada[]) =>
  llamadas.filter((l) => l.metodo === 'PUT' && l.url.includes('/cobro-ciudad')).at(-1)?.cuerpo;

describe('C-TARIFA-MADRUGADA: cómo cobra la ciudad, desde el panel', () => {
  it('lee la ciudad y el servicio, y dice la noche de la ciudad', async () => {
    const llamadas = await abrir();
    expect(llamadas[0]?.url).toContain(
      '/datos/admin/viajes/cobro-ciudad?zona=VE-MER-ELVIGIA&servicio=moto',
    );
    expect(screen.getByTestId('cobro-ciudad-noche')).toHaveTextContent(
      'La noche de esta ciudad: 30 % más, de 21 a 6.',
    );
    expect(screen.getByTestId('cobro-ciudad-exacto')).not.toBeChecked();
    expect(screen.queryByTestId('cobro-ciudad-recargo')).toBeNull();
  });

  it('la orden de Richard: hoja tal cual, «Carreras cortas» como ciudad y madrugada de 0 a 5', async () => {
    const llamadas = await abrir();
    await userEvent.click(screen.getByTestId('cobro-ciudad-exacto'));
    await userEvent.selectOptions(screen.getByTestId('cobro-ciudad-nucleo'), 'Carreras cortas');
    await userEvent.click(screen.getByTestId('cobro-ciudad-madrugada'));
    expect(screen.getByTestId('cobro-ciudad-desde')).toHaveValue('0');
    expect(screen.getByTestId('cobro-ciudad-hasta')).toHaveValue('5');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cómo cobra' }));
    await waitFor(() =>
      expect(enviado(llamadas)).toEqual({
        zona: 'VE-MER-ELVIGIA',
        servicio: 'moto',
        exacto: true,
        grupoNucleo: 'Carreras cortas',
        madrugada: { recargoPb: null, desdeH: 0, hastaH: 5 },
      }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Guardado. Las cotizaciones nuevas ya cobran así.',
    );
  });

  it('el recargo va en por ciento y sale en puntos básicos; apagar la madrugada la quita', async () => {
    const llamadas = await abrir({
      ...COBRO,
      grupoNucleo: 'Carreras cortas',
      madrugada: { recargoPb: 6667, desdeH: 0, hastaH: 5 },
    });
    expect(screen.getByTestId('cobro-ciudad-nucleo')).toHaveValue('Carreras cortas');
    expect(screen.getByTestId('cobro-ciudad-recargo')).toHaveValue('66.67');
    await userEvent.clear(screen.getByTestId('cobro-ciudad-recargo'));
    await userEvent.type(screen.getByTestId('cobro-ciudad-recargo'), '50');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cómo cobra' }));
    await waitFor(() =>
      expect(enviado(llamadas)).toMatchObject({ madrugada: { recargoPb: 5000 } }),
    );
    await userEvent.click(screen.getByTestId('cobro-ciudad-madrugada'));
    await userEvent.selectOptions(screen.getByTestId('cobro-ciudad-nucleo'), '');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cómo cobra' }));
    await waitFor(() =>
      expect(enviado(llamadas)).toMatchObject({ grupoNucleo: null, madrugada: null }),
    );
  });

  it('un valor fuera de rango se dice en palabras y no se guarda nada', async () => {
    const llamadas = await abrir();
    await userEvent.click(screen.getByTestId('cobro-ciudad-madrugada'));
    await userEvent.type(screen.getByTestId('cobro-ciudad-recargo'), '300');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cómo cobra' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'El recargo de madrugada va de 0 a 200 %.',
    );
    await userEvent.clear(screen.getByTestId('cobro-ciudad-recargo'));
    await userEvent.clear(screen.getByTestId('cobro-ciudad-hasta'));
    await userEvent.type(screen.getByTestId('cobro-ciudad-hasta'), '0');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cómo cobra' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Las horas van de 0 a 23, sin decimales, y no pueden ser iguales.',
    );
    expect(enviado(llamadas)).toBeUndefined();
  });

  it('C-BORRADOR-TODOS: lo escrito sin guardar vuelve al abrir otra vez la misma ciudad', async () => {
    // La prueba anterior guarda su borrador al desmontarse, después del afterEach.
    localStorage.clear();
    await abrir();
    await userEvent.click(screen.getByTestId('cobro-ciudad-madrugada'));
    await userEvent.type(screen.getByTestId('cobro-ciudad-recargo'), '40');
    await new Promise((r) => setTimeout(r, 700));
    cleanup();
    await abrir();
    await waitFor(() => expect(screen.getByTestId('cobro-ciudad-recargo')).toHaveValue('40'));
    expect(screen.getByTestId('cobro-ciudad-madrugada')).toBeChecked();
  });

  it('con toda la ciudad en hoja tal cual, lo dice', async () => {
    await abrir({ ...COBRO, exactoCiudad: true });
    expect(
      screen.getByText('Toda la ciudad ya cobra la hoja tal cual, en todos sus servicios.'),
    ).toBeInTheDocument();
  });
});

describe('C-TARIFA-MADRUGADA: el precio de noche y de madrugada de cada ruta', () => {
  const blanca: RutaPrecio = {
    id: 'r-blanca',
    zona: 'VE-MER-ELVIGIA',
    servicio: 'moto',
    moneda: 'USD',
    desde: { lat: 8.6219, lng: -71.6506, radioKm: 4, nombre: 'El Vigía (casco urbano)' },
    hasta: { lat: 8.6249, lng: -71.6166, radioKm: 0.45, nombre: 'Blanca Universidad' },
    precio: 300,
    precioIdaVuelta: null,
    activa: true,
    grupo: 'Vía La Blanca',
    precioNoche: null,
    precioMadrugada: 500,
    reparto: {
      pasajero: 300,
      comision: 0,
      conductor: 300,
      noche: { pasajero: 390, comision: 0, conductor: 390 },
      madrugada: { pasajero: 500, comision: 0, conductor: 500 },
    },
  };

  it('la línea dice el día, la noche y la madrugada', async () => {
    servidor(COBRO, [blanca]);
    render(<PreciosZona idioma="es" monedaDe={() => 'USD'} />);
    expect(await screen.findByTestId('precio-zona-reparto')).toHaveTextContent(
      'Pasajero paga 3.00 · Divoox 0.00 · Le queda al conductor 3.00 · De noche: pasajero paga 3.90, le queda al conductor 3.90 · De madrugada: pasajero paga 5.00, le queda al conductor 5.00',
    );
  });

  it('al editar carga el precio de madrugada; vaciarlo lo quita y uno menor que el de día no se manda', async () => {
    const llamadas = servidor(COBRO, [blanca]);
    render(<PreciosZona idioma="es" monedaDe={() => 'USD'} />);
    const linea = (await screen.findByText(/Blanca Universidad/)).closest('li') as HTMLElement;
    await userEvent.click(within(linea).getByRole('button', { name: 'Opciones de la ruta' }));
    await userEvent.click(within(linea).getByRole('menuitem', { name: 'Editar' }));
    expect(screen.getByTestId('precio-zona-madrugada')).toHaveValue('5.00');
    expect(screen.getByTestId('precio-zona-noche')).toHaveValue('');
    await userEvent.type(screen.getByTestId('precio-zona-noche'), '2');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'El precio de noche o de madrugada no puede ser menor que el de día.',
    );
    expect(llamadas.some((l) => l.metodo === 'PUT')).toBe(false);
    await userEvent.clear(screen.getByTestId('precio-zona-noche'));
    await userEvent.clear(screen.getByTestId('precio-zona-madrugada'));
    await userEvent.type(screen.getByTestId('precio-zona-madrugada'), '5,25');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() =>
      expect(llamadas.find((l) => l.metodo === 'PUT')?.cuerpo).toMatchObject({
        precio: 300,
        precioNoche: null,
        precioMadrugada: 525,
      }),
    );
  });
});

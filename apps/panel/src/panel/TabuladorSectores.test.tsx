import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TabuladorSectores, lejosDeLaTarifa } from './TabuladorSectores';

/**
 * C-TABULADOR-SECTORES (8 dic 2026, orden de Richard) — Configuración → Tarifas por país o ciudad. La
 * tabla del tabulador de la ciudad se ve con su zona, moto y carro; cambiar un precio manda SOLO ese
 * sector al servidor; importar primero muestra qué cambia y no guarda nada hasta «Guardar».
 */
const VISTA = {
  ciudades: [
    { id: 'VE-BOL-UPATA', nombre: 'Upata', pais: 'VE', conTabulador: true },
    { id: 'VE-BOL-GUAYANA', nombre: 'Puerto Ordaz y San Félix', pais: 'VE', conTabulador: true },
  ],
  zona: { id: 'VE-BOL-GUAYANA', nombre: 'Puerto Ordaz y San Félix', moneda: 'USD' },
  nucleo: { nombre: 'Alta Vista', radioKm: 2 },
  exacto: true,
  sectores: [
    {
      nombre: 'Core 8',
      zona: 3,
      rango: '8 a 14 km',
      lat: 8.22756,
      lng: -62.82941,
      radioKm: 0.7,
      km: 12.8,
      revisar: false,
      todaLaCiudad: false,
      moto: { id: 'm1', precio: 500, calculado: 520 },
      carro: { id: 'c1', precio: 750, calculado: 780 },
    },
    {
      nombre: 'Puerto Ordaz centro (Cuchivero)',
      zona: 2,
      rango: '4 a 8 km',
      lat: 8.298,
      lng: -62.724,
      radioKm: 0.6,
      km: 1.2,
      revisar: true,
      todaLaCiudad: false,
      moto: { id: 'm2', precio: 600, calculado: 140 },
      carro: { id: 'c2', precio: 850, calculado: 260 },
    },
  ],
  tarifas: { moto: { base: 60, porKm: 19, porMinuto: 3, minimo: 130 }, carro: null },
  calibracion: {
    moto: {
      antes: { base: 50, porKm: 22, porMinuto: 3, minimo: 100, errorMedio: 68 },
      despues: { base: 60, porKm: 19, porMinuto: 3, minimo: 130, errorMedio: 63 },
      puntos: 31,
    },
  },
  avisoDiferenciaPb: 1500,
};

function servidor() {
  const llamadas: { url: string; metodo: string; cuerpo: Record<string, unknown> | null }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const u = String(url);
    const metodo = init?.method ?? 'GET';
    const cuerpo = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
    llamadas.push({ url: u, metodo, cuerpo });
    if (u.includes('/sectores/vista'))
      return new Response(
        JSON.stringify({
          filas: [
            {
              nombre: 'Core 8',
              zona: 3,
              moto: 500,
              carro: 750,
              estado: 'igual',
              antes: { moto: 500, carro: 750 },
              direccion: null,
              sinPunto: false,
              lat: 8.22756,
              lng: -62.82941,
            },
            {
              nombre: 'Sector Nuevo',
              zona: 2,
              moto: 180,
              carro: 310,
              estado: 'nuevo',
              antes: null,
              direccion: 'Sector Nuevo, Ciudad Guayana',
              sinPunto: false,
              lat: 8.3,
              lng: -62.7,
            },
          ],
          errores: [
            {
              linea: 3,
              texto: 'Malo;x',
              motivo: 'La segunda columna tiene que ser la zona (un número).',
            },
          ],
        }),
      );
    if (metodo === 'PUT')
      return new Response(
        JSON.stringify({ ...VISTA, resumen: { nuevos: 1, cambiados: 0 }, sinPunto: [] }),
      );
    return new Response(JSON.stringify(VISTA));
  });
  return llamadas;
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('C-TABULADOR-SECTORES · Tarifas por país o ciudad', () => {
  it('abre Guayana, muestra cada sector con su zona y sus precios, y marca el punto por revisar', async () => {
    servidor();
    render(<TabuladorSectores idioma="es" />);
    const fila = await screen.findByTestId('sector-Core 8');
    expect(within(fila).getByLabelText('Zona · Core 8')).toHaveValue('3');
    expect(within(fila).getByLabelText('Moto · Core 8')).toHaveValue('5.00');
    expect(within(fila).getByLabelText('Carro · Core 8')).toHaveValue('7.50');
    expect(within(fila).getByText('Cobrando')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('sector-Puerto Ordaz centro (Cuchivero)')).getByText(
        'Punto por revisar: no se cobra fijo',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /precio exacto/ })).toBeChecked();
  });

  it('cambiar un precio manda SOLO ese sector, con su punto, y dice que ya cobra', async () => {
    const llamadas = servidor();
    render(<TabuladorSectores idioma="es" />);
    const casilla = await screen.findByLabelText('Moto · Core 8');
    await userEvent.clear(casilla);
    await userEvent.type(casilla, '5,20');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(llamadas.some((l) => l.metodo === 'PUT')).toBe(true));
    const put = llamadas.find((l) => l.metodo === 'PUT');
    expect(put?.cuerpo).toMatchObject({
      zona: 'VE-BOL-GUAYANA',
      sectores: [
        { nombre: 'Core 8', zona: 3, moto: 520, carro: 750, lat: 8.22756, lng: -62.82941 },
      ],
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Ya cobra así en la app');
  });

  // C-TABULADOR-NO-BORRA-LO-ESCRITO (11 dic 2026): la pantalla carga dos veces al abrir (la lista y,
  // después, la ciudad elegida). Si la segunda respuesta llegaba DESPUÉS de que la persona escribía un
  // precio, lo borraba en silencio y «Guardar cambios» no mandaba nada (en la nube fallaba de vez en
  // cuando). Aquí la segunda carga llega tarde a propósito.
  it('un precio escrito antes de que termine de cargar la ciudad no se pierde', async () => {
    const llamadas = servidor();
    const original = globalThis.fetch;
    let soltar: () => void = () => {};
    const espera = new Promise<void>((r) => (soltar = r));
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (String(url).includes('?zona=') && (init?.method ?? 'GET') === 'GET') await espera;
      return original(url, init);
    });
    render(<TabuladorSectores idioma="es" />);
    const casilla = await screen.findByLabelText('Moto · Core 8');
    await userEvent.clear(casilla);
    await userEvent.type(casilla, '5,20');
    soltar();
    await waitFor(() => expect(llamadas.filter((l) => l.url.includes('?zona=')).length).toBe(1));
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(llamadas.some((l) => l.metodo === 'PUT')).toBe(true));
    expect(llamadas.find((l) => l.metodo === 'PUT')?.cuerpo).toMatchObject({
      sectores: [{ nombre: 'Core 8', moto: 520 }],
    });
  });

  it('importar muestra qué cambia y las líneas malas, y solo guarda lo que cambia al tocar «Guardar»', async () => {
    const llamadas = servidor();
    render(<TabuladorSectores idioma="es" />);
    await screen.findByTestId('sector-Core 8');
    await userEvent.type(screen.getByLabelText('Tabulador'), 'Sector Nuevo;2;1,80;3,10');
    await userEvent.click(screen.getByRole('button', { name: 'Ver qué cambia' }));
    expect(await screen.findByText('Sector Nuevo, Ciudad Guayana')).toBeInTheDocument();
    expect(screen.getByText(/Línea 3/)).toBeInTheDocument();
    expect(llamadas.some((l) => l.metodo === 'PUT')).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Guardar 1 sector' }));
    await waitFor(() => expect(llamadas.some((l) => l.metodo === 'PUT')).toBe(true));
    const sectores = llamadas.find((l) => l.metodo === 'PUT')?.cuerpo?.sectores as {
      nombre: string;
    }[];
    expect(sectores.map((s) => s.nombre)).toEqual(['Sector Nuevo']);
  });

  it('marca el precio que se aparta más de 15 % de la tarifa por km', () => {
    expect(lejosDeLaTarifa({ id: 'x', precio: 600, calculado: 140 }, 1500)).toBe(true);
    expect(lejosDeLaTarifa({ id: 'x', precio: 500, calculado: 520 }, 1500)).toBe(false);
    expect(lejosDeLaTarifa(null, 1500)).toBe(false);
  });
});

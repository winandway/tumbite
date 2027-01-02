import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SuperSaldoConductores } from './SuperSaldoConductores';

/**
 * C-CARGA-A-LA-VISTA (25 dic 2026, caso C-6 de Gerencia, Richard con grabación de pantalla) — todos los
 * países. Al tocar «Cargar» parecía que no pasaba nada: el formulario se abría arriba de la lista, fuera
 * de la vista, la fila no quedaba marcada y con 224 conductores no había buscador. Reglas:
 * - el formulario queda a la vista y con el foco en cada toque, con el nombre del elegido;
 * - la fila elegida queda marcada, y se desmarca al cancelar;
 * - el buscador filtra por nombre sin acentos ni mayúsculas, y las cifras de arriba no cambian;
 * - al cambiar de ciudad se vacían el buscador, el elegido y la marca.
 */
const conductor = (id: string, nombre: string) => ({
  id,
  nombre,
  conectado: false,
  activo: true,
  saldo: 500,
  reservado: 0,
  ganancias: 0,
  carreras: 1,
  carreras7d: 1,
  regaloArranque: false,
});
const CIUDADES = {
  'VE-MER-ELVIGIA': [
    conductor('a', 'Ana PÉREZ'),
    conductor('b', 'José NÚÑEZ'),
    conductor('c', 'Beto ROJAS'),
  ],
  'VE-MER-TUCANI': [conductor('d', 'Carla DÍAZ')],
} as const;
const ZONAS = [
  { id: 'VE-MER-ELVIGIA', nombre: 'El Vigía', pais: 'VE', moneda: 'USD' },
  { id: 'VE-MER-TUCANI', nombre: 'Tucaní', pais: 'VE', moneda: 'USD' },
];

function servidor() {
  vi.stubGlobal('fetch', async (url: string) => {
    // C-SALDO-BUSCAR-TODAS: aquí nadie más coincide en otra ciudad (eso lo prueba su propio archivo).
    if (String(url).includes('/conductores-ciudad/buscar'))
      return new Response(JSON.stringify({ conductores: [], sobran: 0 }), { status: 200 });
    const pedida = new URL(String(url), 'https://x.test').searchParams.get('zona');
    const zonaId = pedida === 'VE-MER-TUCANI' ? 'VE-MER-TUCANI' : 'VE-MER-ELVIGIA';
    const conductores = CIUDADES[zonaId];
    return new Response(
      JSON.stringify({
        zonas: ZONAS,
        ciudad: {
          zonaId,
          moneda: 'USD',
          total: conductores.length,
          activos: conductores.length,
          conectados: 0,
          sinSaldo: 0,
          conductores,
        },
        regalosNuevos: [],
        regalosComercio: [],
        topes: { cargaMaxima: 5_000, regaloNuevoMaximo: 1_000, presupuestoRegaloNuevoMaximo: 100 },
      }),
      { status: 200 },
    );
  });
}

const fila = (nombre: string) => {
  const tr = within(screen.getByTestId('saldo-tabla')).getByText(nombre).closest('tr');
  if (!tr) throw new Error(`sin fila para ${nombre}`);
  return tr;
};
const cargarA = async (nombre: string) =>
  userEvent.click(within(fila(nombre)).getByRole('button', { name: /Cargar/ }));

describe('C-CARGA-A-LA-VISTA: se ve a quién se le va a cargar', () => {
  let aLaVista: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    localStorage.clear();
    servidor();
    aLaVista = vi.fn();
    Element.prototype.scrollIntoView = aLaVista as unknown as Element['scrollIntoView'];
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('en cada toque el formulario queda a la vista, con el foco, el nombre y la fila marcada', async () => {
    render(<SuperSaldoConductores idioma="es" />);
    await screen.findByTestId('saldo-tabla');
    await cargarA('Ana PÉREZ');
    const zona = screen.getByTestId('saldo-carga-zona');
    expect(within(zona).getByText('Cargar saldo a Ana PÉREZ')).toBeTruthy();
    expect(fila('Ana PÉREZ').getAttribute('aria-current')).toBe('true');
    expect(fila('José NÚÑEZ').getAttribute('aria-current')).toBeNull();
    await waitFor(() => expect(aLaVista).toHaveBeenCalledTimes(1));
    expect(zona.contains(document.activeElement)).toBe(true);

    await cargarA('José NÚÑEZ');
    expect(
      within(screen.getByTestId('saldo-carga-zona')).getByText('Cargar saldo a José NÚÑEZ'),
    ).toBeTruthy();
    expect(fila('José NÚÑEZ').getAttribute('aria-current')).toBe('true');
    expect(fila('Ana PÉREZ').getAttribute('aria-current')).toBeNull();
    await waitFor(() => expect(aLaVista).toHaveBeenCalledTimes(2));

    // Otra vez el mismo, después de haber bajado en la lista: vuelve a quedar a la vista.
    await cargarA('José NÚÑEZ');
    await waitFor(() => expect(aLaVista).toHaveBeenCalledTimes(3));

    // Cancelar quita el formulario y la marca.
    await userEvent.click(
      within(screen.getByTestId('saldo-carga')).getByRole('button', { name: 'Cancelar' }),
    );
    expect(screen.queryByTestId('saldo-carga')).toBeNull();
    expect(fila('José NÚÑEZ').getAttribute('aria-current')).toBeNull();
  });

  it('el buscador filtra por nombre sin acentos ni mayúsculas y no toca las cifras', async () => {
    render(<SuperSaldoConductores idioma="es" />);
    await screen.findByTestId('saldo-tabla');
    const buscador = screen.getByRole('searchbox', { name: 'Buscar conductor' });
    await userEvent.type(buscador, 'nunez');
    const tabla = screen.getByTestId('saldo-tabla');
    expect(within(tabla).getByText('José NÚÑEZ')).toBeTruthy();
    expect(within(tabla).queryByText('Ana PÉREZ')).toBeNull();
    expect(screen.getByTestId('saldo-buscador-cuenta').textContent).toBe(
      '1 de 3 conductores en El Vigía',
    );
    // Las cifras de arriba cuentan toda la ciudad.
    expect(within(screen.getByTestId('saldo-kpis')).getAllByText('3').length).toBeGreaterThan(0);

    await userEvent.clear(buscador);
    await userEvent.type(buscador, 'zzz');
    expect(screen.queryByTestId('saldo-tabla')).toBeNull();
    expect(
      await screen.findByText('Ningún conductor coincide con «zzz» en ninguna ciudad.'),
    ).toBeTruthy();
    expect(screen.queryByText('Esta ciudad todavía no tiene conductores.')).toBeNull();
  });

  it('al cambiar de ciudad se vacían el buscador, el elegido y la marca', async () => {
    render(<SuperSaldoConductores idioma="es" />);
    await screen.findByTestId('saldo-tabla');
    await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar conductor' }), 'ana');
    await cargarA('Ana PÉREZ');
    expect(screen.getByTestId('saldo-carga')).toBeTruthy();

    await userEvent.click(screen.getByTestId('selector-ciudad-ciudad'));
    await userEvent.click(await screen.findByRole('option', { name: 'Tucaní' }));
    await waitFor(() =>
      expect(within(screen.getByTestId('saldo-tabla')).getByText('Carla DÍAZ')).toBeTruthy(),
    );
    expect(screen.queryByTestId('saldo-carga')).toBeNull();
    expect(
      (screen.getByRole('searchbox', { name: 'Buscar conductor' }) as HTMLInputElement).value,
    ).toBe('');
    expect(fila('Carla DÍAZ').getAttribute('aria-current')).toBeNull();
  });

  it('si la ciudad nueva llega con el formulario abierto sobre alguien de la anterior, se cierra', async () => {
    render(<SuperSaldoConductores idioma="es" />);
    await screen.findByTestId('saldo-tabla');
    await userEvent.click(screen.getByTestId('selector-ciudad-ciudad'));
    // La respuesta de la ciudad nueva tarda: mientras, la lista vieja sigue a la vista.
    // (Desde C-FIADO-RECIBO el formulario también pregunta lo que debe la persona: se sueltan todas.)
    const esperas: (() => void)[] = [];
    const soltar = () => esperas.splice(0).forEach((listo) => listo());
    const anterior = globalThis.fetch;
    vi.stubGlobal('fetch', async (url: string) => {
      await new Promise<void>((listo) => {
        esperas.push(listo);
      });
      return anterior(url);
    });
    await userEvent.click(await screen.findByRole('option', { name: 'Tucaní' }));
    await cargarA('Ana PÉREZ');
    expect(screen.getByTestId('saldo-carga')).toBeTruthy();
    soltar();
    await waitFor(() =>
      expect(within(screen.getByTestId('saldo-tabla')).getByText('Carla DÍAZ')).toBeTruthy(),
    );
    expect(screen.queryByTestId('saldo-carga')).toBeNull();
  });

  it('en inglés el buscador y el aviso salen en inglés', async () => {
    render(<SuperSaldoConductores idioma="en" />);
    await screen.findByTestId('saldo-tabla');
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search driver' }), 'zzz');
    expect(await screen.findByText('No driver matches “zzz” in any city.')).toBeTruthy();
  });
});

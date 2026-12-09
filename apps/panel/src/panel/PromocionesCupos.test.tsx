import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PromocionesDivoox } from './PromocionesDivoox';

/**
 * C-BONO-CUPO-CIUDAD (8 dic 2026, contrato de Valencia y Maracay) — Venezuela primero, todos los
 * países. En Promociones se ve el cupo de cada ciudad con su contador; el lleno dice que se cerró solo
 * y no se puede volver a encender; encender un cupo va por la ruta de los cupos de campaña.
 */
const corte = { fin: '2026-12-08 20:17:16', gracia: '2026-12-08 20:17:16', vigente: false };
const cupo = (
  zonaId: string,
  ciudad: string,
  tipo: 'clientes' | 'motos' | 'autos',
  dados: number,
  total: number,
  encendido: boolean,
) => ({
  zonaId,
  ciudad,
  tipo,
  monto: 500,
  cupo: total,
  vigenciaDias: 30,
  encendido,
  dados,
  restante: Math.max(0, total - dados),
  lleno: dados >= total,
});
const datos = {
  cortes: {
    clientes: corte,
    conductores: { ...corte, fin: null, vigente: true },
    comercios: corte,
  },
  bienvenida: { clientes: [], conductores: [], comercios: [] },
  promo: { config: null, entregados: 0, gastado: 0, enCamino: 0 },
  clientesConductor: { programas: [], clientesUnidos: 0, rechazados: 0 },
  cupos: [
    cupo('VE-ARA-MARACAY', 'Maracay', 'clientes', 200, 200, false),
    cupo('VE-CAR-VALENCIA', 'Valencia', 'clientes', 37, 200, false),
    cupo('VE-CAR-VALENCIA', 'Valencia', 'motos', 0, 500, false),
  ],
  zonas: [],
};

function servidor() {
  const puts: { url: string; cuerpo: unknown }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') {
      puts.push({ url: String(url), cuerpo: JSON.parse(String(init.body)) });
      return new Response(JSON.stringify({ cupo: {} }), { status: 200 });
    }
    return new Response(JSON.stringify(datos), { status: 200 });
  });
  return puts;
}

afterEach(() => vi.unstubAllGlobals());

describe('C-BONO-CUPO-CIUDAD: cupos por ciudad en Promociones', () => {
  it('muestra el contador de cada ciudad; el lleno se cerró solo y no ofrece encender', async () => {
    servidor();
    render(<PromocionesDivoox idioma="es" />);
    const tabla = await screen.findByTestId('cupos-ciudad');
    expect(within(tabla).getByTestId('contador-VE-CAR-VALENCIA-clientes')).toHaveTextContent(
      '37 / 200',
    );
    const lleno = within(tabla).getByTestId('cupo-VE-ARA-MARACAY-clientes');
    expect(lleno).toHaveTextContent('200 / 200');
    expect(lleno).toHaveTextContent('Lleno: se cerró solo');
    expect(within(lleno).queryByRole('button', { name: /Encender/ })).toBeNull();
  });

  it('encender el cupo de clientes de Valencia va por la ruta de cupos, con sus 200 personas', async () => {
    const puts = servidor();
    render(<PromocionesDivoox idioma="es" />);
    const fila = await screen.findByTestId('cupo-VE-CAR-VALENCIA-clientes');
    await userEvent.click(within(fila).getByRole('button', { name: /Encender/ }));
    expect(puts).toEqual([
      {
        url: expect.stringContaining(
          '/datos/admin/campana-cupos/VE-CAR-VALENCIA/clientes',
        ) as string,
        cuerpo: { monto: 500, cupo: 200, vigenciaDias: 30, encendido: true },
      },
    ]);
  });

  it('en inglés, la misma tabla con sus palabras', async () => {
    servidor();
    render(<PromocionesDivoox idioma="en" />);
    const tabla = await screen.findByTestId('cupos-ciudad');
    expect(tabla).toHaveTextContent('Full: closed on its own');
    expect(tabla).toHaveTextContent('Motorcycles');
  });
});

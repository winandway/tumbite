import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SubirListaPrecios } from './SubirListaPrecios';

vi.mock('./hojaAImagenes', () => ({
  PAGINAS_MAXIMAS: 6,
  hojaAImagenes: vi.fn(async () => [{ datos: 'QUJD', mime: 'image/jpeg' }]),
}));

/**
 * C-LISTA-PRECIOS (14 dic 2026, Richard por Gerencia) — todos los países. Se sube la hoja, la tabla
 * resalta lo que cambia y marca lo dudoso, un cambio grande pide confirmar, «Aplicar» lo deja en vivo y
 * el historial permite volver a la anterior. El Gerente solo ve su ciudad.
 */
const CIUDAD = { id: 'US-MI-NOVI', nombre: 'Novi', moneda: 'USD' };
const LEIDA = {
  zona: CIUDAD,
  servicio: 'carro',
  filas: [
    {
      lugar: 'Twelve Oaks Mall',
      dia: 900,
      noche: 1100,
      dudoso: false,
      ruta: { id: 'r1', lugar: 'Twelve Oaks Mall', dia: 500, noche: null, parecido: 100 },
    },
    {
      lugar: 'Main Strete',
      dia: 650,
      noche: null,
      dudoso: true,
      ruta: { id: 'r2', lugar: 'Main Street', dia: 650, noche: null, parecido: 90 },
    },
  ],
  tarifa: {
    hoy: { id: 't', base: 150, porKm: 60, porMinuto: 12, minimo: 400, nochePct: 0 },
    leida: null,
  },
};

function servidor() {
  const llamadas: { url: string; metodo: string; cuerpo: Record<string, unknown> | null }[] = [];
  let aplicadas = 0;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const u = String(url);
    const metodo = init?.method ?? 'GET';
    const cuerpo = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
    llamadas.push({ url: u, metodo, cuerpo });
    if (u.endsWith('/lista/leer')) return new Response(JSON.stringify(LEIDA));
    if (u.endsWith('/lista/aplicar')) {
      if (!cuerpo?.confirmarGrandes)
        return new Response(
          JSON.stringify({
            error: 'Hay cambios de más de la mitad del precio de hoy.',
            confirmar: true,
            grandes: [{ lugar: 'Twelve Oaks Mall', hoy: 500, nuevo: 900 }],
            tarifaGrande: false,
          }),
          { status: 409 },
        );
      aplicadas++;
      return new Response(JSON.stringify({ cambiados: 1, nuevos: 0, tarifa: false }), {
        status: 201,
      });
    }
    if (u.includes('/lista/historial'))
      return new Response(
        JSON.stringify({
          cargas: aplicadas
            ? [
                {
                  id: 'k1',
                  servicio: 'carro',
                  archivo: 'lista.pdf',
                  quien: 'Gerente Ejemplo',
                  creadaEn: '2026-12-14 20:00:00',
                  estado: 'aplicada',
                  tarifa: false,
                  cambios: [{ lugar: 'Twelve Oaks Mall', nueva: false }],
                },
              ]
            : [],
        }),
      );
    if (u.endsWith('/lista/k1/volver'))
      return new Response(JSON.stringify({ carga: { id: 'k1', estado: 'revertida' } }));
    return new Response(JSON.stringify({}));
  });
  return llamadas;
}

afterEach(() => vi.unstubAllGlobals());

describe('C-LISTA-PRECIOS · panel', () => {
  it('lee la hoja, resalta lo que cambia, pide confirmar lo grande, aplica y vuelve atrás', async () => {
    const llamadas = servidor();
    const u = userEvent.setup();
    render(<SubirListaPrecios idioma="en" como="gerente" ciudad={CIUDAD} />);
    const archivo = new File(['%PDF'], 'lista.pdf', { type: 'application/pdf' });
    await u.upload(screen.getByLabelText('Upload PDF or photos'), archivo);
    await screen.findByTestId('lp-revision');
    const leer = llamadas.find((l) => l.url.endsWith('/datos/gerente-zona/tabulador/lista/leer'));
    expect(leer?.cuerpo).toMatchObject({
      zona: 'US-MI-NOVI',
      servicio: 'carro',
      precios: 'conductor',
    });
    const filas = screen.getAllByTestId('lp-fila');
    expect(filas[0]?.className).toContain('lp-cambia');
    expect(filas[1]?.className).toContain('lp-dudoso');
    expect(screen.getByLabelText('Day · Twelve Oaks Mall')).toHaveValue('9.00');

    await u.click(screen.getByTestId('lp-aplicar'));
    expect(await screen.findByTestId('lp-grandes')).toHaveTextContent(
      'Twelve Oaks Mall: 5.00 → 9.00',
    );
    // La fila igual (Main Street) no se manda: solo lo que cambia.
    const primero = llamadas.filter((l) => l.url.endsWith('/lista/aplicar'))[0];
    expect(primero?.cuerpo?.filas).toEqual([
      { lugar: 'Twelve Oaks Mall', rutaId: 'r1', dia: 900, noche: 1100, lat: null, lng: null },
    ]);

    await u.click(screen.getByTestId('lp-confirmar'));
    expect(await screen.findByTestId('lp-aviso')).toHaveTextContent('Done: 1 price is live.');
    const segundo = llamadas.filter((l) => l.url.endsWith('/lista/aplicar'))[1];
    expect(segundo?.cuerpo?.confirmarGrandes).toBe(true);

    await u.click(await screen.findByTestId('lp-volver'));
    await waitFor(() =>
      expect(llamadas.some((l) => l.url.endsWith('/gerente-zona/tabulador/lista/k1/volver'))).toBe(
        true,
      ),
    );
    expect(await screen.findByTestId('lp-aviso')).toHaveTextContent('the prices are back');
  });

  it('un lugar nuevo no se aplica sin ubicarlo en el mapa', async () => {
    servidor();
    const u = userEvent.setup();
    render(<SubirListaPrecios idioma="es" como="gerente" ciudad={CIUDAD} />);
    await u.upload(
      screen.getByLabelText('Subir PDF o fotos'),
      new File(['x'], 'hoja.jpg', { type: 'image/jpeg' }),
    );
    await screen.findByTestId('lp-revision');
    await u.click(screen.getByRole('button', { name: 'Agregar fila' }));
    const lugares = screen.getAllByLabelText('Lugar');
    await u.type(lugares[lugares.length - 1]!, 'Aeropuerto');
    await u.type(screen.getByLabelText('Día · Aeropuerto'), '12');
    await u.click(screen.getByTestId('lp-aplicar'));
    expect(await screen.findByTestId('lp-error')).toHaveTextContent(
      'Ubica Aeropuerto en el mapa antes de aplicar.',
    );
  });
});

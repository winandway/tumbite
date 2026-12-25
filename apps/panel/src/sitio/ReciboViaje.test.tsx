import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ReciboViaje } from './ReciboViaje';

/**
 * C-RECIBO-VIAJE (25 dic 2026): la página del recibo por su enlace. Muestra el mismo recibo de la
 * app (total, lo pagado de verdad con regalo, la leyenda «no es factura») y ofrece el PDF.
 */
const CODIGO = 'r'.repeat(43);

const RECIBO = {
  id: 'abcd1234-0000-4000-8000-000000000000',
  servicio: 'moto',
  categoria: 'estandar',
  estado: 'terminado',
  metodoPago: 'efectivo',
  origen: 'Punto de recogida',
  destino: 'Punto de destino',
  fecha: '2026-12-25 18:05:00',
  zonaHoraria: 'America/Caracas',
  total: 314,
  moneda: 'USD',
  regalo: { codigo: 'REGALO', monto: 100 },
  saldoDivoox: 0,
  desglose: { base: 50, distancia: 197, tiempo: 67, total: 314 },
  enManoLocal: null,
  propina: 0,
  distanciaM: 9000,
  duracionS: 780,
  conductor: {
    nombre: 'Conductor',
    vehiculo: { marca: 'Marca', modelo: 'Modelo', color: 'Negro', placa: 'XX000XX' },
  },
};

function servidor(estado: number) {
  vi.stubGlobal('fetch', async (url: string) =>
    String(url).includes(`/datos/recibos/${CODIGO}`) && estado === 200
      ? new Response(JSON.stringify({ recibo: RECIBO }), { status: 200 })
      : new Response(JSON.stringify({ error: 'no' }), { status: 404 }),
  );
}

describe('C-RECIBO-VIAJE: la página del recibo por su enlace', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('en español: título, hora de la ciudad, total, regalo, lo pagado y la leyenda', async () => {
    servidor(200);
    render(<ReciboViaje codigo={CODIGO} idioma="es" />);
    expect(await screen.findByRole('heading', { name: 'Recibo de viaje' })).toBeTruthy();
    expect(screen.getByText('Viaje ABCD1234')).toBeTruthy();
    // 18:05 UTC son las 14:05 en Caracas.
    expect(screen.getByText(/25\/12\/2026.*14:05/)).toBeTruthy();
    expect(screen.getByText('$3.14')).toBeTruthy();
    expect(screen.getByText('-$1.00')).toBeTruthy();
    expect(screen.getByText('$2.14')).toBeTruthy();
    expect(screen.getByText('XX000XX')).toBeTruthy();
    expect(screen.getByText('Este recibo no es una factura fiscal.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Descargar PDF' }).getAttribute('href')).toBe(
      `/datos/recibos/${CODIGO}/pdf?idioma=es`,
    );
    expect(screen.getByRole('button', { name: 'Imprimir' })).toBeTruthy();
  });

  it('en inglés: los mismos números con sus textos', async () => {
    servidor(200);
    render(<ReciboViaje codigo={CODIGO} idioma="en" />);
    expect(await screen.findByRole('heading', { name: 'Ride receipt' })).toBeTruthy();
    expect(screen.getByText('$3.14')).toBeTruthy();
    expect(screen.getByText('This receipt is not a tax invoice.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Download PDF' })).toBeTruthy();
  });

  it('si la carga falla, lo dice sin texto técnico y deja intentar de nuevo', async () => {
    let veces = 0;
    vi.stubGlobal('fetch', async () => {
      veces++;
      return veces === 1
        ? new Response(JSON.stringify({ error: 'D1_ERROR: overloaded' }), { status: 503 })
        : new Response(JSON.stringify({ recibo: RECIBO }), { status: 200 });
    });
    render(<ReciboViaje codigo={CODIGO} idioma="es" />);
    const aviso = await screen.findByRole('alert');
    expect(aviso.textContent).toBe(
      'No pudimos cargar el recibo. Revisa tu conexión e inténtalo de nuevo.',
    );
    expect(document.body.textContent).not.toMatch(/D1_ERROR|Error:/);
    fireEvent.click(screen.getByRole('button', { name: 'Intentar de nuevo' }));
    expect(await screen.findByTestId('recibo-viaje')).toBeTruthy();
  });

  it('la página no se indexa ni deja viajar su dirección secreta como referente', async () => {
    servidor(200);
    const { unmount } = render(<ReciboViaje codigo={CODIGO} idioma="es" />);
    await screen.findByTestId('recibo-viaje');
    const meta = (nombre: string) =>
      document.head.querySelector<HTMLMetaElement>(`meta[name="${nombre}"]`)?.content;
    expect(meta('robots')).toBe('noindex, nofollow');
    expect(meta('referrer')).toBe('no-referrer');
    // Al salir del recibo, el resto del sitio recupera su política normal.
    unmount();
    expect(meta('referrer')).toBeUndefined();
  });

  it('un enlace vencido o inventado lo dice claro', async () => {
    servidor(404);
    render(<ReciboViaje codigo={CODIGO} idioma="es" />);
    const aviso = await screen.findByRole('alert');
    expect(aviso.textContent).toBe('Este recibo no existe o su enlace ya venció.');
  });
});

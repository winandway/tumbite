import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ViajeCompartido } from './ViajeCompartido';

/**
 * C-VIAJE-TERCERO (6 dic 2026): la persona sin app abre su enlace y ve que el viaje es para ella,
 * quién lo pidió, si ya está pagado, su código para subir, la foto del conductor y «Seguridad».
 * El enlace de «Compartir mi viaje» de siempre NO muestra nada de eso.
 */
const CODIGO = 'b'.repeat(43);

function servidor(viaje: Record<string, unknown>) {
  vi.stubGlobal('fetch', async (url: string) =>
    String(url).includes(`/datos/publico/viaje/${CODIGO}`)
      ? new Response(JSON.stringify({ viaje }), { status: 200 })
      : new Response('{}', { status: 404 }),
  );
}

const BASE = {
  estado: 'asignado',
  servicio: 'carro',
  terminado: false,
  origen: 'Calle 5, casa 12',
  destino: 'Clínica Santa Ana',
  conductor: 'José',
  vehiculo: { marca: 'Toyota', modelo: 'Corolla', color: 'gris', placa: 'AB123CD' },
  ubicacion: null,
};

describe('C-VIAJE-TERCERO · el enlace de la persona sin app', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('pagado: su nombre, quién lo pidió, «Pagado», su código, la foto y Seguridad', async () => {
    servidor({
      ...BASE,
      paraTi: { nombre: 'Rosa', pidio: 'Carmen', pin: '4827', pagado: true, conductorFoto: true },
    });
    render(<ViajeCompartido codigo={CODIGO} idioma="es" />);
    expect(await screen.findByRole('heading', { name: 'Tu viaje, Rosa' })).toBeTruthy();
    expect(screen.getByTestId('compartido-para-ti').textContent).toBe(
      'Viaje pedido por Carmen · Pagado',
    );
    expect(screen.getByTestId('compartido-codigo').textContent).toContain('4827');
    expect(screen.getByRole('img', { name: 'Foto del conductor' }).getAttribute('src')).toBe(
      `/datos/publico/viaje/${CODIGO}/foto`,
    );
    expect(screen.getByRole('button', { name: 'Seguridad' })).toBeTruthy();
  });

  it('en efectivo dice que paga quien lo pidió; ya en camino, el código no se muestra', async () => {
    servidor({
      ...BASE,
      estado: 'en_curso',
      paraTi: { nombre: 'Rosa', pidio: 'Carmen', pin: null, pagado: false, conductorFoto: false },
    });
    render(<ViajeCompartido codigo={CODIGO} idioma="en" />);
    expect(await screen.findByRole('heading', { name: 'Your ride, Rosa' })).toBeTruthy();
    expect(screen.getByTestId('compartido-para-ti').textContent).toBe(
      'Ride requested by Carmen · Carmen pays at pickup',
    );
    expect(screen.queryByTestId('compartido-codigo')).toBeNull();
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByRole('button', { name: 'Safety' })).toBeTruthy();
  });

  it('el enlace de «Compartir mi viaje» de siempre no trae nada de la otra persona', async () => {
    servidor({ ...BASE, paraTi: null });
    render(<ViajeCompartido codigo={CODIGO} idioma="es" />);
    expect(await screen.findByRole('heading', { name: 'Viaje en Carro en vivo' })).toBeTruthy();
    expect(screen.queryByTestId('compartido-para-ti')).toBeNull();
    expect(screen.queryByTestId('compartido-codigo')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Seguridad' })).toBeNull();
  });
});

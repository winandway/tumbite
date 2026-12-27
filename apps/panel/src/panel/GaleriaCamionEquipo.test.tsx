import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GaleriaCamionEquipo } from './GaleriaCamionEquipo';

/**
 * C-CAMIONES-GALERIA (26 dic 2026, orden de Richard por Gerencia) — Venezuela. El equipo ve las fotos del
 * aviso de un camión en su ficha, sube varias en nombre del conductor y las borra con confirmación.
 */
const CAMION = {
  id: 'veh-1',
  tipo: 'carro',
  marca: 'Ford',
  modelo: '350',
  anio: 2008,
  color: 'Blanco',
  placa: 'AB123CD',
  estado: 'aprobado',
  carroceria: 'camion_350',
};
const RUTA = '/datos/admin/vehiculos/veh-1/galeria';

function servidor(inicial: string[] = []) {
  const fotos = [...inicial];
  const llamadas: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    const u = String(url);
    llamadas.push(`${metodo} ${u.split('?')[0]}`);
    if (metodo === 'POST') fotos.push(`f${fotos.length + 1}`);
    if (metodo === 'DELETE') fotos.splice(fotos.indexOf(u.split('/').pop()!), 1);
    return new Response(
      JSON.stringify({ ok: true, fotos: fotos.map((id) => ({ id, url: `${RUTA}/${id}` })) }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  });
  return llamadas;
}
const foto = (n: string) => new File(['x'], n, { type: 'image/jpeg' });

afterEach(() => vi.unstubAllGlobals());

describe('C-CAMIONES-GALERIA · en la ficha del vehículo', () => {
  it('sube varias a la vez y dice cuántas quedaron', async () => {
    const llamadas = servidor();
    render(<GaleriaCamionEquipo v={CAMION} idioma="es" />);
    expect(await screen.findByText(/Todavía no tiene fotos/)).toBeTruthy();
    await userEvent.upload(screen.getByLabelText('Subir fotos'), [foto('a.jpg'), foto('b.jpg')]);
    expect(await screen.findByRole('status')).toHaveTextContent('Listo, 2 fotos subidas.');
    expect(llamadas.filter((l) => l === `POST ${RUTA}`)).toHaveLength(2);
    expect(await screen.findByAltText('Foto 2 del camión')).toBeTruthy();
  });

  it('borrar pide confirmación y solo borra esa', async () => {
    const llamadas = servidor(['uno', 'dos']);
    render(<GaleriaCamionEquipo v={CAMION} idioma="es" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Borrar la foto 2' }));
    expect(llamadas.some((l) => l.startsWith('DELETE'))).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Borrar' }));
    await vi.waitFor(() => expect(screen.queryByAltText('Foto 2 del camión')).toBeNull());
    expect(llamadas).toContain(`DELETE ${RUTA}/dos`);
  });

  it('con diez ya no ofrece subir; y un carro que no es camión no la tiene', async () => {
    const llamadas = servidor(Array.from({ length: 10 }, (_, i) => `f${i}`));
    const { unmount } = render(<GaleriaCamionEquipo v={CAMION} idioma="en" />);
    expect(await screen.findByAltText('Truck photo 10')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Upload photos' })).toBeNull();
    unmount();
    llamadas.length = 0;
    const { container } = render(
      <GaleriaCamionEquipo v={{ ...CAMION, carroceria: 'auto' }} idioma="es" />,
    );
    expect(container.textContent).toBe('');
    expect(llamadas).toEqual([]);
  });
});

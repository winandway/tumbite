// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CambiosFoto } from './CambiosFoto';

/** C-CAMBIAR-FOTO-PERFIL (10 dic 2026): la foto de hoy y la nueva lado a lado; aprobar o rechazar. */
vi.mock('./SubirFoto', () => ({
  miniaturaWebp: async () => new Blob([new Uint8Array([1, 2, 3])], { type: 'image/webp' }),
}));
const CAMBIO = {
  cambioId: 'c1',
  id: 'u1',
  nombre: 'Rafa Repartidor',
  codigo: 'US-MIA-000001',
  idioma: 'es',
  pedidaEn: '2026-12-10 12:00:00',
  esPrueba: false,
};
function montar() {
  const enviados: unknown[] = [];
  let cambios = [CAMBIO];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      enviados.push(JSON.parse(String(init.body)));
      cambios = [];
      return Response.json({ ok: true });
    }
    if (url.includes('/cambio-foto/nueva')) return new Response(new Uint8Array([9]));
    return Response.json({ cambios });
  });
  render(<CambiosFoto idioma="es" vuelta={0} alCambiar={() => {}} />);
  return enviados;
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('CambiosFoto', () => {
  it('enseña las dos fotos y al aprobar manda la miniatura', async () => {
    const enviados = montar();
    expect((await screen.findByTestId('foto-anterior-u1')).getAttribute('src')).toBe(
      '/datos/admin/kyc/u1/cambio-foto/anterior?c=c1',
    );
    expect(screen.getByTestId('foto-nueva-u1').getAttribute('src')).toBe(
      '/datos/admin/kyc/u1/cambio-foto/nueva?c=c1',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Aprobar la foto de Rafa Repartidor' }));
    await waitFor(() =>
      expect(enviados).toEqual([{ cambioId: 'c1', decision: 'aprobar', miniatura: 'AQID' }]),
    );
    await waitFor(() => expect(screen.queryByTestId('foto-nueva-u1')).toBeNull());
  });

  it('para rechazar pide el motivo', async () => {
    const enviados = montar();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Rechazar la foto de Rafa Repartidor' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar rechazo' }));
    expect(screen.getByRole('alert').textContent).toContain('motivo');
    expect(enviados).toHaveLength(0);
    fireEvent.change(screen.getByLabelText('Motivo'), { target: { value: 'Es otra persona.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar rechazo' }));
    await waitFor(() =>
      expect(enviados).toEqual([
        { cambioId: 'c1', decision: 'rechazar', motivo: 'Es otra persona.' },
      ]),
    );
  });
});

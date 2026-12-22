import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FilaPermisoIaFoto } from './PermisoIaFoto';

/**
 * C-PERMISO-IA-COMERCIO-QUITAR (22 dic 2026, auditor de tiendas; Apple 5.1.1(ii)) — todos los países.
 * Después de un «sí», el comercio quita su permiso desde Productos con un clic: se guarda el «no».
 */
describe('C-PERMISO-IA-COMERCIO-QUITAR: quitar el permiso en el panel', () => {
  afterEach(() => vi.unstubAllGlobals());

  function servidor(inicial: boolean | null) {
    const llamadas: { metodo: string; cuerpo: unknown }[] = [];
    let permiso = inicial;
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      expect(url).toContain('/datos/mi-restaurante/permiso-ia');
      const cuerpo = init?.body ? JSON.parse(String(init.body)) : null;
      llamadas.push({ metodo: init?.method ?? 'GET', cuerpo });
      if (init?.method === 'POST') permiso = cuerpo.acepto;
      return new Response(
        JSON.stringify(init?.method === 'POST' ? { ok: true } : { permisoIa: permiso }),
      );
    });
    return llamadas;
  }

  it('con el «sí» dado, «Quitar mi permiso» guarda el «no» y lo dice', async () => {
    const llamadas = servidor(true);
    render(<FilaPermisoIaFoto idioma="es" />);
    expect(await screen.findByText(/Diste tu permiso/)).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('permiso-ia-quitar'));
    expect(await screen.findByText(/quitaste tu permiso/)).toBeInTheDocument();
    expect(llamadas).toContainEqual({ metodo: 'POST', cuerpo: { acepto: false } });
    expect(screen.queryByTestId('permiso-ia-quitar')).toBeNull();
  });

  it('sin permiso no hay botón de quitar y dice que no se manda nada (en inglés también)', async () => {
    servidor(null);
    render(<FilaPermisoIaFoto idioma="en" />);
    expect(await screen.findByText(/we don’t send your photos/)).toBeInTheDocument();
    expect(screen.queryByTestId('permiso-ia-quitar')).toBeNull();
  });
});

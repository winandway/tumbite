import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FilaPermisoIaFoto, usePermisoIaFoto } from './PermisoIaFoto';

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

  // El revisor del módulo web (22 dic): la fila leía el permiso una sola vez. Visto en ROJO: tras el
  // «sí» en la ventana de la misma pantalla seguía diciendo «Sin permiso» y sin botón de quitar.
  function Pantalla() {
    const ia = usePermisoIaFoto('es');
    return (
      <>
        {ia.aviso}
        <FilaPermisoIaFoto key={ia.version} idioma="es" />
        <button type="button" onClick={() => void ia.asegurar()}>
          leer
        </button>
      </>
    );
  }

  it('en la misma pantalla: «sí» muestra «Quitar»; quitar y volver a dar el «sí» no deja el aviso viejo', async () => {
    servidor(null);
    render(<Pantalla />);
    await screen.findByText(/Sin permiso/);
    await userEvent.click(screen.getByText('leer'));
    await userEvent.click(await screen.findByTestId('permiso-ia-si'));
    expect(await screen.findByTestId('permiso-ia-quitar')).toBeInTheDocument();
    expect(screen.queryByText(/Sin permiso/)).toBeNull();
    await userEvent.click(screen.getByTestId('permiso-ia-quitar'));
    expect(await screen.findByText(/quitaste tu permiso/)).toBeInTheDocument();
    await userEvent.click(screen.getByText('leer'));
    await userEvent.click(await screen.findByTestId('permiso-ia-si'));
    await waitFor(() => expect(screen.queryByText(/quitaste tu permiso/)).toBeNull());
    expect(await screen.findByText(/Diste tu permiso/)).toBeInTheDocument();
  });
});

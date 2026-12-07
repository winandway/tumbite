import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { CONFIG_DINERO_INICIAL } from '@tumbite/compartido';
import { AdminDinero } from './AdminDinero';

/**
 * C-PANEL-DINERO-ESTABLE (6 dic 2026). Con la Mac cargada las respuestas llegan en otro orden: la de
 * «Mi punto de venta» llegaba antes de que terminara la prueba y la página se caía al leer
 * `punto.moneda` de una respuesta sin punto. Aquí se fuerza ese orden (el historial tarda), así que
 * falla siempre si vuelve el fallo, sin depender de la carga de la máquina.
 */
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('C-PANEL-DINERO-ESTABLE · la pantalla de dinero no se cae por el orden de las respuestas', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('una cuenta sin punto de venta (respuesta sin «punto») no tumba la página, llegue cuando llegue', async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      const u = String(url);
      if (u.includes('/config-dinero/historial')) {
        await espera(80);
        return new Response(JSON.stringify({ cambios: [] }), { status: 200 });
      }
      if (u.includes('/datos/config-dinero'))
        return new Response(JSON.stringify({ config: CONFIG_DINERO_INICIAL }), { status: 200 });
      // Cualquier otra ruta contesta algo que no es lo que esperaba (como el simulador de antes).
      return new Response(JSON.stringify({}), { status: 200 });
    });
    render(
      <AdminDinero
        usuario={
          { id: 'a1', nombre: 'Soporte', correo: 'soporte@ejemplo.com', rol: 'admin' } as never
        }
        idioma="es"
      />,
    );
    await espera(40);
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument());
    await espera(80);
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
  });
});

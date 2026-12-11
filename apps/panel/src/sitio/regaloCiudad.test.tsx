// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * C-REGALO-ANUNCIO-VIVO en la web: la portada y las condiciones nombran la ciudad y sus 2 US$ solo
 * cuando el servidor dice que está abierta (C-SIN-PROMESA-REGALO).
 */
async function pintar(ciudades: unknown[]) {
  vi.resetModules();
  vi.stubGlobal('fetch', async (ruta: string) =>
    String(ruta) === '/datos/publico'
      ? new Response(
          JSON.stringify({
            bonoBienvenida: { vigente: false, fin: '2026-12-08 20:17:16' },
            bienvenidaCiudades: ciudades,
          }),
        )
      : new Response('{}'),
  );
  const { Landing } = await import('./Landing');
  const { Legal } = await import('./Legal');
  const { CONDICIONES_PROMO } = await import('./legales');
  return { Landing, Legal, CONDICIONES_PROMO };
}

const VALENCIA = { ciudad: 'Valencia', monto: 200, moneda: 'USD', personas: 500, vigenciaDias: 30 };

describe('C-REGALO-ANUNCIO-VIVO en la web', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('abierta: portada y condiciones dicen Valencia, 500 y 2 US$ en los dos idiomas', async () => {
    for (const idioma of ['es', 'en'] as const) {
      const w = await pintar([VALENCIA]);
      render(<w.Landing idioma={idioma} />);
      const p = await screen.findByTestId('regalo-ciudad');
      expect(p.textContent).toMatch(/Valencia.*500.*2/);
      cleanup();
      const { container } = render(
        <w.Legal doc={w.CONDICIONES_PROMO[idioma]} idioma={idioma} volver="x" />,
      );
      await waitFor(() => expect(container.textContent).toMatch(/Valencia.*500/));
      cleanup();
    }
  });

  it('cerrada: ni una palabra de la ciudad ni el hueco del párrafo', async () => {
    const w = await pintar([]);
    render(<w.Landing idioma="es" />);
    const { container } = render(<w.Legal doc={w.CONDICIONES_PROMO.es} idioma="es" volver="x" />);
    await waitFor(() => expect(container.textContent).toContain('terminó'));
    expect(screen.queryByTestId('regalo-ciudad')).toBeNull();
    expect(container.textContent).not.toMatch(/vigente hoy|\{\{/);
  });
});

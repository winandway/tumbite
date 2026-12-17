import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { App } from '../App';

/**
 * C-ESTADO-PIE-EN-VIVO: el pie de TODAS las páginas públicas lleva el punto del estado real, que
 * lleva a /status (o /es/status). Lee solo el resumen; sin respuesta nunca dice «todo funciona».
 */
function servidor(general: string | null) {
  const pedidos: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    pedidos.push(String(url));
    if (String(url).includes('/datos/estado-publico/resumen') && general)
      return new Response(JSON.stringify({ general, comprobado: null }), { status: 200 });
    return new Response('{}', { status: 404 });
  });
  return pedidos;
}

describe('C-ESTADO-PIE-EN-VIVO', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  for (const ruta of ['/', '/how-it-works', '/docs', '/franchise'])
    it(`${ruta}: el pie dice el estado real en verde y lleva a /status`, async () => {
      const pedidos = servidor('operativo');
      window.history.pushState(null, '', ruta);
      render(<App />);
      const pie = screen.getByRole('contentinfo');
      await waitFor(() => expect(pie.querySelector('.pie-estado-operativo')).not.toBeNull());
      const enlace = pie.querySelector('a.pie-estado')!;
      expect(enlace.textContent).toBe('All systems operational');
      expect(enlace.getAttribute('href')).toBe('/status');
      // Solo el resumen de unos bytes, nunca la página entera.
      expect(pedidos.filter((p) => p.includes('estado-publico'))).toEqual([
        '/datos/estado-publico/resumen',
      ]);
    });

  it('en español, en rojo con un incidente, y lleva a /es/status', async () => {
    servidor('caida');
    window.history.pushState(null, '', '/es');
    render(<App />);
    const pie = screen.getByRole('contentinfo');
    await waitFor(() => expect(pie.querySelector('.pie-estado-caida')).not.toBeNull());
    const enlace = pie.querySelector('a.pie-estado')!;
    expect(enlace.textContent).toBe('Incidente en curso');
    expect(enlace.getAttribute('href')).toBe('/es/status');
  });

  it('sin respuesta del servidor queda en gris y NUNCA dice que todo funciona', async () => {
    const pedidos = servidor(null);
    window.history.pushState(null, '', '/');
    render(<App />);
    const pie = screen.getByRole('contentinfo');
    await waitFor(() => expect(pedidos.some((p) => p.includes('resumen'))).toBe(true));
    const enlace = pie.querySelector('a.pie-estado')!;
    expect(enlace.className).toContain('pie-estado-sin_datos');
    expect(enlace.textContent).toBe('System status');
    expect(pie).not.toHaveTextContent('All systems operational');
  });

  it('en computadora el texto del punto va en un solo renglón (no se parte en la fila del pie)', () => {
    const css = readFileSync(join(__dirname, '../estilos.css'), 'utf8');
    const bloque = css.match(/\n\.pie-estado \{[^}]*\}/)?.[0] ?? '';
    expect(bloque).toMatch(/white-space:\s*nowrap/);
  });

  it('en computadora deja aire con el texto de derechos de su derecha (no sale pegado)', () => {
    const css = readFileSync(join(__dirname, '../estilos.css'), 'utf8');
    const bloque = css.match(/\n\.pie-estado \{[^}]*\}/)?.[0] ?? '';
    const margen = bloque.match(/margin:\s*(\S+)\s+(\d+)px/);
    expect(Number(margen?.[2] ?? 0)).toBeGreaterThanOrEqual(16);
  });
});

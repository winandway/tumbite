import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { PanelApp } from './PanelApp';
import { esVistaDeApp } from './vistaApp';

/**
 * C-IPHONE-SOLO-VIAJES (11 dic 2026, dictamen del auditor de tiendas) — todos los países. La
 * configuración de la cuenta abierta desde una app con «?vista=app» se dibuja SOLA: sin el menú del
 * panel (que lleva Divoox Flex), sin cabecera, sin buscador y sin enlaces a otras partes. La pide
 * quien la abre; nunca se decide por aparato ni por cuenta.
 */
const cliente = {
  id: 'c1',
  nombre: 'Ana Ejemplo',
  correo: 'ana@ejemplo.com',
  rol: 'cliente',
  idioma: 'es',
};

function conSesion(usuario: unknown) {
  vi.stubGlobal('fetch', async (url: string) =>
    String(url).endsWith('/datos/cuentas/perfil') && usuario
      ? new Response(
          JSON.stringify({
            perfil: { nombre: 'Ana Ejemplo', telefono: '', fechaNacimiento: null, idioma: 'es' },
          }),
          { status: 200 },
        )
      : String(url).endsWith('/datos/cuentas/yo') && usuario
        ? new Response(JSON.stringify({ usuario }), { status: 200 })
        : new Response('{}', { status: usuario ? 404 : 401 }),
  );
}

describe('C-IPHONE-SOLO-VIAJES: la configuración sin menú para las apps', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.history.replaceState(null, '', '/');
  });

  it('solo vale para la configuración y solo si la dirección lo pide', () => {
    expect(esVistaDeApp('/panel/settings', '?vista=app')).toBe(true);
    expect(esVistaDeApp('/panel/settings', '')).toBe(false);
    expect(esVistaDeApp('/panel/settings', '?vista=otra')).toBe(false);
    expect(esVistaDeApp('/panel/business', '?vista=app')).toBe(false);
    expect(esVistaDeApp('/panel', '?vista=app')).toBe(false);
  });

  it('con «?vista=app» no hay armazón, ni menú, ni un solo enlace al panel o a las guías', async () => {
    window.history.replaceState(null, '', '/panel/settings?vista=app');
    conSesion(cliente);
    const { container } = render(<PanelApp ruta="/panel/settings" />);
    await screen.findByTestId('ajustes-sin-menu');
    await screen.findByDisplayValue('Ana Ejemplo');
    expect(screen.queryByTestId('armazon')).toBeNull();
    expect(container.querySelector('nav, aside, header')).toBeNull();
    const enlaces = [...container.querySelectorAll('a')].map((a) => a.getAttribute('href') ?? '');
    expect(enlaces.filter((h) => /^\/(panel|docs|app|business)?(\/|$)/.test(h))).toEqual([]);
    expect(container.textContent).not.toMatch(/Flex/);
    expect(screen.queryByTestId('config-salir')).toBeNull();
    // Auditor de tiendas, 30 dic 2026: sin fecha de nacimiento (su regalo no existe en esa app).
    expect(container.querySelector('input[type="date"]')).toBeNull();
    expect(container.textContent).not.toMatch(/cumplea|birthday/i);
  });

  it('sin «?vista=app» la misma página lleva su armazón de siempre', async () => {
    window.history.replaceState(null, '', '/panel/settings');
    conSesion(cliente);
    render(<PanelApp ruta="/panel/settings" />);
    await screen.findByTestId('armazon');
    await waitFor(() => expect(document.querySelector('input[type="date"]')).not.toBeNull());
    expect(screen.queryByTestId('ajustes-sin-menu')).toBeNull();
  });

  it('sin sesión, la vista de app no muestra el acceso ni la cabecera: pide volver a la app', async () => {
    window.history.replaceState(null, '', '/panel/settings?vista=app');
    conSesion(null);
    const { container } = render(<PanelApp ruta="/panel/settings" />);
    await screen.findByRole('alert');
    expect(container.querySelector('header, form, a')).toBeNull();
    expect(container.textContent).toMatch(/Go back to the Divoox app|Vuelve a la app de Divoox/);
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PREFIJO_BORRADOR } from '@tumbite/compartido';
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

function conSesion(usuario: unknown, fechaNacimiento: string | null = null) {
  vi.stubGlobal('fetch', async (url: string) =>
    String(url).endsWith('/datos/cuentas/perfil') && usuario
      ? new Response(
          JSON.stringify({
            perfil: { nombre: 'Ana Ejemplo', telefono: '', fechaNacimiento, idioma: 'es' },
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
    localStorage.clear();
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

  it('al guardar con «?vista=app», la fecha ya guardada se conserva aunque haya un borrador vacío', async () => {
    window.history.replaceState(null, '', '/panel/settings?vista=app');
    // Un borrador de antes, con la fecha vacía: la casilla está oculta y no se vería que la pisa.
    localStorage.setItem(
      `${PREFIJO_BORRADOR}configuracion.${cliente.id}`,
      JSON.stringify({ nombre: 'Ana Borrador', fecha: '' }),
    );
    conSesion(cliente, '1990-05-20');
    const base = globalThis.fetch;
    const enviados: Record<string, unknown>[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        enviados.push(JSON.parse(String(init.body)) as Record<string, unknown>);
        return new Response(JSON.stringify({ usuario: cliente }), { status: 200 });
      }
      return base(url, init);
    });
    const { container } = render(<PanelApp ruta="/panel/settings" />);
    fireEvent.change(await screen.findByDisplayValue('Ana Borrador'), {
      target: { value: 'Ana Nueva' },
    });
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(enviados).toHaveLength(1));
    expect(enviados[0]).toMatchObject({ nombre: 'Ana Nueva', fechaNacimiento: '1990-05-20' });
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

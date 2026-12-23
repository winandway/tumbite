import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Billetera } from './Billetera';

vi.mock('@stripe/connect-js', () => ({ loadConnectAndInitialize: () => ({ fingido: true }) }));
vi.mock('@stripe/react-connect-js', () => ({
  ConnectComponentsProvider: ({ children }: { children: React.ReactNode }) => children,
  ConnectAccountOnboarding: () => <div data-testid="formulario-stripe" />,
}));

/**
 * C-ALTA-COBROS-DENTRO (SIG-5): «Conectar mi cuenta bancaria» abre el formulario de Stripe dentro
 * de Divoox; si no se puede (sin llave publicable), cae a la página de Stripe de siempre. EE. UU.
 */
const usuario = {
  id: 'u1',
  nombre: 'Rita',
  correo: 'rita@ejemplo.com',
  rol: 'repartidor' as const,
  idioma: 'es' as const,
};

function servidor(sesion: { estado: number; cuerpo: unknown }, retiroPorGerente = false) {
  const llamadas: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    const u = String(url);
    llamadas.push(u);
    if (u.includes('/datos/repartidor/saldo-prepago'))
      return Response.json({
        paisCobro: retiroPorGerente ? 'VE' : 'US',
        ciudadElegida: !retiroPorGerente,
      });
    if (u.includes('/datos/billetera/sesion'))
      return new Response(JSON.stringify(sesion.cuerpo), { status: sesion.estado });
    if (u.includes('/datos/billetera/conectar'))
      return new Response(JSON.stringify({ url: 'https://connect.stripe.com/setup/x' }), {
        status: 200,
      });
    if (u.includes('/datos/billetera'))
      return new Response(
        JSON.stringify({
          saldo: 0,
          movimientos: [],
          cuentaConectada: false,
          retiroPorGerente: false,
          pagosActivos: false,
          retirosActivos: true,
          retirosEnProceso: [],
        }),
        { status: 200 },
      );
    return new Response('{}', { status: 200 });
  });
  return llamadas;
}

describe('C-ALTA-COBROS-DENTRO: alta de cobros en el panel', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('pide la sesión del formulario de Stripe dentro de Divoox antes que la página de Stripe', async () => {
    const llamadas = servidor({ estado: 200, cuerpo: { clientSecret: 's', clavePublica: 'pk' } });
    render(<Billetera usuario={usuario} idioma="es" />);
    await userEvent.click(await screen.findByRole('button', { name: /Conectar mi cuenta/i }));
    await screen.findByTestId('formulario-stripe');
    expect(llamadas.some((u) => u.includes('/datos/billetera/sesion'))).toBe(true);
    expect(llamadas.some((u) => u.includes('/datos/billetera/conectar'))).toBe(false);
  });

  it('sin el formulario (422) cae a la página segura de Stripe y lo dice', async () => {
    const llamadas = servidor({ estado: 422, cuerpo: { error: 'no' } });
    const ir = vi.fn();
    vi.stubGlobal('location', {
      ...window.location,
      set href(v: string) {
        ir(v);
      },
    });
    render(<Billetera usuario={usuario} idioma="es" />);
    await userEvent.click(await screen.findByRole('button', { name: /Conectar mi cuenta/i }));
    expect(await screen.findByTestId('alta-cobros-aviso')).toHaveTextContent(
      /página segura de Stripe/,
    );
    await vi.waitFor(() =>
      expect(llamadas.some((u) => u.includes('/datos/billetera/conectar'))).toBe(true),
    );
  });
});

describe('C-ALTA-COBROS-DENTRO (SIG-5b): Driver abre «Beneficios» en el panel', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('el repartidor ve su billetera con «Conectar mi cuenta bancaria», no «solo para el equipo»', async () => {
    localStorage.setItem('tumbite.idioma', 'es');
    servidor({ estado: 200, cuerpo: { clientSecret: 's', clavePublica: 'pk' } });
    const fetchBase = globalThis.fetch;
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) =>
      String(url).endsWith('/datos/cuentas/yo')
        ? new Response(JSON.stringify({ usuario }), { status: 200 })
        : fetchBase(url, init),
    );
    const { PanelApp } = await import('./PanelApp');
    render(<PanelApp ruta="/panel/earnings" />);
    expect(
      await screen.findByRole('button', { name: /Conectar mi cuenta bancaria/i }),
    ).toBeInTheDocument();
  });
});

describe('Driver de Estados Unidos inicia el alta desde la app', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    history.replaceState(null, '', '/');
  });
  it('abre Stripe Connect sin otro paso por Beneficios', async () => {
    history.replaceState(null, '', '/panel/earnings?banco=1&idioma=es');
    const llamadas = servidor({ estado: 200, cuerpo: { clientSecret: 's', clavePublica: 'pk' } });
    render(<Billetera usuario={usuario} idioma="es" />);
    expect(await screen.findByTestId('formulario-stripe')).toBeVisible();
    expect(llamadas.filter((x) => x.includes('/datos/billetera/sesion'))).toHaveLength(1);
    expect(llamadas.some((x) => x.includes('/retirar'))).toBe(false);
  });
  it('no ofrece Stripe a Driver con retiro por gerente aunque llegue por el enlace del banco', async () => {
    history.replaceState(null, '', '/panel/earnings?banco=1');
    const llamadas = servidor({ estado: 200, cuerpo: {} }, true);
    render(<Billetera usuario={usuario} idioma="es" />);
    expect(await screen.findByTestId('retiro-local')).toBeVisible();
    expect(screen.queryByRole('button', { name: /Conectar mi cuenta bancaria/i })).toBeNull();
    expect(llamadas.some((x) => x.includes('/datos/billetera/sesion'))).toBe(false);
  });
});

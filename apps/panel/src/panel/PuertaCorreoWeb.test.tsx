import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PuertaCorreoWeb } from './PuertaCorreoWeb';

/**
 * C-COMERCIO-CONTACTOS (21 dic 2026, Richard) — todos los países. En la web, el comercio no ve su panel
 * hasta confirmar su correo (lo decide el servidor con `debeConfirmarCorreo`). La pantalla avanza sola
 * cuando el servidor ya lo ve confirmado; «Mandar el enlace otra vez» lo pide al servidor; y si el
 * servidor no responde, no se bloquea a nadie.
 */
type Llamada = { metodo: string; url: string };

function servidor(debe: boolean | 'falla') {
  const llamadas: Llamada[] = [];
  let debeConfirmar = debe;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const l = { metodo: init?.method ?? 'GET', url: String(url) };
    llamadas.push(l);
    if (debeConfirmar === 'falla') return new Response('{}', { status: 503 });
    const json = (x: unknown) => new Response(JSON.stringify(x), { status: 200 });
    if (l.url === '/datos/cuentas/confirmar/reenviar') return json({ ok: true });
    return json({
      perfil: { correo: 'negocio@ejemplo.com', debeConfirmarCorreo: debeConfirmar },
    });
  });
  return {
    llamadas,
    confirmarPorFuera: () => {
      debeConfirmar = false;
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const Panel = () => <p>Mi panel</p>;

describe('C-COMERCIO-CONTACTOS · la puerta del correo del comercio en la web', () => {
  it('sin el correo confirmado no se ve el panel; al confirmarlo avanza sola', async () => {
    const s = servidor(true);
    render(
      <PuertaCorreoWeb activa idioma="es">
        <Panel />
      </PuertaCorreoWeb>,
    );
    expect(await screen.findByTestId('puerta-correo')).toBeTruthy();
    expect(screen.queryByText('Mi panel')).toBeNull();
    expect(screen.getByText('negocio@ejemplo.com')).toBeTruthy();
    expect(screen.getByTestId('correo-para-comercio').textContent).toMatch(/negocio/);
    await userEvent.click(screen.getByTestId('correo-reenviar'));
    await waitFor(() =>
      expect(s.llamadas.some((l) => l.url === '/datos/cuentas/confirmar/reenviar')).toBe(true),
    );
    s.confirmarPorFuera();
    await userEvent.click(screen.getByTestId('correo-ya-lo-hice'));
    expect(await screen.findByTestId('correo-confirmado')).toBeTruthy();
    await userEvent.click(screen.getByTestId('correo-continuar'));
    expect(screen.getByText('Mi panel')).toBeTruthy();
  });

  it('con el correo confirmado entra directo', async () => {
    servidor(false);
    render(
      <PuertaCorreoWeb activa idioma="es">
        <Panel />
      </PuertaCorreoWeb>,
    );
    expect(await screen.findByText('Mi panel')).toBeTruthy();
  });

  it('si el servidor no responde, no bloquea a nadie', async () => {
    servidor('falla');
    render(
      <PuertaCorreoWeb activa idioma="es">
        <Panel />
      </PuertaCorreoWeb>,
    );
    expect(await screen.findByText('Mi panel')).toBeTruthy();
  });

  it('apagada (cuentas que no son de comercio) no pregunta nada', async () => {
    const s = servidor(true);
    render(
      <PuertaCorreoWeb activa={false} idioma="es">
        <Panel />
      </PuertaCorreoWeb>,
    );
    expect(screen.getByText('Mi panel')).toBeTruthy();
    expect(s.llamadas).toHaveLength(0);
  });
});

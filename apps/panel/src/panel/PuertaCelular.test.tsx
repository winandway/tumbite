import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PuertaCelular, type PuertaCelularDatos } from './PuertaCelular';

/**
 * C-CODIGO-LLEGA (6 dic 2026) — todos los países. La web tiene la misma pantalla de confirmar el
 * celular que las apps: si el servidor dice que es obligatorio, no se ve el panel hasta confirmarlo;
 * «Verificar por WhatsApp» abre WhatsApp con el código y la pantalla avanza sola cuando el servidor
 * ya no tiene puerta. Si es solo sugerido, es una tarjeta que no bloquea.
 */
type Llamada = { metodo: string; url: string; cuerpo?: unknown };

function servidor(primera: PuertaCelularDatos | null) {
  const llamadas: Llamada[] = [];
  let puerta: PuertaCelularDatos | null = primera;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const l = {
      metodo: init?.method ?? 'GET',
      url: String(url),
      cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    };
    llamadas.push(l);
    const json = (x: unknown) => new Response(JSON.stringify(x), { status: 200 });
    if (l.url === '/datos/cuentas/telefono/whatsapp')
      return json({
        enlace: 'https://wa.me/13135550100?text=Mi%20c%C3%B3digo%20Divoox%3A%2012345',
        codigo: '12345',
        venceEnMinutos: 30,
      });
    if (l.url === '/datos/cuentas/telefono/codigo')
      return json({
        ultimos: '0100',
        proximoEnSegundos: 60,
        canal: 'whatsapp',
        smsDisponible: true,
      });
    if (l.url === '/datos/cuentas/telefono/verificar') {
      puerta = null;
      return json({ ok: true });
    }
    return json({ puerta });
  });
  return {
    llamadas,
    verificarPorFuera: () => {
      puerta = null;
    },
  };
}

const OBLIGATORIA: PuertaCelularDatos = {
  motivo: 'registro',
  ultimos: '0100',
  obligatorio: true,
  vigente: true,
  canal: 'whatsapp',
  smsDisponible: true,
  whatsappVerificar: true,
};

describe('C-CODIGO-LLEGA · la puerta del celular en la web', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('la web muestra la puerta: sin confirmar no se ve el panel, y con el código entra', async () => {
    const { llamadas } = servidor(OBLIGATORIA);
    render(
      <PuertaCelular activa idioma="es">
        <p>Mi panel</p>
      </PuertaCelular>,
    );
    expect(await screen.findByTestId('puerta-celular')).toBeTruthy();
    expect(screen.queryByText('Mi panel')).toBeNull();
    expect(screen.getByTestId('verificar-por-whatsapp').textContent).toBe('Verificar por WhatsApp');
    expect(screen.getByTestId('codigo-por-sms')).toBeTruthy();
    await userEvent.type(screen.getByTestId('codigo-celular'), '123456');
    expect(await screen.findByTestId('celular-confirmado')).toBeTruthy();
    expect(llamadas.find((l) => l.metodo === 'POST')).toMatchObject({
      url: '/datos/cuentas/telefono/verificar',
      cuerpo: { codigo: '123456' },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByText('Mi panel')).toBeTruthy();
  });

  it('«Verificar por WhatsApp» abre WhatsApp con el código y la pantalla avanza sola', async () => {
    const s = servidor(OBLIGATORIA);
    const abrir = vi.fn();
    vi.stubGlobal('open', abrir);
    render(
      <PuertaCelular activa idioma="es">
        <p>Mi panel</p>
      </PuertaCelular>,
    );
    await userEvent.click(await screen.findByTestId('verificar-por-whatsapp'));
    await waitFor(() => expect(abrir).toHaveBeenCalled());
    expect(String(abrir.mock.calls[0]?.[0])).toContain('https://wa.me/13135550100?text=');
    expect(screen.getByTestId('verificar-por-whatsapp-ayuda').textContent).toContain(
      'Esperando tu mensaje de WhatsApp',
    );
    // El bot confirmó el número: la próxima mirada (cada 5 s) ya no tiene puerta.
    s.verificarPorFuera();
    expect(await screen.findByTestId('celular-confirmado', {}, { timeout: 7000 })).toBeTruthy();
  }, 10_000);

  it('si solo es sugerido, el panel se ve con una tarjeta que no bloquea', async () => {
    servidor({ ...OBLIGATORIA, motivo: 'sugerido', obligatorio: false });
    render(
      <PuertaCelular activa idioma="en">
        <p>My panel</p>
      </PuertaCelular>,
    );
    expect(await screen.findByTestId('tarjeta-celular')).toBeTruthy();
    expect(screen.getByText('My panel')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Confirm now' }));
    expect(screen.getByTestId('verificar-por-whatsapp').textContent).toBe('Verify with WhatsApp');
  });

  it('sin puerta, o si el servidor no responde, no bloquea a nadie', async () => {
    servidor(null);
    render(
      <PuertaCelular activa idioma="es">
        <p>Mi panel</p>
      </PuertaCelular>,
    );
    expect(await screen.findByText('Mi panel')).toBeTruthy();
    expect(screen.queryByTestId('puerta-celular')).toBeNull();
  });

  it('el panel pasa por la puerta del celular (cuentas de clientes, conductores, negocios y empresas)', () => {
    const panel = readFileSync(join(__dirname, 'PanelApp.tsx'), 'utf8');
    expect(panel).toMatch(/if \(!esAdmin\)\s*contenido = \(\s*<PuertaCelular activa/);
    expect(panel).toMatch(/<PuertaCelular activa idioma=\{idioma\}>\s*<PanelEmpresa/);
  });
});

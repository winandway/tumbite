import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PreguntaCorta } from './PreguntaCorta';
import { PermisosContexto } from './permisosPanel';

/**
 * C-PREGUNTA-CORTA (F0-6) en el panel — todos los países. El equipo enciende la pregunta corta por
 * app y por ciudad; nace apagada en todas; sin permiso de configuración, solo la ve.
 */
const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });
afterEach(() => vi.unstubAllGlobals());

type ModoApp = { modo: string; ciudades: string[] };
const APAGADA: ModoApp = { modo: 'apagada', ciudades: [] };

function montar(puede = true) {
  const llamadas: { metodo: string; url: string; cuerpo: unknown }[] = [];
  const apps: Record<string, ModoApp> = {
    driver: APAGADA,
    restaurante: APAGADA,
    panel: APAGADA,
    cliente: APAGADA,
  };
  let actualizadoEn: string | null = null;
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const cuerpo = init?.body
      ? (JSON.parse(String(init.body)) as { app: string } & ModoApp)
      : undefined;
    llamadas.push({ metodo: init?.method ?? 'GET', url, cuerpo });
    if (url.includes('/datos/admin/zonas'))
      return json({
        zonas: [
          { id: 'VE-MER-ELVIGIA', nombre: 'El Vigía' },
          { id: 'US-FL-MIAMI', nombre: 'Miami' },
        ],
      });
    if (init?.method === 'PUT' && cuerpo) {
      apps[cuerpo.app] = { modo: cuerpo.modo, ciudades: cuerpo.ciudades };
      actualizadoEn = '2026-12-16 18:20:43';
    }
    return json({ apps: { ...apps }, actualizadoEn });
  });
  render(
    <PermisosContexto.Provider
      value={{
        acceso: null,
        cargando: false,
        puedeVer: (p) => puede || p !== 'config.editar',
        recargar: () => undefined,
      }}
    >
      <PreguntaCorta idioma="es" />
    </PermisosContexto.Provider>,
  );
  return llamadas;
}

describe('C-PREGUNTA-CORTA: la pregunta corta en Configuración', () => {
  it('nace apagada en las cuatro apps', async () => {
    montar();
    for (const app of ['driver', 'restaurante', 'panel', 'cliente'])
      expect((await screen.findByTestId(`pregunta-corta-${app}-resumen`)).textContent).toBe(
        'Apagada.',
      );
    const driver = screen.getByTestId('pregunta-corta-driver');
    expect(
      (within(driver).getByRole('radio', { name: 'Apagada (como antes)' }) as HTMLInputElement)
        .checked,
    ).toBe(true);
    // Sin cambios, no hay nada que guardar.
    expect(
      (within(driver).getByRole('button', { name: 'Guardar' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('encenderla en una ciudad para Driver guarda solo esa app y esa ciudad, y lo dice en verde', async () => {
    const llamadas = montar();
    const driver = await screen.findByTestId('pregunta-corta-driver');
    await userEvent.click(within(driver).getByRole('radio', { name: 'Solo en estas ciudades' }));
    // Sin ciudad marcada no se manda nada: lo dice en la tarjeta.
    await userEvent.click(within(driver).getByRole('button', { name: 'Guardar' }));
    expect((await within(driver).findByRole('alert')).textContent).toBe(
      'Marca al menos una ciudad.',
    );
    expect(llamadas.some((l) => l.metodo === 'PUT')).toBe(false);
    await userEvent.click(within(driver).getByRole('checkbox', { name: 'El Vigía' }));
    await userEvent.click(within(driver).getByRole('button', { name: 'Guardar' }));
    expect((await within(driver).findByRole('status')).textContent).toContain('Divoox Driver');
    expect(llamadas).toContainEqual({
      metodo: 'PUT',
      url: '/datos/admin/pregunta-corta',
      cuerpo: { app: 'driver', modo: 'ciudades', ciudades: ['VE-MER-ELVIGIA'] },
    });
    expect((await screen.findByText('Encendida en una ciudad.')).dataset.testid).toBe(
      'pregunta-corta-driver-resumen',
    );
    expect(screen.getByTestId('pregunta-corta-cliente-resumen').textContent).toBe('Apagada.');
    expect(screen.getByText(/Último cambio:/)).toBeTruthy();
  });

  it('sin permiso de configuración, la ve pero no la cambia', async () => {
    const llamadas = montar(false);
    const driver = await screen.findByTestId('pregunta-corta-driver');
    for (const r of within(driver).getAllByRole('radio'))
      expect((r as HTMLInputElement).disabled).toBe(true);
    expect(within(driver).queryByRole('button', { name: 'Guardar' })).toBeNull();
    expect(screen.getByText('Solo lo cambia quien tiene permiso de configuración.')).toBeTruthy();
    expect(llamadas.every((l) => l.metodo === 'GET')).toBe(true);
  });
});

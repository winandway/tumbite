import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RepartoTurnos } from './RepartoTurnos';
import { PermisosContexto } from './permisosPanel';

/**
 * C-TURNO-REPARTO (F0-2) en el panel — todos los países. El equipo ve el orden del reparto y lo
 * cambia con un interruptor; sin permiso de configuración, solo lo ve.
 */
const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });
afterEach(() => vi.unstubAllGlobals());

function montar(puede = true) {
  const llamadas: { metodo: string; cuerpo: unknown }[] = [];
  let encendido = true;
  vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
    const cuerpo = init?.body
      ? (JSON.parse(String(init.body)) as { encendido: boolean })
      : undefined;
    llamadas.push({ metodo: init?.method ?? 'GET', cuerpo });
    if (init?.method === 'PUT' && cuerpo) encendido = cuerpo.encendido;
    return json({ encendido, actualizadoEn: encendido ? null : '2026-12-16 11:20:43' });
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
      <RepartoTurnos idioma="es" />
    </PermisosContexto.Provider>,
  );
  return llamadas;
}

describe('C-TURNO-REPARTO: el orden del reparto en Configuración', () => {
  it('nace encendido; al apagarlo vuelve al orden de llegada y lo dice en verde', async () => {
    const llamadas = montar();
    const interruptor = await screen.findByRole('switch', { name: 'Orden del reparto' });
    expect((interruptor as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText('Por turnos entre ciudades (recomendado)')).toBeTruthy();
    await userEvent.click(interruptor);
    expect((await screen.findByRole('status')).textContent).toContain('por orden de llegada');
    expect(llamadas).toContainEqual({ metodo: 'PUT', cuerpo: { encendido: false } });
    expect(await screen.findByText('Por orden de llegada (como antes)')).toBeTruthy();
    expect(screen.getByText(/Último cambio:/)).toBeTruthy();
  });

  it('sin permiso de configuración, lo ve pero no lo cambia', async () => {
    const llamadas = montar(false);
    const interruptor = await screen.findByRole('switch', { name: 'Orden del reparto' });
    expect((interruptor as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText('Solo lo cambia quien tiene permiso de configuración.')).toBeTruthy();
    expect(llamadas.every((l) => l.metodo === 'GET')).toBe(true);
  });
});

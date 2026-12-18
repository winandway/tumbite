import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AJUSTES_PROGRAMADAS_FABRICA, RANGOS_PROGRAMADAS } from '@tumbite/compartido';
import { ProgramadasAjustes } from './ProgramadasAjustes';
import { PermisosContexto } from './permisosPanel';

/**
 * C-PROGRAMADA-ANTICIPADA en el panel — todos los países. El equipo enciende o apaga las carreras
 * programadas con aceptación anticipada y ajusta sus números dentro de su rango; ve quién lo cambió
 * y lo de la semana. Sin permiso de configuración, solo lo ve.
 */
const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });
beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

function montar(puede = true, idioma: 'es' | 'en' = 'es') {
  const llamadas: { metodo: string; cuerpo: unknown }[] = [];
  let guardado: Record<string, unknown> = { ...AJUSTES_PROGRAMADAS_FABRICA };
  let cambio: string | null = null;
  vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
    const cuerpo = init?.body ? (JSON.parse(String(init.body)) as typeof guardado) : undefined;
    llamadas.push({ metodo: init?.method ?? 'GET', cuerpo });
    if (init?.method === 'PUT' && cuerpo) {
      guardado = cuerpo;
      cambio = '2026-12-17 23:10:00';
    }
    return json({
      ...guardado,
      rangos: RANGOS_PROGRAMADAS,
      deFabrica: AJUSTES_PROGRAMADAS_FABRICA,
      actualizadoEn: cambio,
      actualizadoPor: cambio ? 'Soporte Divoox' : null,
      semana: { tomadas: 4, cumplidas: 3, faltas: 1, activas: 2 },
    });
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
      <ProgramadasAjustes idioma={idioma} />
    </PermisosContexto.Provider>,
  );
  return llamadas;
}

describe('C-PROGRAMADA-ANTICIPADA: las carreras programadas en Configuración', () => {
  it('nace encendida con 60 segundos; se apaga, se cambia un número y dice quién', async () => {
    const llamadas = montar();
    const seg = (await screen.findByTestId(
      'programadas-ajustes-segundosOferta',
    )) as HTMLInputElement;
    expect(seg.value).toBe('60');
    expect(screen.getByText(/4 tomadas, 3 cumplidas, 1 faltas, 2 por hacer/)).toBeTruthy();
    const interruptor = screen.getByTestId('programadas-ajustes-encendido') as HTMLInputElement;
    expect(interruptor.checked).toBe(true);
    await userEvent.click(interruptor);
    await userEvent.clear(seg);
    await userEvent.type(seg, '90');
    await userEvent.click(screen.getByTestId('programadas-ajustes-guardar'));
    expect((await screen.findByRole('status')).textContent).toContain('Guardado');
    expect(llamadas).toContainEqual({
      metodo: 'PUT',
      cuerpo: { ...AJUSTES_PROGRAMADAS_FABRICA, encendido: false, segundosOferta: 90 },
    });
    expect(await screen.findByText(/por Soporte Divoox/)).toBeTruthy();
  });

  it('fuera de rango no se manda, y dice por qué', async () => {
    const llamadas = montar();
    const tope = await screen.findByTestId('programadas-ajustes-topeDia');
    await userEvent.clear(tope);
    await userEvent.type(tope, '50');
    await userEvent.click(screen.getByTestId('programadas-ajustes-guardar'));
    expect((await screen.findByRole('alert')).textContent).toContain('dentro de su rango');
    expect(llamadas.every((l) => l.metodo === 'GET')).toBe(true);
  });

  it('sin permiso de configuración, lo ve pero no lo cambia', async () => {
    const llamadas = montar(false);
    const seg = (await screen.findByTestId(
      'programadas-ajustes-segundosOferta',
    )) as HTMLInputElement;
    expect(seg.disabled).toBe(true);
    expect(screen.queryByTestId('programadas-ajustes-guardar')).toBeNull();
    expect(llamadas.every((l) => l.metodo === 'GET')).toBe(true);
  });

  it('en inglés', async () => {
    montar(true, 'en');
    expect(await screen.findByText('Scheduled rides')).toBeTruthy();
    expect(screen.getByText(/Last 7 days: 4 taken/)).toBeTruthy();
  });
});

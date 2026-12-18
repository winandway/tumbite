import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OfertaSegundos } from './OfertaSegundos';
import { PermisosContexto } from './permisosPanel';

/**
 * C-OFERTA-SEGUNDOS-PANEL en el panel — todos los países. El equipo cambia los segundos para aceptar
 * un viaje (general y por servicio o país), de 15 a 60, y ve quién lo cambió y cuándo; sin permiso de
 * configuración, solo lo ve.
 */
const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });
// El borrador de una prueba se guarda al cerrarla: cada prueba empieza sin borradores.
beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

function montar(puede = true, idioma: 'es' | 'en' = 'es') {
  const llamadas: { metodo: string; cuerpo: unknown }[] = [];
  let guardado: { general: number; ajustes: unknown[] } = { general: 35, ajustes: [] };
  let cambio: string | null = null;
  vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
    const cuerpo = init?.body ? (JSON.parse(String(init.body)) as typeof guardado) : undefined;
    llamadas.push({ metodo: init?.method ?? 'GET', cuerpo });
    if (init?.method === 'PUT' && cuerpo) {
      guardado = cuerpo;
      cambio = '2026-12-16 23:10:00';
    }
    return json({
      ...guardado,
      min: 15,
      max: 60,
      deFabrica: 35,
      actualizadoEn: cambio,
      actualizadoPor: cambio ? 'Soporte Divoox' : null,
      paises: ['US', 'VE'],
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
      <OfertaSegundos idioma={idioma} />
    </PermisosContexto.Provider>,
  );
  return llamadas;
}

describe('C-OFERTA-SEGUNDOS-PANEL: los segundos para aceptar un viaje en Configuración', () => {
  it('nace en 35; se cambia el general y un tiempo propio, y dice quién y cuándo', async () => {
    const llamadas = montar();
    const general = (await screen.findByTestId('oferta-segundos-general')) as HTMLInputElement;
    expect(general.value).toBe('35');
    expect(screen.getByText(/De fábrica: 35 segundos/)).toBeTruthy();
    expect(screen.getByText(/La Comida va aparte, con 45 segundos/)).toBeTruthy();
    await userEvent.clear(general);
    await userEvent.type(general, '40');
    await userEvent.click(screen.getByTestId('oferta-segundos-agregar'));
    const fila = screen.getByTestId('oferta-segundos-ajuste-0');
    await userEvent.selectOptions(within(fila).getByLabelText('Servicio'), 'carro');
    await userEvent.selectOptions(within(fila).getByLabelText('País'), 'VE');
    const seg = within(fila).getByLabelText('Segundos');
    await userEvent.clear(seg);
    await userEvent.type(seg, '50');
    await userEvent.click(screen.getByTestId('oferta-segundos-guardar'));
    expect((await screen.findByRole('status')).textContent).toContain('La siguiente oferta');
    expect(llamadas).toContainEqual({
      metodo: 'PUT',
      cuerpo: { general: 40, ajustes: [{ servicio: 'carro', pais: 'VE', segundos: 50 }] },
    });
    expect(await screen.findByText(/por Soporte Divoox/)).toBeTruthy();
  });

  it('fuera de 15 a 60 o repetido no se manda, y dice por qué', async () => {
    const llamadas = montar();
    const general = (await screen.findByTestId('oferta-segundos-general')) as HTMLInputElement;
    await userEvent.clear(general);
    await userEvent.type(general, '70');
    await userEvent.click(screen.getByTestId('oferta-segundos-guardar'));
    expect((await screen.findByRole('alert')).textContent).toContain('de 15 a 60 segundos');
    await userEvent.clear(general);
    await userEvent.type(general, '35');
    await userEvent.click(screen.getByTestId('oferta-segundos-agregar'));
    await userEvent.click(screen.getByTestId('oferta-segundos-agregar'));
    await userEvent.click(screen.getByTestId('oferta-segundos-guardar'));
    expect((await screen.findByRole('alert')).textContent).toContain('Deja uno solo');
    expect(llamadas.every((l) => l.metodo === 'GET')).toBe(true);
  });

  it('quitar un tiempo propio va en el menú de tres puntos', async () => {
    montar();
    await userEvent.click(await screen.findByTestId('oferta-segundos-agregar'));
    expect(screen.queryByText('Quitar este tiempo propio')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /Más opciones de/ }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Quitar este tiempo propio' }));
    expect(screen.queryByTestId('oferta-segundos-ajuste-0')).toBeNull();
  });

  it('sin permiso de configuración, lo ve pero no lo cambia', async () => {
    const llamadas = montar(false);
    const general = (await screen.findByTestId('oferta-segundos-general')) as HTMLInputElement;
    expect(general.disabled).toBe(true);
    expect(screen.queryByTestId('oferta-segundos-guardar')).toBeNull();
    expect(screen.getByText('Solo lo cambia quien tiene permiso de configuración.')).toBeTruthy();
    expect(llamadas.every((l) => l.metodo === 'GET')).toBe(true);
  });

  it('en inglés', async () => {
    montar(true, 'en');
    expect(await screen.findByText('Seconds to accept a ride')).toBeTruthy();
    expect(screen.getByText(/Default: 35 seconds/)).toBeTruthy();
  });
});

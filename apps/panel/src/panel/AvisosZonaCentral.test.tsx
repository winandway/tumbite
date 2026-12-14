import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';

/**
 * C-AVISOS-ZONA-LOCALES y C-AVISOS-ZONA-TARJETAS en el Resumen del superadmin: solo lo que la zona no
 * resolvió, una tarjeta por ciudad con un recuadro por problema, cada uno un enlace a donde se
 * resuelve, de lo más urgente a lo menos, y al día sin recargar la página.
 */
let respuesta: unknown = null;
const pedir = vi.fn(async () => respuesta);
vi.mock('./api', () => ({
  pedir: (...a: unknown[]) => (pedir as (...x: unknown[]) => unknown)(...a),
}));
const { AvisosZonaCentral, REFRESCO_AVISOS_MS, ordenarCiudades } =
  await import('./AvisosZonaCentral');

const aviso = (zonaId: string, zonaNombre: string, tipo: string, extra: object = {}) => ({
  zonaId,
  zonaNombre,
  tipo,
  horas: 30,
  motivo: 'sin_atender',
  ...extra,
});

beforeEach(() => {
  pedir.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('AvisosZonaCentral', () => {
  it('una tarjeta por ciudad; cada problema es un enlace filtrado por esa ciudad', async () => {
    respuesta = {
      escalados: [
        aviso('VE-EJ', 'Ciudad Ejemplo', 'comercio_por_aprobar', { cuantos: 2 }),
        aviso('VE-EJ', 'Ciudad Ejemplo', 'verificacion_por_completar', { cuantos: 7, horas: 100 }),
        aviso('VE-EJ', 'Ciudad Ejemplo', 'grupo_sin_cargar', { motivo: 'sin_gerente_local' }),
        aviso('VE-EJ', 'Ciudad Ejemplo', 'zona_sin_gerente', { motivo: 'solo_central' }),
      ],
      enManosLocales: 0,
      plazoHoras: 24,
    };
    render(<AvisosZonaCentral idioma="es" base="/panel/secreto" />);
    const tarjeta = await screen.findByTestId('avisos-ciudad-VE-EJ');
    expect(within(tarjeta).getByText('Ciudad Ejemplo')).toBeTruthy();
    expect(within(tarjeta).getByText('4 problemas')).toBeTruthy();
    const h = (texto: string) =>
      within(tarjeta).getByText(texto).closest('a')?.getAttribute('href');
    expect(h('7 conductores sin verificar')).toBe(
      '/panel/secreto/verifications?tipo=conductores&estado=no_pueden&zona=VE-EJ',
    );
    expect(h('2 negocios por aprobar')).toBe('/panel/secreto/restaurants?zona=VE-EJ');
    expect(h('Sin Gerente de Zona')).toBe('/panel/secreto/zones?zona=VE-EJ');
    expect(h('Sin grupo de WhatsApp')).toBe('/panel/secreto/zones?zona=VE-EJ');
    // Las horas que lleva cada problema a la vista.
    expect(within(tarjeta).getByText('lleva 100 horas')).toBeTruthy();
    // Lo más urgente arriba: sin Gerente antes que las verificaciones.
    const textos = within(tarjeta)
      .getAllByRole('link')
      .map((a) => a.querySelector('.avisos-problema-texto')?.textContent);
    expect(textos).toEqual([
      'Sin Gerente de Zona',
      '7 conductores sin verificar',
      '2 negocios por aprobar',
      'Sin grupo de WhatsApp',
    ]);
  });

  it('las ciudades salen de la más urgente a la menos', () => {
    const orden = ordenarCiudades([
      aviso('A', 'Solo grupo', 'grupo_sin_cargar'),
      aviso('B', 'Con pánico', 'panico_sin_responsable'),
      aviso('C', 'Dos cosas', 'comercio_por_aprobar'),
      aviso('C', 'Dos cosas', 'grupo_sin_cargar'),
      aviso('D', 'Sin gerente', 'zona_sin_gerente'),
    ] as never);
    expect(orden.map((c) => c.zonaId)).toEqual(['D', 'B', 'C', 'A']);
  });

  it('en inglés; el texto va en inglés y sin comercios no hay enlace a Merchants', async () => {
    respuesta = {
      escalados: [aviso('US-EJ', 'Sample City', 'grupo_sin_cargar')],
      enManosLocales: 1,
      plazoHoras: 24,
    };
    render(<AvisosZonaCentral idioma="en" />);
    const caja = await screen.findByTestId('avisos-zona-central');
    expect(caja.textContent).toContain('One zone needs the central team');
    expect(caja.textContent).toContain('No WhatsApp group');
    expect(screen.queryByText(/businesses to approve/)).toBeNull();
  });

  it('se actualiza sola: lo que se resolvió desaparece y la tarjeta se va cuando no queda nada', async () => {
    vi.useFakeTimers();
    respuesta = {
      escalados: [
        aviso('A', 'Ciudad A', 'grupo_sin_cargar'),
        aviso('B', 'Ciudad B', 'panico_sin_responsable'),
      ],
      enManosLocales: 0,
      plazoHoras: 24,
    };
    render(<AvisosZonaCentral idioma="es" />);
    await act(async () => {});
    expect(screen.getByText('2 zonas necesitan al equipo central')).toBeTruthy();
    respuesta = {
      escalados: [aviso('B', 'Ciudad B', 'panico_sin_responsable')],
      enManosLocales: 0,
      plazoHoras: 24,
    };
    await act(async () => {
      await vi.advanceTimersByTimeAsync(REFRESCO_AVISOS_MS + 10);
    });
    expect(screen.getByText('Una zona necesita al equipo central')).toBeTruthy();
    expect(screen.queryByTestId('avisos-ciudad-A')).toBeNull();
    respuesta = { escalados: [], enManosLocales: 0, plazoHoras: 24 };
    await act(async () => {
      await vi.advanceTimersByTimeAsync(REFRESCO_AVISOS_MS + 10);
    });
    expect(screen.queryByTestId('avisos-zona-central')).toBeNull();
  });

  it('al volver a la pestaña lee de una vez, y un fallo de red no borra lo que ya se veía', async () => {
    respuesta = {
      escalados: [aviso('A', 'Ciudad A', 'grupo_sin_cargar')],
      enManosLocales: 0,
      plazoHoras: 24,
    };
    render(<AvisosZonaCentral idioma="es" />);
    await screen.findByTestId('avisos-ciudad-A');
    const antes = pedir.mock.calls.length;
    pedir.mockRejectedValueOnce(new Error('sin red'));
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(pedir.mock.calls.length).toBe(antes + 1);
    expect(screen.getByTestId('avisos-ciudad-A')).toBeTruthy();
  });
});

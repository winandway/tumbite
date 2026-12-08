import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SesionArmazon } from './armazon/Armazon';
import { SuperPedidos } from './SuperPedido';

/**
 * C-CIERRES-A-LA-VISTA (7 dic 2026, Richard: «dime qué pasó con todas estas carreras… quién las
 * canceló»). Todos los países. Arriba, cuántos se completaron y por qué se cerraron los demás; en
 * cada viaje cerrado, la línea que lo explica; tocar «Completados» filtra la lista.
 */
const SESION = {
  usuario: { id: 'emp-1', nombre: 'Equipo', correo: 'e@ejemplo.com', rol: 'admin' },
  idioma: 'es',
  cambiar: () => {},
  salir: () => {},
} as never;

const VIAJE = {
  id: 'cc08a5aa-0000-4000-8000-000000000001',
  clave: '2026-12-07 19:13:39~1',
  tipo: 'viaje',
  servicio: 'auto',
  estado: 'cancelado',
  creadoEn: '2026-12-07 19:13:39',
  total: 275,
  moneda: 'USD',
  origen: 'Punto A',
  destino: 'Punto B',
  pasajero: 'Pasajero Ejemplo',
  conductor: null,
  conductorCodigo: null,
  ciudad: 'Ciudad Ejemplo',
  zonaHoraria: 'America/Caracas',
  emergencia: false,
  luz: 'verde',
  semaforo: null,
  cierre: {
    causa: 'pasajero_buscando',
    segundos: 42,
    avisados: 0,
    rechazaron: 0,
    vencieron: 0,
    km: null,
  },
};
const RESUMEN = {
  dias: 1,
  total: 10,
  porCausa: {
    completado: 3,
    pasajero_buscando: 5,
    pasajero_asignado: 1,
    pasajero_llego: 0,
    no_show: 1,
    sin_conductor: 0,
    soporte: 0,
    sistema: 0,
  },
  sinConductoresCerca: 4,
  medianaEsperaCancelarS: 70,
  repetidos: 2,
  limitado: false,
};

describe('C-CIERRES-A-LA-VISTA · «Pedidos en curso»', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('dice qué pasó con cada viaje y cuántos se completaron', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      urls.push(String(url));
      const u = String(url);
      if (u.includes('/admin/preferencias/'))
        return new Response(
          JSON.stringify(init?.method === 'PUT' ? { ok: true } : { valor: {}, guardada: false }),
        );
      if (u.includes('/admin/pedidos/cierres')) return new Response(JSON.stringify(RESUMEN));
      if (u.includes('/admin/ciudades')) return new Response(JSON.stringify({ ciudades: [] }));
      if (u.includes('/admin/pedidos?'))
        return new Response(JSON.stringify({ pedidos: [VIAJE], siguiente: null }));
      return new Response(JSON.stringify({}));
    });
    render(
      <SesionArmazon.Provider value={SESION}>
        <SuperPedidos base="/panel/control-x" idioma="es" />
      </SesionArmazon.Provider>,
    );
    expect(
      await screen.findByText(
        'Lo canceló el pasajero a los 42 s buscando conductor · no le llegó a ningún conductor cerca.',
      ),
    ).toBeTruthy();
    await waitFor(() => expect(document.querySelector('[data-causa="completado"]')).toBeTruthy());
    const completados = document.querySelector('[data-causa="completado"]') as HTMLElement;
    expect(completados.textContent).toContain('3 · 30%');
    expect(screen.getByText(/4 viajes no le llegaron a ningún conductor/)).toBeTruthy();
    expect(screen.getByText(/espera 1 min/)).toBeTruthy();
    await userEvent.click(completados);
    await waitFor(() =>
      expect(urls.some((x) => x.includes('/admin/pedidos?estado=completados'))).toBe(true),
    );
  });
});

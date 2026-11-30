import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { SuperResumen } from './Superadmin';
import { esPortadaPanel, guardar, precargar, tomarPrecarga } from './precarga';

/**
 * Candado C-RESUMEN-RAPIDO (30 nov 2026, Richard: «el Resumen queda en blanco 5 o 6 segundos»).
 * Todos los países. Antes la pantalla mostraba «…» hasta que llegaba el resumen (2,5 s en el
 * servidor) y recién entonces pedía las gráficas: una fila de esperas. Ahora:
 * 1. se ve al instante, con su título y esqueletos grises donde van los números;
 * 2. el resumen y las gráficas se piden A LA VEZ;
 * 3. los últimos números de esta pestaña aparecen enseguida mientras llegan los nuevos;
 * 4. la precarga no pide dos veces lo mismo.
 */
const METRICAS = {
  pedidosHoy: 0,
  pedidos30: 7,
  ventas30: 0,
  ganancia30: 0,
  moneda: 'USD',
  restaurantes: 0,
  restaurantesAbiertos: 0,
  repartidores: 0,
  repartidoresConectados: 0,
  ticketsAbiertos: 0,
};
const RESUMEN = {
  totales: {
    franquicias: 0,
    vendidas: 0,
    activas: 0,
    interesados: 0,
    ticketsAbiertos: 0,
    motos: 0,
  },
  franquicias: [],
  ciudades: [
    {
      id: 'ZZ-UNO',
      ciudad: 'Ciudad Guardada',
      pais: 'VE',
      activa: true,
      franquicias: 0,
      areas: 0,
      areasLibres: 0,
      metricas: METRICAS,
    },
  ],
  sinFranquicia: [],
};

let llamadas: string[] = [];
beforeEach(() => {
  sessionStorage.clear();
  llamadas = [];
  // El servidor nunca contesta: se mira lo que la pantalla hace MIENTRAS espera.
  vi.stubGlobal('fetch', (url: string) => {
    llamadas.push(url);
    return new Promise<Response>(() => undefined);
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('C-RESUMEN-RAPIDO', () => {
  it('se ve al instante con esqueletos y pide el resumen y las gráficas a la vez', async () => {
    render(<SuperResumen base="/panel/control-x" idioma="es" />);
    expect(screen.getByRole('heading', { name: 'Resumen' })).toBeInTheDocument();
    expect(screen.getAllByRole('status', { name: 'Cargando…' }).length).toBeGreaterThan(2);
    await waitFor(() => {
      expect(llamadas.some((u) => u.endsWith('/datos/admin/resumen'))).toBe(true);
      expect(llamadas.some((u) => u.endsWith('/datos/admin/tablero'))).toBe(true);
    });
  });

  it('muestra enseguida los últimos números de esta pestaña mientras llegan los nuevos', () => {
    guardar('/datos/admin/resumen', RESUMEN);
    render(<SuperResumen base="/panel/control-x" idioma="es" />);
    expect(screen.getByText('Ciudad Guardada')).toBeInTheDocument();
  });

  it('la precarga no pide dos veces lo mismo', async () => {
    precargar('/datos/admin/resumen');
    precargar('/datos/admin/resumen');
    void tomarPrecarga('/datos/admin/resumen');
    await waitFor(() => expect(llamadas.length).toBe(1));
  });

  it('solo la portada del panel precarga el resumen', () => {
    expect(esPortadaPanel('/panel/control-abc')).toBe(true);
    expect(esPortadaPanel('/panel')).toBe(true);
    expect(esPortadaPanel('/panel/control-abc/orders')).toBe(false);
  });
});

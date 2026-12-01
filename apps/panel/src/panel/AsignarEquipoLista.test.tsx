import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SuperRepartidores } from './SuperFichas';
import { PermisosContexto } from './permisosPanel';

/**
 * C-ASIGNAR-EQUIPO (30 nov 2026, orden de Richard) — todos los países. En la lista de Repartidores: el
 * filtro «Sin equipo», la columna Equipo, marcar varios y asignarlos en lote al equipo de un Gerente.
 */
afterEach(() => vi.unstubAllGlobals());

const FILA = (id: string, nombre: string, equipo: string | null) => ({
  id,
  codigo: `VE-ZZZ-0000${id.slice(-1)}`,
  nombre,
  correo: `${id}@ejemplo.com`,
  telefono: '',
  zonaId: 'VE-ZZ-EJEMPLO',
  sinZona: false,
  esPrueba: false,
  esGerente: false,
  conectado: false,
  puntos: 0,
  tipo: 'independiente',
  entregas: 0,
  visto: null,
  vehiculo: 'moto',
  placa: '',
  seguro: 'vigente',
  licencia: 'vigente',
  antecedentes: 'aprobado',
  equipo,
});

function servidor() {
  const llamadas: { metodo: string; url: string; cuerpo: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const u = String(url);
      const metodo = init?.method ?? 'GET';
      llamadas.push({ metodo, url: u, cuerpo: init?.body ? JSON.parse(String(init.body)) : null });
      if (u.startsWith('/datos/admin/repartidores?'))
        return Response.json({
          repartidores: [
            FILA('u-1', 'Ana Ejemplo', null),
            FILA('u-2', 'Luis Ejemplo', null),
            FILA('u-3', 'Rosa Ejemplo', 'Equipo Norte · Marta Ejemplo'),
          ],
          siguiente: null,
          sinZona: 0,
        });
      if (u.endsWith('/equipo/lote'))
        return Response.json({
          ok: true,
          resultados: [
            { id: 'u-1', resultado: 'asignado' },
            { id: 'u-2', resultado: 'asignado' },
          ],
        });
      if (u.includes('/datos/admin/repartidores/') && u.endsWith('/equipo'))
        return Response.json({
          ciudad: 'Ciudad Ejemplo',
          actual: null,
          opciones: [{ id: 'eq-1', nombre: 'Equipo Norte', lider: 'Marta Ejemplo' }],
        });
      return Response.json({ ciudades: [], zonas: [], luces: [] });
    }),
  );
  return llamadas;
}

describe('C-ASIGNAR-EQUIPO · la lista de Repartidores', () => {
  it('muestra el equipo de cada uno, filtra «Sin equipo» y asigna a los marcados en lote', async () => {
    const llamadas = servidor();
    render(
      <PermisosContexto.Provider
        value={{ acceso: null, cargando: false, puedeVer: () => true, recargar: () => undefined }}
      >
        <SuperRepartidores base="/panel/control-x" idioma="es" />
      </PermisosContexto.Provider>,
    );
    expect(await screen.findByTestId('equipo-de-u-3')).toHaveTextContent('Equipo Norte');
    expect(screen.getByTestId('equipo-de-u-1')).toHaveTextContent('Sin equipo');
    await userEvent.selectOptions(screen.getByTestId('filtro-equipo'), 'sin_equipo');
    await waitFor(() =>
      expect(llamadas.some((l) => l.url.includes('equipo=sin_equipo'))).toBe(true),
    );
    await userEvent.click(screen.getByTestId('marcar-u-1'));
    await userEvent.click(screen.getByTestId('marcar-u-2'));
    await userEvent.click(screen.getByTestId('equipo-lote'));
    await userEvent.click(await screen.findByTestId('asignar-equipo-eq-1'));
    expect(await screen.findByTestId('equipo-aviso')).toHaveTextContent('2 asignados');
    const lote = llamadas.find((l) => l.url === '/datos/admin/repartidores/equipo/lote');
    expect(lote?.cuerpo).toEqual({ ids: ['u-1', 'u-2'], equipoId: 'eq-1' });
  });
});

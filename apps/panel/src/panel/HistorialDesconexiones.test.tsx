import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { HistorialDesconexiones } from './HistorialDesconexiones';

/**
 * C-HISTORIAL-DESCONEXIONES (9 dic 2026, emergencia de Guayana) — todos los países. Cada fila dice
 * quién, cuándo, el motivo en palabras, desde dónde y la versión de la app; el aviso «¿Sigues
 * conectado?» se distingue de la desconexión.
 */
afterEach(() => vi.unstubAllGlobals());

const fila = (id: number, evento: string, motivo: string, origen: string) => ({
  id,
  conductor_id: `c-${id}`,
  nombre: `Conductor ${id}`,
  zona_id: 'XX-ZONA',
  evento,
  motivo,
  origen,
  plataforma: 'android',
  version: '0.1.96',
  en: '2026-12-09 14:00:00',
});

describe('C-HISTORIAL-DESCONEXIONES: la lista del panel', () => {
  it('motivo, origen y versión en palabras, en español y en inglés', async () => {
    const rutas: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      rutas.push(url);
      return new Response(
        JSON.stringify({
          eventos: [
            fila(2, 'desconectado', 'sin_senal', 'servidor'),
            fila(1, 'aviso_senal', 'sin_senal', 'servidor'),
            fila(3, 'desconectado', 'conductor', 'conductor'),
          ],
        }),
        { status: 200 },
      );
    });
    const { unmount } = render(
      <HistorialDesconexiones ruta="/datos/admin/historial-conexion" idioma="es" />,
    );
    expect(await screen.findByText('Desconexiones de las últimas 72 horas (2)')).toBeTruthy();
    expect(screen.getAllByTestId('historial-desconexion')).toHaveLength(3);
    expect(screen.getAllByText('Sin recibir su ubicación')).toHaveLength(2);
    expect(screen.getByText('Aviso «Abre Divoox Driver»')).toBeTruthy();
    expect(screen.getByText('Se desconectó por su cuenta')).toBeTruthy();
    expect(screen.getAllByText('App: android 0.1.96')).toHaveLength(3);
    expect(rutas[0]).toContain('/datos/admin/historial-conexion');
    unmount();

    render(<HistorialDesconexiones ruta="/datos/agent/team/disconnections" idioma="en" />);
    expect(await screen.findByText('Disconnections in the last 72 hours (2)')).toBeTruthy();
    expect(screen.getAllByText('Location not received')).toHaveLength(2);
    expect(screen.queryByText(/android|0.1.96|Server/)).toBeNull();
    expect(rutas[1]).toContain('/datos/agent/team/disconnections');
  });
});

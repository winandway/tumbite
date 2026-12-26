import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CreditoConductores, TablaApagados } from './CreditoConductores';

/** C-CREDITO-CONDUCTOR en el panel (8 dic 2026): el límite por ciudad se edita y se ve quién debe. */
describe('C-CREDITO-CONDUCTOR: crédito para comisiones en «Saldo de conductores»', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('muestra el límite de la ciudad, quién debe y guarda el límite nuevo en centavos', async () => {
    const pedidos: { metodo: string; ruta: string; cuerpo: unknown }[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const p = {
        metodo: init?.method ?? 'GET',
        ruta: String(url).replace(/^https?:\/\/[^/]+/, ''),
        cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
      };
      pedidos.push(p);
      const datos =
        p.metodo === 'GET'
          ? {
              ciudades: [
                {
                  zonaId: 'Z1',
                  ciudad: 'Ciudad Ejemplo',
                  moneda: 'USD',
                  limite: 1_000,
                  deFabrica: true,
                },
              ],
              deudores: [
                {
                  conductorId: 'c1',
                  nombre: 'Conductor Ejemplo',
                  telefono: null,
                  zonaId: 'Z1',
                  ciudad: 'Ciudad Ejemplo',
                  moneda: 'USD',
                  debe: 1_000,
                  limite: 1_000,
                  ganancias: 250,
                },
                {
                  conductorId: 'c2',
                  nombre: 'Otra Ciudad',
                  telefono: null,
                  zonaId: 'Z2',
                  ciudad: 'Otra',
                  moneda: 'USD',
                  debe: 300,
                  limite: 1_000,
                  ganancias: 0,
                },
              ],
            }
          : { ok: true };
      return new Response(JSON.stringify(datos), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    render(<CreditoConductores zonaId="Z1" idioma="es" />);
    await waitFor(() => expect(screen.getByTestId('credito-limite')).toHaveValue(10));
    expect(screen.getByText('Conductor Ejemplo')).toBeTruthy();
    expect(screen.queryByText('Otra Ciudad')).toBeNull();
    expect(screen.getByText(/Al límite/)).toBeTruthy();
    const casilla = screen.getByTestId('credito-limite');
    await userEvent.clear(casilla);
    await userEvent.type(casilla, '15');
    await userEvent.click(screen.getByTestId('credito-guardar'));
    await waitFor(() =>
      expect(pedidos.find((p) => p.metodo === 'PUT')).toMatchObject({
        ruta: '/datos/admin/credito-conductores/Z1',
        cuerpo: { limite: 1_500 },
      }),
    );
  });

  it('C-CREDITO-SOLO-GRAVES: dice a quién se le apagó el crédito en la ciudad, por qué, cuándo vuelve y cuántos avisos lleva', async () => {
    vi.stubGlobal(
      'fetch',
      async () =>
        new Response(
          JSON.stringify({
            ciudades: [
              {
                zonaId: 'Z1',
                ciudad: 'Ciudad Ejemplo',
                moneda: 'USD',
                limite: 1_000,
                deFabrica: true,
              },
            ],
            deudores: [],
            apagados: [
              {
                conductorId: 'c1',
                nombre: 'Conductor Ejemplo',
                zonaId: 'Z1',
                motivos: ['senal_grave'],
                senales: ['pasajero_no_abordo'],
                hasta: '2027-01-15 12:00:00',
                avisos: 3,
              },
              {
                conductorId: 'c2',
                nombre: 'Conductor Con Retiro',
                zonaId: 'Z1',
                motivos: ['retiro_pendiente'],
                senales: [],
                hasta: null,
                avisos: 0,
              },
              {
                conductorId: 'c3',
                nombre: 'De Otra Ciudad',
                zonaId: 'Z2',
                motivos: ['regalo_en_revision'],
                senales: [],
                hasta: null,
                avisos: 0,
              },
            ],
            devolucion: { fecha: '2026-12-26T15:00:00.000Z', devueltos: 105, siguen: 11 },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
    );
    render(<CreditoConductores zonaId="Z1" idioma="es" />);
    await waitFor(() => expect(screen.getByTestId('credito-apagados')).toBeTruthy());
    const grave = screen.getByTestId('credito-apagado-c1');
    expect(grave.textContent).toContain('Tiene una señal grave en revisión.');
    expect(grave.textContent).toContain('El pasajero avisó que no iba en el vehículo');
    expect(grave.textContent).toContain('15 ene');
    expect(grave.textContent).toContain('3');
    const retiro = screen.getByTestId('credito-apagado-c2');
    expect(retiro.textContent).toContain('retiro por pago móvil pendiente');
    expect(retiro.textContent).toContain('Al resolverse');
    expect(screen.queryByText('De Otra Ciudad')).toBeNull();
    expect(screen.getByTestId('credito-devolucion').textContent).toContain(
      'se le devolvió el crédito a 105 conductores',
    );
    // Y queda dicho que los avisos normales no lo apagan.
    expect(screen.getAllByText(/avisos normales de un viaje/).length).toBeGreaterThan(0);
  });

  it('C-CREDITO-SOLO-GRAVES: sin nadie apagado lo dice, y en inglés todo sale en inglés', () => {
    const { unmount } = render(<TablaApagados apagados={[]} idioma="es" />);
    expect(screen.getByText('Nadie tiene el crédito apagado en esta ciudad.')).toBeTruthy();
    unmount();
    render(
      <TablaApagados
        idioma="en"
        apagados={[
          {
            conductorId: 'c1',
            nombre: 'Sample Driver',
            motivos: ['senal_grave', 'retiro_pendiente'],
            senales: ['cargo_reofrecido'],
            hasta: '2027-01-15 12:00:00',
            avisos: 0,
          },
        ]}
      />,
    );
    const fila = screen.getByTestId('credito-apagado-c1');
    expect(fila.textContent).toContain('They have a serious flag under review.');
    expect(fila.textContent).toContain('Marked “No-show” on a ride another driver had before');
    // Con una señal grave y otro freno a la vez dice las dos cosas: resolver no basta.
    expect(fila.textContent).toMatch(/Once resolved, and not before .*15/);
  });
});

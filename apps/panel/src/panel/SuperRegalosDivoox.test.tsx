import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SuperRegalosDivoox } from './SuperRegalosDivoox';

// C-CUPON-USOS en el panel: el reporte dice cuántas personas lo tomaron y cuántas quedan.
describe('C-CUPON-USOS en el panel', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('un cupón con tope de personas muestra «quedan N» y el formulario deja escribir el tope', async () => {
    vi.stubGlobal(
      'fetch',
      async () =>
        new Response(
          JSON.stringify({
            cupones: [
              {
                codigo: 'EJEMPLO01',
                nombreEs: 'Regalo de ejemplo',
                nombreEn: 'Sample gift',
                tipo: 'monto',
                valor: 200,
                moneda: 'USD',
                servicios: ['moto'],
                zonas: ['Z1'],
                venceEn: null,
                presupuesto: 25_000,
                bienvenida: false,
                topeDiarioConductor: 6,
                activo: false,
                agotado: false,
                gastado: 400,
                apartado: 0,
                restante: 24_600,
                usos: 2,
                usosMaximos: 125,
                usosTomados: 2,
                usosQuedan: 123,
              },
            ],
            conductores: [],
            zonas: [{ id: 'Z1', nombre: 'Ciudad Ejemplo', pais: 'US', moneda: 'USD' }],
            servicios: ['moto'],
            topes: {
              valorMaximo: 1_000,
              presupuestoMaximo: 50_000,
              presupuestoGlobalMaximo: 100_000,
            },
            alertas: [],
            revisiones: [],
            pendientes: [],
          }),
          { status: 200 },
        ),
    );
    render(<SuperRegalosDivoox idioma="es" />);
    expect((await screen.findByTestId('regalo-quedan-usos')).textContent).toBe(
      'Lo tomaron 2 de 125 personas · quedan 123',
    );
    expect(screen.getByTestId('regalo-usos-maximos')).toBeTruthy();
  });
});

// C-DINERO-REGALOS: el dinero de regalos se ve arriba, antes de los cupones.
describe('C-DINERO-REGALOS en el panel', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('muestra los totales y marca al conductor que no ha pasado su dinero', async () => {
    vi.stubGlobal(
      'fetch',
      async () =>
        new Response(
          JSON.stringify({
            cupones: [],
            conductores: [
              {
                conductorId: 'a',
                nombre: 'Ana Ejemplo',
                moneda: 'USD',
                viajes: 1,
                acreditado: 150,
                pagadoPagoMovil: 0,
                pasadoASaldo: 150,
                porPagar: 0,
              },
              {
                conductorId: 'b',
                nombre: 'Beto Ejemplo',
                moneda: 'USD',
                viajes: 1,
                acreditado: 200,
                pagadoPagoMovil: 0,
                pasadoASaldo: 0,
                porPagar: 200,
              },
            ],
            resumen: [
              {
                moneda: 'USD',
                porCobrar: 200,
                conductoresPorCobrar: 1,
                pasadoASaldo: 150,
                pagadoPagoMovil: 0,
                enRevision: 0,
                clientesSinUsar: 1000,
                clientesConRegalo: 2,
              },
            ],
            zonas: [],
            servicios: [],
            topes: {
              valorMaximo: 1_000,
              presupuestoMaximo: 50_000,
              presupuestoGlobalMaximo: 100_000,
            },
            alertas: [],
            revisiones: [],
          }),
          { status: 200 },
        ),
    );
    render(<SuperRegalosDivoox idioma="es" />);
    expect((await screen.findByTestId('regalos-por-cobrar-total')).textContent).toContain(
      '1 conductor',
    );
    expect(screen.getByTestId('regalos-clientes-total').textContent).toContain('2 clientes');
    const filas = screen.getAllByRole('row').map((f) => f.textContent ?? '');
    expect(filas[1]).toContain('Beto EjemploSin pasar');
    expect(filas[2]).toContain('Ana EjemploAl día');
  });
});

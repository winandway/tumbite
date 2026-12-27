import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { CabeceraCliente, HistorialDinero, conceptoEnPalabras } from './HistorialDinero';

/**
 * C-HISTORIAL-DINERO y C-FICHA-CLIENTE-SALDO (2 dic 2026, Richard por Gerencia): en la ficha del
 * cliente, su saldo, su regalo de bienvenida y sus chulitos; y el historial de dinero con su CSV.
 */
const DATOS = {
  desde: '2026-11-02',
  hasta: '2026-12-01',
  recortado: false,
  faltan: {
    comisionGerente:
      'La parte del Gerente de Zona aparece cuando se liquida la semana (cada lunes); en la semana en curso, y en viajes de conductores sin Gerente, va vacía.',
  },
  filas: [
    {
      fecha: '2026-12-01 22:40:00',
      tipo: 'viaje' as const,
      id: 'op-1',
      servicio: 'moto · estandar',
      origen: 'Calle Uno 100',
      destino: 'Avenida Dos 200',
      cliente: 'Ana Ejemplo',
      conductor: 'Luis Ejemplo',
      moneda: 'USD',
      total: 1000,
      metodo: 'efectivo',
      saldoRegalo: 300,
      saldoPrepago: 0,
      pagoMovil: null,
      comisionDivoox: 150,
      comisionGerente: null,
      conductorRecibe: 850,
    },
    {
      fecha: '2026-12-01 21:20:00',
      tipo: 'regalo' as const,
      id: 'm-1',
      servicio: 'Regalo de bienvenida',
      origen: null,
      destino: null,
      cliente: 'Ana Ejemplo',
      conductor: null,
      moneda: 'USD',
      total: 500,
      metodo: 'saldo_divoox',
      saldoRegalo: 0,
      saldoPrepago: 0,
      pagoMovil: null,
      comisionDivoox: null,
      comisionGerente: null,
      conductorRecibe: null,
    },
  ],
};

describe('C-HISTORIAL-DINERO en el panel', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('el traslado no certifica que hubo promoción', () => {
    expect(conceptoEnPalabras('carga_regalo_a_saldo', 'es')).toBe(
      'De sus ganancias al saldo para comisiones',
    );
    expect(conceptoEnPalabras('carga_regalo_a_saldo', 'en')).toBe(
      'From earnings to their balance for commissions',
    );
  });

  it('un flete dice que lo pagan entre ellos y dónde está su comisión, y su total es el del acuerdo hecho', () => {
    const flete = {
      ...DATOS.filas[0]!,
      tipo: 'flete' as const,
      id: 'ac-1',
      servicio: null,
      metodo: 'entre_ellos',
      saldoRegalo: 0,
      total: 0,
      comisionDivoox: null,
      conductorRecibe: null,
      comisionFlete: { estado: 'devuelta' as const, monto: 600 },
    };
    render(<HistorialDinero persona="u1" idioma="es" datosFijos={{ ...DATOS, filas: [flete] }} />);
    const fila = within(screen.getByTestId('historial-fila'));
    expect(fila.getByText('Flete de Camiones')).toBeTruthy();
    expect(fila.getByText('Entre ellos, por pago móvil')).toBeTruthy();
    expect(fila.getByText('Comisión devuelta al saldo del conductor')).toBeTruthy();
    expect(fila.queryByText('al cerrar la semana')).toBeNull();
  });

  it('cada viaje dice su pago, el regalo usado, la comisión, el Gerente sin guardar y lo del conductor', () => {
    render(<HistorialDinero persona="cli-1" idioma="es" datosFijos={DATOS} />);
    const [viaje, regalo] = screen.getAllByTestId('historial-fila') as [HTMLElement, HTMLElement];
    expect(viaje.textContent).toContain('Viaje · moto · estandar');
    expect(viaje.textContent).toContain('Calle Uno 100 → Avenida Dos 200');
    expect(viaje.textContent).toContain('Efectivo');
    expect(viaje.textContent).toMatch(/Del regalo\s*\$?3\.00/);
    expect(viaje.textContent).toMatch(/Comisión Divoox\s*\$?1\.50/);
    expect(viaje.textContent).toContain('al cerrar la semana');
    expect(viaje.textContent).toMatch(/Recibió el conductor\s*\$?8\.50/);
    expect(regalo.textContent).toContain('Regalo · Regalo de bienvenida');
    const csv = screen.getByTestId('historial-csv');
    expect(csv.getAttribute('href')).toContain('persona=cli-1');
    expect(csv.getAttribute('href')).toContain('formato=csv');
    expect(screen.getByTestId('historial-dinero').textContent).toContain(
      'aparece cuando se liquida la semana',
    );
  });

  it('en inglés la nota del Gerente de Zona va en inglés, aunque el servidor la mande en español', () => {
    render(<HistorialDinero persona="cli-1" idioma="en" datosFijos={DATOS} />);
    const caja = screen.getByTestId('historial-dinero').textContent ?? '';
    expect(caja).toContain('Zone Manager’s share shows once the week is settled');
    expect(caja).not.toContain('Gerente de Zona aparece');
  });

  it('los regalos y cargas del conductor salen en palabras, nunca con su nombre interno', () => {
    expect(conceptoEnPalabras('carga_regalo_nuevo', 'es')).toBe('Regalo de arranque');
    expect(conceptoEnPalabras('carga_regalo_nuevo', 'en')).toBe('Starter gift');
    expect(conceptoEnPalabras('carga_algo_nuevo', 'es')).toBe('Carga de saldo');
    expect(conceptoEnPalabras('Regalo de bienvenida', 'es')).toBe('Regalo de bienvenida');
  });

  it('la cabecera del cliente trae su Saldo Divoox, su regalo y los chulitos de celular y correo', async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      if (String(url).includes('/datos/admin/saldo-clientes/cli-1'))
        return new Response(
          JSON.stringify({ saldo: 700, regalo: 500, prepago: 200, moneda: 'USD' }),
          { status: 200 },
        );
      return new Response('{}', { status: 200 });
    });
    render(
      <CabeceraCliente
        id="cli-1"
        idioma="es"
        celular
        correo={false}
        bono={{ estado: 'pendiente', motivo: 'en_espera', monto: 500, moneda: 'USD' }}
      />,
    );
    const saldo = await screen.findByTestId('cabecera-saldo-cliente');
    expect(saldo.textContent).toMatch(/Saldo Divoox:\s*\$?7\.00/);
    expect(saldo.textContent).toMatch(/de regalo \$?5\.00/);
    expect(within(saldo).getByText('Ver movimientos de saldo').getAttribute('href')).toBe(
      '#historial-dinero',
    );
    const cab = screen.getByTestId('cabecera-cliente');
    expect(within(cab).getByTestId('marca-celular-si')).toBeTruthy();
    expect(within(cab).getByTestId('marca-correo-no')).toBeTruthy();
    expect(cab.textContent).toContain('Bono de bienvenida: 5 USD pendiente');
    expect(cab.textContent).toContain('queda en espera');
  });
});

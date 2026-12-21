import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CajaOperador, InicioOperador, PestanaOperaciones } from './Operaciones';

/**
 * C-GERENTE-OPERACIONES (8 dic 2026) en el panel: el Gerente de Zona ve a su equipo de operaciones
 * con lo de hoy, el efectivo en mano y la parte de la semana, y puede recibir efectivo con su PIN.
 * El Gerente de Operaciones ve solo «Tu parte esta semana» y su efectivo; nunca las ganancias del
 * Gerente, su deuda con Divoox ni su entrega.
 */
type Pedido = { metodo: string; ruta: string; cuerpo: unknown };
const PERSONA = {
  id: 'op1',
  nombre: 'Carlos Rivas',
  nombreCorto: 'Carlos R.',
  telefonoFinal: '4567',
  estado: 'activo',
  bloqueado: false,
  conPin: true,
  parteBp: 1_000,
  topeVentaDia: 30_000,
  topePagoDia: null,
  hoy: { vendido: 12_000, pagado: 4_500 },
  efectivoEnMano: 12_000,
  parteSemana: 2_500,
  conectado: true,
  ultimaVez: '2026-12-08 15:00:00',
};
const LISTA = {
  moneda: 'USD',
  gananciasSemana: 25_000,
  partesSemana: 2_500,
  maximo: 10,
  personas: [PERSONA],
};

const SUMAS = { vendido: 0, pagado: 0, retiros: 0, entregado: 0, adelantos: 0, efectivo: 0 };
const VENTA = {
  id: 'f1',
  operadorId: 'op1',
  quien: 'Carlos R.',
  tipo: 'venta',
  persona: 'Luis G.',
  monto: 6_000,
  efectivo: 6_000,
  cuando: '2026-12-08 15:00:00',
  captura: null,
};
const RETIRO = { ...VENTA, id: 'f2', tipo: 'retiro', monto: 2_000, captura: 'ret1' };
const ACTIVIDAD = {
  personas: [{ id: 'op1', nombreCorto: 'Carlos R.' }],
  actividad: [RETIRO, VENTA],
};
const FICHA = {
  moneda: 'USD',
  pagoMovil: true,
  persona: { id: 'op1', nombre: 'Carlos Rivas', nombreCorto: 'Carlos R.', estado: 'activo' },
  conexion: { conectado: false, ultimaVez: '2026-12-08 16:30:00' },
  dinero: {
    efectivoEnMano: 3_500,
    leDebe: 3_500,
    parteSemana: 2_500,
    hoy: { ...SUMAS, vendido: 6_000, entregado: 2_500 },
    semana: { ...SUMAS, vendido: 6_000, entregado: 2_500 },
  },
  dias: [
    {
      dia: '2026-12-08',
      dinero: { ...SUMAS, vendido: 6_000, entregado: 2_500 },
      conexiones: [
        {
          entrada: '2026-12-08 13:00:00',
          ultima: '2026-12-08 16:30:00',
          salida: '2026-12-08 16:30:00',
          motivo: 'salio',
          abierta: false,
        },
      ],
    },
  ],
  actividad: [RETIRO, VENTA],
};
/** El panel del Gerente de Zona: lista, actividad y ficha según la ruta. */
const delGerente = (ruta: string, metodo: string) =>
  ruta.startsWith('/datos/agent/operations/activity')
    ? ACTIVIDAD
    : ruta === '/datos/agent/operations/op1' && metodo === 'GET'
      ? FICHA
      : LISTA;

function servidor(datos: (ruta: string, metodo: string) => unknown) {
  const pedidos: Pedido[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const ruta = String(url).replace(/^https?:\/\/[^/]+/, '');
    const metodo = init?.method ?? 'GET';
    pedidos.push({
      metodo,
      ruta,
      cuerpo: typeof init?.body === 'string' ? JSON.parse(String(init.body)) : undefined,
    });
    return new Response(JSON.stringify(datos(ruta, metodo)), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  return pedidos;
}

describe('C-GERENTE-OPERACIONES en el panel', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('el Gerente de Zona ve a cada uno con lo de hoy, el efectivo y su parte', async () => {
    servidor(delGerente);
    render(<PestanaOperaciones idioma="es" />);
    expect(await screen.findByTestId('agente-op-abrir')).toBeTruthy();
    expect(screen.getByTestId('agente-op-conexion').textContent).toBe('Conectado ahora');
    expect(screen.getByTestId('agente-op-ganancias').textContent).toContain('250');
    expect(screen.getByTestId('agente-op-en-mano').textContent).toContain('120');
    expect(screen.getByText('Activo')).toBeTruthy();
    expect(screen.getByText('10 %')).toBeTruthy();
  });

  it('recibir efectivo manda el monto en centavos con el PIN del Gerente', async () => {
    const pedidos = servidor(delGerente);
    const u = userEvent.setup();
    render(<PestanaOperaciones idioma="en" />);
    await u.click(await screen.findByTestId('agente-op-recibi'));
    const accion = screen.getByTestId('agente-op-accion');
    const casillas = accion.querySelectorAll('input');
    await u.type(casillas[0] as HTMLInputElement, '80');
    await u.type(casillas[casillas.length - 1] as HTMLInputElement, '2580');
    await u.click(screen.getByTestId('agente-op-confirmar'));
    await waitFor(() =>
      expect(pedidos.find((p) => p.metodo === 'POST')).toEqual({
        metodo: 'POST',
        ruta: '/datos/agent/operations/op1/cash',
        cuerpo: { tipo: 'entrega', monto: 8_000, pin: '2580' },
      }),
    );
  });

  it('editar manda el nombre y el celular nuevos; vacío deja el mismo celular', async () => {
    const pedidos = servidor(delGerente);
    const u = userEvent.setup();
    render(<PestanaOperaciones idioma="es" />);
    await u.click(await screen.findByTestId('agente-op-cambiar'));
    const accion = screen.getByTestId('agente-op-accion');
    const casillas = accion.querySelectorAll('input');
    await u.clear(casillas[0] as HTMLInputElement);
    await u.type(casillas[0] as HTMLInputElement, 'Carlos Andrés Rivas');
    await u.type(casillas[1] as HTMLInputElement, '04145550199');
    await u.type(casillas[casillas.length - 1] as HTMLInputElement, '2580');
    await u.click(screen.getByTestId('agente-op-confirmar'));
    await waitFor(() =>
      expect(pedidos.find((p) => p.metodo === 'PATCH')?.cuerpo).toMatchObject({
        nombre: 'Carlos Andrés Rivas',
        telefono: expect.stringMatching(/555/),
        parteBp: 1_000,
        pin: '2580',
      }),
    );
  });

  it('la actividad se filtra por persona y al tocar un nombre se abre su ficha', async () => {
    const pedidos = servidor(delGerente);
    const u = userEvent.setup();
    render(<PestanaOperaciones idioma="es" />);
    const act = await screen.findByTestId('agente-op-actividad');
    expect(act.textContent).toContain('Vendió saldo');
    // Un retiro abre su captura.
    expect(screen.getByText('Ver captura').closest('a')?.getAttribute('href')).toBe(
      '/datos/agent/withdrawals/ret1/proof',
    );
    await u.selectOptions(screen.getByLabelText('Mostrar'), 'op1');
    await waitFor(() =>
      expect(pedidos.map((p) => p.ruta)).toContain('/datos/agent/operations/activity?operador=op1'),
    );
    await u.click(screen.getByTestId('agente-op-abrir'));
    const ficha = await screen.findByTestId('agente-op-ficha');
    await waitFor(() => expect(ficha.textContent).toContain('Carlos Rivas'));
    expect(screen.getByTestId('agente-op-ficha-debe').textContent).toContain('35');
    expect(screen.getByTestId('agente-op-conexion').textContent).toMatch(/Última vez/);
    expect(screen.getByTestId('agente-op-dias').textContent).toMatch(/salió/);
  });

  it('el Gerente de Operaciones ve su parte y su efectivo, nada del dinero del Gerente', () => {
    render(
      <InicioOperador
        idioma="es"
        nombre="Carlos"
        op={{
          gerente: 'José M.',
          efectivoEnMano: 12_000,
          topeVentaDia: 30_000,
          topePagoDia: null,
          tuParte: { monto: 2_500, moneda: 'USD' },
        }}
        dinero={(c) => `$${(c / 100).toFixed(2)}`}
        servicioActivo
        pagosBloqueados={false}
        hayFondo
        vendidoHoy={12_000}
        pagadoHoy={4_500}
        retirosPorPagar={2}
        alPagar={() => {}}
        alVender={() => {}}
        etiquetas={{ vender: 'Vender', pagar: 'Pagar', vendidoHoy: 'Hoy', pagadoHoy: 'Pagado' }}
      />,
    );
    const texto = document.body.textContent ?? '';
    expect(screen.getByTestId('agente-op-tu-parte').textContent).toContain('25');
    expect(texto).toContain('Tu parte esta semana');
    expect(texto).not.toMatch(/ganancias esta semana|deuda|comisi[oó]n|entrega semanal/i);
  });

  it('«Mi caja» del Gerente de Operaciones no muestra el fondo ni la deuda', async () => {
    servidor(() => ({
      caja: {
        moneda: 'USD',
        gerente: 'José M.',
        efectivoEnMano: 12_000,
        hoy: { vendido: 12_000, ventas: 2, pagado: 4_500, pagos: 1, retiros: 0 },
        semana: { vendido: 40_000, ventas: 6, pagado: 9_000, pagos: 3, retiros: 1 },
        tuParte: { monto: 2_500, moneda: 'USD' },
        movimientos: [{ tipo: 'entrega', monto: 8_000, cuando: '2026-12-08 15:00:00' }],
      },
    }));
    render(<CajaOperador idioma="en" pagoMovil={false} />);
    expect(await screen.findByTestId('agente-op-caja-en-mano')).toBeTruthy();
    const texto = document.body.textContent ?? '';
    expect(texto).toContain('Pending requests');
    expect(texto).not.toMatch(/debt|commission|owed to Divoox|zone earnings|weekly handover/i);
  });
});
